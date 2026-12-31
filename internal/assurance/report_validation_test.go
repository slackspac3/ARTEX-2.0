package assurance

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestInternationalReportText(t *testing.T) {
	d := sampleEngagement()
	d.Name = "گزارش‌ها"
	d.Findings[0].Title = "👩‍💻 調査"
	if !d.valid(true) {
		t.Fatal("ordinary international text rejected")
	}
	raw, err := storeEngagement(d)
	var restored engagement
	if err != nil || readEngagement(raw, &restored) != nil || restored.Name != d.Name || restored.Findings[0].Title != d.Findings[0].Title {
		t.Fatal("text changed during storage")
	}
	for _, s := range []string{"\u200d", " \u200c\n", "private\u202e", "private\u2066", "private\u0000", "private\u200b", strings.Repeat("私", 121)} {
		d.Findings[0].Title = s
		if d.valid(false) {
			t.Fatal("invalid field accepted")
		}
		w := httptest.NewRecorder()
		invalidEngagement(w, engagementChange{Data: &d})
		var result map[string]string
		if w.Code != 400 || json.Unmarshal(w.Body.Bytes(), &result) != nil || result["field"] != "findings[0].title" || result["error"] != "invalid_report_text" || !strings.Contains(result["message"], "Finding 1 Title") || strings.Contains(w.Body.String(), "private") {
			t.Fatal("expected safe field-level error")
		}
	}
	if !bounded(120, strings.Repeat("調", 120)) {
		t.Fatal("character limit counted bytes")
	}
	d = sampleEngagement()
	d.Findings[0].Followup = &followup{Decision: "private\u202e"}
	if field, _ := reportTextProblem(&d); field != "findings[0].followup.decision" {
		t.Fatal("nested diagnosis missing")
	}
}

func TestEngagementAccountPrecondition(t *testing.T) {
	for _, values := range [][]string{{"previous"}, {""}, {"current", "current"}} {
		r := httptest.NewRequest("POST", prefix+"engagements", nil)
		for _, v := range values {
			r.Header.Add("X-ARTEX-Account-ID", v)
		}
		w := httptest.NewRecorder()
		new(Service).engagementHTTP(context.Background(), w, r, actor{Key: "current", Role: reviewer}, func() { t.Fatal("wrong gate") })
		if w.Code != 401 {
			t.Fatal("editor account mismatch was not rejected before processing")
		}
	}
}
