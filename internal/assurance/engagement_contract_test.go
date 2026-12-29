package assurance

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"reflect"
	"testing"
	"time"
)

// Both the web editor and the managed release endpoint check this synthetic
// fixture. Comparing the complete JSON object catches extra private keys.
//
//go:embed testdata/harbor.json
var harborFixture []byte

func TestEngagementWebContract(t *testing.T) {
	var want struct {
		Data    engagement     `json:"data"`
		Release map[string]any `json:"release"`
	}
	decoder := json.NewDecoder(bytes.NewReader(harborFixture))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&want); err != nil {
		t.Fatal(err)
	}
	if !want.Data.valid(false) || !want.Data.valid(true) {
		t.Fatal("web fixture failed the managed submission rules")
	}
	encoded, err := json.Marshal(want.Data.release(3, time.Now()))
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err = json.Unmarshal(encoded, &got); err != nil {
		t.Fatal(err)
	}
	delete(got, "approved")
	delete(got, "revision")
	if !reflect.DeepEqual(got, want.Release) {
		t.Fatalf("server projection differs from the client preview: %s", encoded)
	}
}

func TestEngagementStorage(t *testing.T) {
	legacy := sampleEngagement()
	old, _ := json.Marshal(legacy)
	raw, err := storeEngagement(legacy)
	if err != nil || !bytes.Equal(raw, old) {
		t.Fatal("legacy storage changed", err)
	}
	var roundtrip engagement
	if err = readEngagement(raw, &roundtrip); err != nil || !reflect.DeepEqual(roundtrip, legacy) {
		t.Fatal("legacy record no longer readable", err)
	}
	blank := engagement{brief: brief{
		Version: reviewedFormat, Name: "Empty draft", Events: []observation{}, Responses: []responseTrack{}, Objectives: []serviceObjective{},
	}, Findings: []findingReview{}}
	for _, d := range []engagement{blank, reviewedEngagement()} {
		raw, err = storeEngagement(d)
		if err != nil {
			t.Fatal(err)
		}
		// Legacy decoders expect this key to be an array. They must fail
		// before any stage transition, destructive save or report export.
		var oldView struct {
			Events []json.RawMessage `json:"events"`
		}
		if json.Unmarshal(raw, &oldView) == nil {
			t.Fatal("old service could read v2 records")
		}
		if err = readEngagement(raw, &roundtrip); err != nil || !reflect.DeepEqual(roundtrip, d) {
			t.Fatal("reviewed record changed on storage", err)
		}
		api, _ := json.Marshal(d)
		if err = readEngagement(api, &roundtrip); err == nil {
			t.Fatal("accepted an unsafe v2 database layout")
		}
	}
	if readEngagement([]byte(`{"version":3}`), &roundtrip) == nil {
		t.Fatal("accepted a future storage version")
	}
}
