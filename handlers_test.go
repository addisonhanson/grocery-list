package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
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

func openTestMux(t *testing.T, dir string) http.Handler {
	t.Helper()
	staples, err := OpenStore(dir, staplesFile)
	if err != nil {
		t.Fatal(err)
	}
	return newMux(openTestStore(t, dir), staples)
}

func getItems(t *testing.T, h http.Handler) []Item {
	t.Helper()
	return getList(t, h, "/items")
}

func getList(t *testing.T, h http.Handler, path string) []Item {
	t.Helper()
	var items []Item
	rec := call(t, h, "GET", path, "", http.StatusOK)
	if err := json.Unmarshal(rec.Body.Bytes(), &items); err != nil {
		t.Fatal(err)
	}
	return items
}

func TestAPI(t *testing.T) {
	dir := t.TempDir()
	h := openTestMux(t, dir)

	if got := strings.TrimSpace(call(t, h, "GET", "/items", "", 200).Body.String()); got != "[]" {
		t.Errorf("empty list = %s, want []", got)
	}
	call(t, h, "POST", "/items", `{"item":"milk"}`, http.StatusCreated)
	call(t, h, "POST", "/items", `{"item":""}`, http.StatusBadRequest)

	id := getItems(t, h)[0].ID
	call(t, h, "PUT", "/items/"+id, `{"item":"oat milk","checked":true,"aisle":"Drinks"}`, http.StatusOK)
	call(t, h, "PUT", "/items/"+id, `{}`, http.StatusBadRequest)
	call(t, h, "PUT", "/items/"+id, `{"item":""}`, http.StatusBadRequest)

	// A new server on the same folder sees the same list.
	h = openTestMux(t, dir)
	items := getItems(t, h)
	if want := (Item{ID: id, Name: "oat milk", Checked: true, Aisle: "Drinks"}); len(items) != 1 || items[0] != want {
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
	h := openTestMux(t, t.TempDir())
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

func TestStaples(t *testing.T) {
	dir := t.TempDir()
	h := openTestMux(t, dir)
	for _, name := range []string{"Milk", "Eggs"} {
		call(t, h, "POST", "/staples", `{"item":"`+name+`"}`, http.StatusCreated)
	}
	call(t, h, "POST", "/staples", `{"item":"Cards","aisle":"Household"}`, http.StatusCreated)
	cards := getList(t, h, "/staples")[2]
	if items := getItems(t, h); len(items) != 0 {
		t.Fatalf("staples leaked onto the list: %v", items)
	}

	// Milk is already there under another spelling, and eggs are in the cart.
	for _, name := range []string{"milk ", "Eggs", "Birthday cake"} {
		call(t, h, "POST", "/items", `{"item":"`+name+`"}`, http.StatusCreated)
	}
	call(t, h, "PUT", "/items/"+getItems(t, h)[1].ID, `{"checked":true}`, http.StatusOK)

	// Both people press the button at once.
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/items/staples", nil))
		}()
	}
	wg.Wait()

	items := getItems(t, h)
	var names []string
	for _, item := range items {
		if item.Checked || item.ID == "" {
			t.Errorf("%v should have an ID and be unchecked", item)
		}
		names = append(names, item.Name)
	}
	if got, want := strings.Join(names, ","), "milk ,Eggs,Birthday cake,Cards"; got != want {
		t.Fatalf("list = %q, want %q", got, want)
	}
	if items[3].Aisle != "Household" || items[3].ID == cards.ID {
		t.Errorf("added staple = %v, want its own ID and the staple's section", items[3])
	}

	// Clearing the week's list keeps the staples, across a restart too.
	call(t, h, "DELETE", "/items", "", http.StatusOK)
	if got := getList(t, openTestMux(t, dir), "/staples"); len(got) != 3 {
		t.Errorf("staples after clear and restart = %v, want 3", got)
	}
}
