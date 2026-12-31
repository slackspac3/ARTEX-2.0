package db

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func TestServiceScopeWriteBoundary(t *testing.T) {
	t.Parallel()
	d := openScratchMigratedDB(t, "service_scope")
	a := d.Assets()
	task, err := d.CreateTaskWithOptions("service fixture", "Review sample records", TaskCreateOptions{Turbo: true})
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ kind, raw string }{
		{"root_domain", "https://scope.example.test"},
		{"subdomain", "scope.example.test:443"},
		{"subdomain", "scope.example.test：443"},
		{"subdomain", "scope.example.test/path"},
		{"exact_host", "scope.example.test:https"},
		{"exact_host", "scope.example.test?mode=demo"},
		{"ip", "192.0.2.8:80"},
		{"ip", "[2001:db8::1]:443"},
		{"cidr", "192.0.2.0/24:443"},
	} {
		if row, err := a.AddOperatorScope(task.ID, c.kind, c.raw, "fixture"); !errors.Is(err, errServiceScope) || row.ApprovedByOperator {
			t.Fatalf("operator accepted %q: %+v, %v", c.raw, row, err)
		}
		if row, err := a.AddAgentScope(task.ID, c.kind, c.raw, "fixture", "agent"); !errors.Is(err, errServiceScope) || row.ApprovedByOperator {
			t.Fatalf("service became a pending or automated grant for %q: %+v, %v", c.raw, row, err)
		}
	}
	for _, kind := range []string{"service", "endpoint", "subdomain"} {
		if err := a.AddAutoScope(task.ID, kind, "scope.example.test", "https://scope.example.test/", "192.0.2.8"); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.AddAutoScope(task.ID, "subdomain", "scope.example.test:443", "", ""); err != nil {
		t.Fatal(err)
	}

	companies := d.Companies()
	original := []ScopeInput{{Kind: "domain", Value: "kept.example.test"}}
	id, _, _, _, _, err := companies.CreateCompanyWithScope("original", "", original, "", true)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []ScopeInput{
		{Value: "http://192.0.2.8:80/"},
		{Value: "//scope.example.test/"},
		{Kind: "service", Value: "scope.example.test"},
		{Kind: "domain", Value: "scope.example.test:443"},
		{Kind: "domain", Value: "https://private-marker@scope.example.test/"},
		{Kind: "ip", Value: "[2001:db8::1]:443"},
	} {
		batch := []ScopeInput{{Kind: "domain", Value: "new.example.test"}, c}
		var invalid *CompanyScopeValidationError
		if _, _, _, _, _, err := companies.CreateCompanyWithScope("refused", "", batch, "", true); !errors.As(err, &invalid) || strings.Contains(err.Error(), "private-marker") {
			t.Fatalf("create: expected a redacted scope error, got %v", err)
		}
		if _, _, _, _, err := companies.AddScopeInputsChecked(id, batch, "", true); !errors.As(err, &invalid) {
			t.Fatalf("add: %v", err)
		}
		if _, _, _, err := companies.UpdateScopeInputsChecked(id, batch, "", true); !errors.As(err, &invalid) {
			t.Fatalf("replace: %v", err)
		}
		if _, err := a.RegisterTaskAssetScopes(task.ID, batch); !errors.Is(err, ErrTaskAssetInvalid) {
			t.Fatalf("asset registration: %v", err)
		}
	}
	if rows, err := companies.GetScope(id); err != nil || len(rows) != 1 || rows[0].Domain != original[0].Value {
		t.Fatalf("mixed batch changed company scope: %+v, %v", rows, err)
	}
	if rows, err := a.ListTaskScope(task.ID); err != nil || len(rows) != 0 {
		t.Fatalf("qualified input created task scope: %+v, %v", rows, err)
	}
	if err := ValidateCompanyScopeInputBounds([]ScopeInput{
		{Value: "2001:db8::1"}, {Value: "2001:db8::/64"}, {Value: "192.0.2.0/24"},
		{Value: "example.test"}, {Value: "Example: Test Label"},
	}); err != nil {
		t.Fatalf("valid plain entry rejected: %v", err)
	}
}

func TestRetiredScopeCannotJustifyApproval(t *testing.T) {
	t.Parallel()
	d := openScratchMigratedDB(t, "retired_scope")
	task, err := d.CreateTaskWithOptions("retired fixture", "Review sample records", TaskCreateOptions{Turbo: true})
	if err != nil {
		t.Fatal(err)
	}
	for i, reason := range []string{"initial target from task goal", "target-gate approval", "Turbo approved target", "retargeted to new instance"} {
		if _, err := d.Exec(`INSERT INTO task_scope(task_id,kind,domain,source,reason,approved_by_operator)
			VALUES($1,'subdomain',$2,'manual',$3,true)`, task.ID, []string{"one.test", "two.test", "three.test", "four.test"}[i], reason); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := d.Assets().ListTaskScope(task.ID)
	if err != nil || len(rows) != 4 {
		t.Fatalf("missing history: %v, %v", rows, err)
	}
	for _, row := range rows {
		if row.ApprovedByOperator {
			t.Fatalf("retired approval was presented as current: %+v", row)
		}
	}
	if grants, err := operatorScopeGrants(d, task.ID); err != nil || len(grants) != 0 {
		t.Fatalf("retired scope was used for approval: %+v, %v", grants, err)
	}
	if grants, err := operatorScopeGrantsContext(context.Background(), d, task.ID); err != nil || len(grants) != 0 {
		t.Fatalf("retired scope was used for contextual approval: %+v, %v", grants, err)
	}
	var preserved int
	if err := d.QueryRow(`SELECT count(*) FROM task_scope WHERE task_id=$1 AND approved_by_operator`, task.ID).Scan(&preserved); err != nil || preserved != 4 {
		t.Fatalf("historical records changed: %d, %v", preserved, err)
	}
}
