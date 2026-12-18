package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// call sends a request and checks the status code.
func call(t *testing.T, h http.Handler, method, path, body string, want int) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	if rec.Code != want {
		t.Fatalf("%s %s = %d, want %d (%s)", method, path, rec.Code, want, rec.Body)
	}
	return rec
}

func getItems(t *testing.T, h http.Handler) []Item {
	t.Helper()
	var items []Item
	rec := call(t, h, "GET", "/items", "", http.StatusOK)
	if err := json.Unmarshal(rec.Body.Bytes(), &items); err != nil {
		t.Fatal(err)
	}
	return items
}

func TestAPI(t *testing.T) {
	dir := t.TempDir()
	h := newMux(openTestStore(t, dir))

	if got := strings.TrimSpace(call(t, h, "GET", "/items", "", 200).Body.String()); got != "[]" {
		t.Errorf("empty list = %s, want []", got)
	}
	call(t, h, "POST", "/items", `{"item":"milk"}`, http.StatusCreated)
	call(t, h, "POST", "/items", `{"item":""}`, http.StatusBadRequest)

	id := getItems(t, h)[0].ID
	call(t, h, "PUT", "/items/"+id, `{"item":"oat milk","checked":true}`, http.StatusOK)
	call(t, h, "PUT", "/items/"+id, `{}`, http.StatusBadRequest)
	call(t, h, "PUT", "/items/"+id, `{"item":""}`, http.StatusBadRequest)

	// A new server on the same folder sees the same list.
	h = newMux(openTestStore(t, dir))
	items := getItems(t, h)
	if want := (Item{ID: id, Name: "oat milk", Checked: true}); len(items) != 1 || items[0] != want {
		t.Fatalf("after restart = %v, want [%v]", items, want)
	}

	call(t, h, "DELETE", "/items", "", http.StatusOK)
	if items := getItems(t, h); len(items) != 0 {
		t.Errorf("after clear = %v, want empty", items)
	}
}

// Both people load the list, one deletes an item, then the other acts on the
// copy they loaded earlier.
func TestStaleListDoesNotChangeWrongItem(t *testing.T) {
	h := newMux(openTestStore(t, t.TempDir()))
	for _, name := range []string{"milk", "bread", "eggs"} {
		call(t, h, "POST", "/items", `{"item":"`+name+`"}`, http.StatusCreated)
	}
	stale := getItems(t, h)
	milk, bread, eggs := stale[0], stale[1], stale[2]

	call(t, h, "DELETE", "/items/"+milk.ID, "", http.StatusOK)
	call(t, h, "PUT", "/items/"+bread.ID, `{"checked":true}`, http.StatusOK)
	call(t, h, "PUT", "/items/"+milk.ID, `{"checked":true}`, http.StatusNotFound)
	call(t, h, "DELETE", "/items/"+milk.ID, "", http.StatusNotFound)

	bread.Checked = true
	got := getItems(t, h)
	if len(got) != 2 || got[0] != bread || got[1] != eggs {
		t.Errorf("list = %v, want [%v %v]", got, bread, eggs)
	}
}
