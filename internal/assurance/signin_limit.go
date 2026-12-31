package assurance

import (
	"net"
	"net/http"
	"net/netip"
	"strconv"
	"sync"
	"time"
)

// Sign-in and self-service password checks cannot consume the last memory
// slot. A signed-in administrator can still issue a reset or create an account.
var verificationWorkers = make(chan struct{}, cap(passwordWorkers)-1)

const (
	maxSignInClients = 8192
	signInBurst      = 32
	signInIdle       = 15 * time.Minute
)

type signInGuard struct {
	mu        sync.Mutex
	clients   map[netip.Addr]*signInClient
	nextSweep time.Time
	overflow  signInClient
}

type signInClient struct {
	active   bool
	last     time.Time
	next     time.Time
	retry    time.Time
	failures int
}

type signInResult int

const (
	unchanged signInResult = iota
	rejectedPassword
	verifiedPassword
)

func (s *Service) signInSource(r *http.Request) netip.Addr {
	source := r.RemoteAddr
	if s.clientIP != nil {
		source = s.clientIP(r)
	} else if peer, _, err := net.SplitHostPort(source); err == nil {
		source = peer
	}
	// Malformed peers share a single bucket. Never retain arbitrary text.
	ip, _ := netip.ParseAddr(source)
	return ip.Unmap().WithZone("")
}

// Limit checks before SQL or Argon2. The key never includes a username, so a
// failed verification cannot lock another client out of the same account.
func (g *signInGuard) begin(ip netip.Addr, now time.Time) (*signInClient, time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.clients == nil {
		g.clients = make(map[netip.Addr]*signInClient)
	}
	if !now.Before(g.nextSweep) {
		for key, c := range g.clients {
			if !c.active && now.Sub(c.last) >= signInIdle {
				delete(g.clients, key)
			}
		}
		g.nextSweep = now.Add(time.Minute)
	}
	c := g.clients[ip]
	if c == nil {
		// Share a bounded fallback when full. No unbounded allocation, no
		// eviction of another client's pause and no unconditional denial.
		if len(g.clients) >= maxSignInClients {
			c = &g.overflow
		} else {
			c = &signInClient{}
			g.clients[ip] = c
		}
	}
	if c.active {
		return nil, time.Second
	}
	if now.Sub(c.last) >= signInIdle {
		*c = signInClient{}
	}
	if now.Before(c.retry) {
		return nil, c.retry.Sub(now)
	}
	// Permit a short burst, then replenish one verification per second.
	if c.next.Before(now) {
		c.next = now
	}
	if wait := c.next.Sub(now) - (signInBurst-1)*time.Second; wait > 0 {
		return nil, wait
	}
	c.next = c.next.Add(time.Second)
	c.active = true
	return c, 0
}

func (g *signInGuard) finish(c *signInClient, result signInResult, now time.Time) {
	g.mu.Lock()
	defer g.mu.Unlock()
	c.active = false
	c.last = now
	switch result {
	case rejectedPassword:
		c.failures = min(9, c.failures+1)
		if c.failures >= 3 {
			c.retry = now.Add(min(time.Minute, time.Second<<(c.failures-3)))
		}
	case verifiedPassword:
		c.failures = 0
		c.retry = time.Time{}
	}
}

func retrySignIn(w http.ResponseWriter, wait time.Duration) {
	seconds := int((wait + time.Second - 1) / time.Second)
	w.Header().Set("Retry-After", strconv.Itoa(max(1, seconds)))
	deny(w, http.StatusTooManyRequests)
}
