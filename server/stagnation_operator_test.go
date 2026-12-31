package server

import "testing"

func TestStagnationAllowsOperatorQuestionAndKeepsWarning(t *testing.T) {
	e := NewEngine(nil)
	e.registerWorkForTask("t", 42, func(error) {})
	defer e.detachWork(42)
	const warning = "Endpoint GET /sample repeated 25 times"
	e.WarnTask("t", warning)
	if msg, ok := e.drainWarnForTool(42, "ask_operator", nil); ok {
		t.Fatalf("question consumed warning: %q", msg)
	}
	if msg, ok := e.drainWarnForTool(42, "WebFetch", nil); !ok || msg != warning {
		t.Fatalf("next request got (%q, %t), want queued warning", msg, ok)
	}

	const unavailable = "[Target health] unavailable"
	e.WarnTask("t", unavailable)
	if _, ok := e.drainWarnForTool(42, "lease_status", nil); ok {
		t.Fatal("target-health warning intercepted a status read")
	}
	if msg, ok := e.drainWarnForTool(42, "ask_operator", nil); !ok || msg != unavailable {
		t.Fatalf("operator question got (%q, %t), want queued health warning", msg, ok)
	}
	if msg, ok := e.drainWarn(42); ok {
		t.Fatalf("warning delivered twice: %q", msg)
	}
}
