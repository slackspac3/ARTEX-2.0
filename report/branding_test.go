package report

import (
	"strings"
	"testing"
	"time"

	"github.com/Autumn-27/artex/db"
)

func TestMarkdownExportAttribution(t *testing.T) {
	at := time.Date(2026, 1, 15, 12, 0, 0, 0, time.UTC)
	const supplied = "ARTEX historical label"
	const evidence = "ARTEX finding record. Coverage gaps noted by author."
	f := &db.DBFinding{ID: 1, Name: supplied, Severity: "low", Evidence: evidence}
	for name, text := range map[string]string{
		"task":       Markdown(Input{Title: supplied, GeneratedAt: at}),
		"summary":    FindingsMarkdown([]*db.DBFinding{f, {ID: 2, Name: "Second record", Severity: "low"}}, at),
		"standalone": SingleFindingMarkdown(f, at),
		"empty":      FindingsMarkdown(nil, at),
	} {
		t.Run(name, func(t *testing.T) {
			if strings.Count(text, "\n\nExported by ARTEX 2.0\n\n") != 1 {
				t.Fatal("missing or repeated export attribution")
			}
			if !strings.Contains(text, "- **Generated At**: ") {
				t.Fatal("missing generated timestamp label")
			}
			if name != "empty" && !strings.Contains(text, supplied) {
				t.Fatal("user-supplied historical label changed")
			}
			if (name == "summary" || name == "standalone") && !strings.Contains(text, evidence) {
				t.Fatal("user-supplied evidence changed")
			}
		})
	}
	if csv := string(FindingsCSV([]*db.DBFinding{f})); strings.Contains(csv, "Exported by ARTEX 2.0") || !strings.Contains(csv, supplied) {
		t.Fatal("document attribution must not change CSV data")
	}
}
