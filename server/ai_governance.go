package server

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// The panel session and (in managed mode) the reporting administrator session
// are checked by the same route gates as the timing endpoint. There is no
// client-supplied workspace, model, price, policy or deletion option.
func (s *Server) aiGovernance(w http.ResponseWriter, r *http.Request) {
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		writeErr(w, 400, "invalid governance query")
		return
	}
	days, hours := 30, 24
	for k, vs := range q {
		if len(vs) != 1 {
			writeErr(w, 400, "invalid governance query")
			return
		}
		switch {
		case k == "days" && (vs[0] == "7" || vs[0] == "30" || vs[0] == "90"):
			days, _ = strconv.Atoi(vs[0])
		case k == "hours" && (vs[0] == "1" || vs[0] == "6" || vs[0] == "24"):
			hours, _ = strconv.Atoi(vs[0])
		default:
			writeErr(w, 400, "invalid governance query")
			return
		}
	}
	pg := s.pg(w)
	if pg == nil {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	sample, err := pg.AIGovernancePreview(ctx, days, hours, s.assurance.TimingWorkspace())
	if err != nil {
		writeErr(w, 503, "AI governance temporarily unavailable")
		return
	}
	writeJSON(w, 200, sample)
}
