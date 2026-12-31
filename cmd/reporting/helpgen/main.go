// Command helpgen renders the public guides at image build time.
// The running service never interprets Markdown or reads a path from a request.
package main

import (
	"bytes"
	"fmt"
	"html"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
)

const layout = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>%s</title>
<meta name="application-name" content="ARTEX 2.0">
<link rel="icon" href="/brand-mark.svg" type="image/svg+xml" sizes="any">
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f6fb;color:#201f42;font:16px/1.6 "Segoe UI",Arial,sans-serif;overflow-wrap:anywhere}
nav{display:flex;gap:1rem;flex-wrap:wrap;padding:1rem 5vw;background:#201e47}
nav a{color:white}a{color:#5931be;text-underline-offset:3px}
a:focus-visible{outline:3px solid #cb8421;outline-offset:3px}
main{max-width:1050px;margin:auto;padding:clamp(16px,4vw,50px);background:white}
h1,h2,h3{letter-spacing:-.02em;line-height:1.24}h2{margin-top:2rem;border-top:1px solid #dedfed;padding-top:1.5rem}
details{padding:1rem;border-left:3px solid #5931be;background:#f5f6fb}summary{font-weight:600;cursor:pointer}details ol{columns:2 18rem}details li{break-inside:avoid}
pre{background:#201e47;color:white;padding:1rem;overflow:auto;border-radius:8px}
code{font-size:.9em}table{border-collapse:collapse;font-size:.95rem;display:block;overflow:auto}
th,td{border:1px solid #dedfed;padding:.65rem;vertical-align:top;text-align:left;min-width:9rem}
th{background:#f1edff}li{margin-bottom:.5rem}
@media print{nav{display:none}pre{white-space:pre-wrap}table{overflow:visible}td,th{min-width:0}tr{break-inside:avoid}}
</style></head><body>
<nav aria-label="Reporting Help"><a href="/">ARTEX 2.0</a><a href="installation.html">Integrated Reporting</a>
<a href="red-team-workspaces.html">Workspaces</a><a href="assessment-review.html">Infrastructure and OT</a>
<a href="local-accounts.html">Local Accounts</a><a href="fork-differences.html">Fork Differences</a>
<a href="reporting-faq.html">FAQ</a><a href="reporting-verification.html">Verification</a>
<a href="upstream-maintenance.html">Upstream Maintenance</a><a href="package-maintenance.html">Package Maintenance</a><a href="reporting-database-migration.html">Database Migration</a></nav>
<main>%s</main></body></html>`

func main() {
	if len(os.Args) != 2 {
		log.Fatal("expected an output directory")
	}
	dest := os.Args[1]
	if err := os.MkdirAll(dest, 0755); err != nil {
		log.Fatal(err)
	}
	sources := map[string]string{
		"upstream-maintenance":         "docs/upstream-maintenance.md",
		"package-maintenance":          "docs/package-maintenance.md",
		"reporting-database-migration": "docs/reporting-database-migration.md",
		"local-accounts":               "docs/local-accounts.md",
		"fork-differences":             "docs/fork-differences.md",
		"installation":                 "reporting/README.md",
		"assessment-review":            "docs/assessment-review.md",
		"red-team-workspaces":          "docs/red-team-workspaces.md",
		"assurance-center":             "docs/assurance-center.md",
		"reporting-verification":       "docs/reporting-verification.md",
		"reporting-faq":                "docs/reporting-faq.md",
	}
	renderer := goldmark.New(goldmark.WithExtensions(extension.Table), goldmark.WithParserOptions(parser.WithAutoHeadingID()))
	links := regexp.MustCompile(`href="([^"#]+)(#[^"]*)?"`)
	for name, path := range sources {
		content, err := os.ReadFile(path)
		if err != nil {
			log.Fatal(err)
		}
		var b bytes.Buffer
		if err = renderer.Convert(content, &b); err != nil {
			log.Fatal(err)
		}
		body := b.String()
		if name == "package-maintenance" {
			// Native links keep the guide navigable offline and without scripts.
			var contents strings.Builder
			contents.WriteString(`<details open><summary>Maintenance Topics</summary><ol>`)
			headings := regexp.MustCompile(`<h2 id="([a-z0-9-]+)">([^<]+)</h2>`)
			for _, item := range headings.FindAllStringSubmatch(body, -1) {
				fmt.Fprintf(&contents, `<li><a href="#%s">%s</a></li>`, item[1], item[2])
			}
			contents.WriteString("</ol></details>")
			body = strings.Replace(body, "</h1>", "</h1>"+contents.String(), 1)
		}
		page := links.ReplaceAllStringFunc(body, func(s string) string {
			link := links.FindStringSubmatch(s)
			if strings.Contains(link[1], ":") {
				return s
			}
			target := filepath.ToSlash(filepath.Clean(filepath.Join(filepath.Dir(path), link[1])))
			for slug, file := range sources {
				if target == file {
					return `href="` + slug + ".html" + link[2] + `"`
				}
			}
			return `href="https://github.com/slackspac3/ARTEX-2.0/blob/main/` + target + link[2] + `"`
		})
		title := strings.TrimSpace(strings.TrimPrefix(strings.SplitN(string(content), "\n", 2)[0], "#"))
		if !strings.Contains(title, "ARTEX 2.0") {
			title += " | ARTEX 2.0 Reporting"
		}
		if err = os.WriteFile(filepath.Join(dest, name+".html"), []byte(fmt.Sprintf(layout, html.EscapeString(title), page)), 0644); err != nil {
			log.Fatal(err)
		}
	}
}
