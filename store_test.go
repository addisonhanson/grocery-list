package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"sync"
	"testing"
)

func openTestStore(t *testing.T, dir string) *Store {
	t.Helper()
	s, err := OpenStore(dir, itemsFile)
	if err != nil {
		t.Fatalf("OpenStore: %v", err)
	}
	return s
}

func mustAdd(t *testing.T, s *Store, names ...string) {
	t.Helper()
	for _, name := range names {
		if err := s.Add(name, ""); err != nil {
			t.Fatalf("Add(%q): %v", name, err)
		}
	}
}

func TestItemsSurviveRestart(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "new", "folder")
	s := openTestStore(t, dir)
	if got := s.List(); len(got) != 0 {
		t.Fatalf("new store = %v, want empty", got)
	}

	mustAdd(t, s, "milk", "bread", "eggs")
	items := s.List()
	name, checked := "oat milk", true
	if err := s.Update(items[0].ID, ItemUpdate{Name: &name, Checked: &checked}); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(items[1].ID); err != nil {
		t.Fatal(err)
	}

	want := []Item{
		{ID: items[0].ID, Name: "oat milk", Checked: true},
		{ID: items[2].ID, Name: "eggs"},
	}
	if got := openTestStore(t, dir).List(); !reflect.DeepEqual(got, want) {
		t.Errorf("after restart = %v, want %v", got, want)
	}

	if err := s.Clear(); err != nil {
		t.Fatal(err)
	}
	if got := openTestStore(t, dir).List(); len(got) != 0 {
		t.Errorf("after clear and restart = %v, want empty", got)
	}
}

func TestDamagedFileIsNotOverwritten(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, itemsFile)
	if err := os.WriteFile(path, []byte("not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := OpenStore(dir, itemsFile); err == nil {
		t.Error("OpenStore succeeded on a damaged file")
	}
	if got, _ := os.ReadFile(path); string(got) != "not json" {
		t.Errorf("damaged file was changed to %q", got)
	}
}

func TestItemsWithoutIDsGetThem(t *testing.T) {
	dir := t.TempDir()
	old := `[{"item":"milk","checked":true},{"item":"eggs","checked":false}]`
	if err := os.WriteFile(filepath.Join(dir, itemsFile), []byte(old), 0o600); err != nil {
		t.Fatal(err)
	}
	items := openTestStore(t, dir).List()
	if len(items) != 2 || items[0].ID == "" || items[1].ID == "" || items[0].ID == items[1].ID {
		t.Fatalf("items = %v, want two with distinct IDs", items)
	}
	if again := openTestStore(t, dir).List(); !reflect.DeepEqual(again, items) {
		t.Errorf("IDs changed on restart: %v, then %v", items, again)
	}
}

func TestFailedSaveKeepsList(t *testing.T) {
	s := openTestStore(t, t.TempDir())
	mustAdd(t, s, "milk")
	before := s.List()
	s.path = filepath.Join(t.TempDir(), "missing", itemsFile)

	checked := true
	if err := s.Update(before[0].ID, ItemUpdate{Checked: &checked}); err == nil {
		t.Error("Update succeeded without saving")
	}
	if got := s.List(); !reflect.DeepEqual(got, before) {
		t.Errorf("list = %v after failed save, want %v", got, before)
	}
}

// One person deletes items while the other checks off different ones.
func TestConcurrentChangesHitTheRightItems(t *testing.T) {
	dir := t.TempDir()
	s := openTestStore(t, dir)
	const n = 40
	for i := 0; i < n; i++ {
		mustAdd(t, s, fmt.Sprintf("item %d", i))
	}
	items := s.List()

	var wg sync.WaitGroup
	for i, item := range items {
		wg.Add(1)
		go func(i int, id string) {
			defer wg.Done()
			var err error
			if i%2 == 0 {
				err = s.Delete(id)
			} else {
				checked := true
				err = s.Update(id, ItemUpdate{Checked: &checked})
			}
			if err != nil {
				t.Errorf("item %d: %v", i, err)
			}
		}(i, item.ID)
	}
	wg.Wait()

	var want []Item
	for i, item := range items {
		if i%2 == 1 {
			item.Checked = true
			want = append(want, item)
		}
	}
	if got := s.List(); !reflect.DeepEqual(got, want) {
		t.Errorf("list = %v, want %v", got, want)
	}
	if got := openTestStore(t, dir).List(); !reflect.DeepEqual(got, want) {
		t.Errorf("saved list = %v, want %v", got, want)
	}
	if err := s.Delete(items[0].ID); !errors.Is(err, errItemNotFound) {
		t.Errorf("second delete = %v, want errItemNotFound", err)
	}
}
