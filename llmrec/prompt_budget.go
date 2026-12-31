package llmrec

import (
	"log/slog"
	"os"
	"strings"
	"sync"
)

// First-turn warnings reuse size counters. No model content, user identity,
// profile name or task reference is written to the log. A window of zero
// disables the warning. See docs/local-models.md for opt-out settings.
const PromptBudgetWarnEnv = "ARTEX_PROMPT_BUDGET_WARN"

// promptBudgetWarnFraction is the share of the configured context window a
// first-turn prompt may use before the warning fires.
const promptBudgetWarnFraction = 0.25

// promptBudgetSeenCap bounds each role's dedup set of sessions already warned
// about, so a long-lived server does not grow without limit. Planner and
// worker keys are capped separately: a planner session is reused for every
// round of its task (each round is a first turn again), so worker sessions
// must not be able to evict its key and make it warn again.
const promptBudgetSeenCap = 1024

// PromptBudget is the first-turn prompt-size estimate for one call.
type PromptBudget struct {
	EstimatedTokens int
	WindowTokens    int // 0 when no window is configured
	Fraction        float64
	Warn            bool
}

// EstimatePromptTokens estimates the input tokens of a measured request from
// its telemetry byte partition (system + tools + messages; tool_result bytes
// are a subset of the user bytes and are not added again). The bytes/3 rate
// matches the estimator sidequestion.EstimateInputTokens already uses for
// system and tool-schema text, so both parts of the platform size a prompt
// the same way. It is an estimate for a warning, not a tokenizer.
func EstimatePromptTokens(m ContextMetrics) int {
	total := m.SystemStaticBytes + m.SystemDynamicBytes + m.ToolsBytes +
		m.MessagesUserBytes + m.MessagesAssistantBytes + m.MessagesOtherBytes
	if total <= 0 {
		return 0
	}
	return int((total + 2) / 3)
}

// CheckPromptBudget estimates the prompt size of m against a context window
// configured in K tokens (context_window_k). A window of 0 (unset) never
// warns: see the package comment above.
func CheckPromptBudget(m ContextMetrics, windowK int) PromptBudget {
	b := PromptBudget{EstimatedTokens: EstimatePromptTokens(m)}
	if windowK <= 0 {
		return b
	}
	b.WindowTokens = windowK * 1000
	b.Fraction = float64(b.EstimatedTokens) / float64(b.WindowTokens)
	b.Warn = b.Fraction > promptBudgetWarnFraction
	return b
}

// promptBudgetWarnEnabled reports whether the warning is on. Default true;
// only an explicit falsy value (0, false, off, no; case-insensitive) turns
// it off, matching ContextTelemetryEnabled.
func promptBudgetWarnEnabled() bool {
	switch strings.ToLower(strings.TrimSpace(os.Getenv(PromptBudgetWarnEnv))) {
	case "0", "false", "off", "no":
		return false
	}
	return true
}

// WithContextWindowK sets the model profile's configured context window in K
// tokens (context_window_k; 0 = unset) used by the first-turn prompt-budget
// warning. It returns r, like WithFormat.
func (r *Recorder) WithContextWindowK(k int) *Recorder {
	r.contextWindowK = k
	return r
}

// PromptBudgetDedup is the warn-once record for prompt-budget warnings. It is
// deliberately separate from Recorder: a profile edit rebuilds the provider
// (and its Recorder), and the record must outlive that replacement or the
// same session warns again. The server owns one instance and hands it to
// every Recorder it builds; a Recorder without one gets its own.
type PromptBudgetDedup struct {
	mu           sync.Mutex
	seen         map[string]struct{}
	workerOrder  []string // FIFO eviction order for worker keys
	plannerOrder []string // FIFO eviction order for planner keys
}

// NewPromptBudgetDedup returns an empty warn-once record.
func NewPromptBudgetDedup() *PromptBudgetDedup {
	return &PromptBudgetDedup{seen: make(map[string]struct{})}
}

// WithPromptBudgetDedup shares d as the warn-once record for this Recorder,
// so warnings stay deduplicated across Recorder replacements. Set it at
// construction, like WithFormat. It returns r.
func (r *Recorder) WithPromptBudgetDedup(d *PromptBudgetDedup) *Recorder {
	if d != nil {
		r.budget = d
	}
	return r
}

// maybeWarnPromptBudget logs the first-turn prompt-budget warning for a call
// that is about to go out. A first turn is a worker/planner call whose
// history holds no assistant message yet. Deduplication is bounded to the
// most recent 1,024 warned sessions per role (promptBudgetSeenCap), so
// planner rounds and sibling workers do not repeat the same line — but a
// session evicted from that set may warn again.
func (r *Recorder) maybeWarnPromptBudget(c *recordedCall) {
	if !promptBudgetWarnEnabled() || r.contextWindowK <= 0 {
		return
	}
	if c.worker != "worker" && c.worker != "planner" {
		return
	}
	if c.ctxMetrics.MessageCount == 0 || c.ctxMetrics.MessagesAssistantBytes > 0 {
		return
	}
	b := CheckPromptBudget(c.ctxMetrics, r.contextWindowK)
	if !b.Warn {
		return
	}
	if !r.markBudgetWarned(c.session+"|"+c.taskID+"|"+c.worker, c.worker == "planner") {
		return
	}
	slog.Warn("[prompt-budget] first-turn prompt estimate exceeds a quarter of the configured context window",
		"role", c.worker,
		"estimated_tokens", b.EstimatedTokens,
		"context_window_tokens", b.WindowTokens,
		"window_fraction", b.Fraction,
	)
}

// markBudgetWarned records key in the bounded dedup set and reports whether
// it was new. Eviction is per role (see promptBudgetSeenCap): worker keys
// evict only worker keys, planner keys only planner keys.
func (r *Recorder) markBudgetWarned(key string, planner bool) bool {
	r.budgetOnce.Do(func() {
		if r.budget == nil {
			r.budget = NewPromptBudgetDedup()
		}
	})
	return r.budget.mark(key, planner)
}

func (d *PromptBudgetDedup) mark(key string, planner bool) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.seen == nil {
		d.seen = make(map[string]struct{})
	}
	if _, ok := d.seen[key]; ok {
		return false
	}
	d.seen[key] = struct{}{}
	order := &d.workerOrder
	if planner {
		order = &d.plannerOrder
	}
	*order = append(*order, key)
	for len(*order) > promptBudgetSeenCap {
		delete(d.seen, (*order)[0])
		*order = (*order)[1:]
	}
	return true
}
