package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
)

const dataFileName = "items.json"

type Item struct {
	Name    string `json:"item"`
	Checked bool   `json:"checked"`
}

var errIndexOutOfRange = errors.New("index out of range")

// Store is the grocery list, saved to a JSON file on every change.
type Store struct {
	mu    sync.Mutex
	path  string
	items []Item
}

// OpenStore loads the list saved in dir, creating dir if needed. A missing
// data file means an empty list; an unreadable one is an error, so that a
// damaged file is never silently overwritten.
func OpenStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create data folder: %w", err)
	}
	s := &Store{path: filepath.Join(dir, dataFileName), items: []Item{}}

	data, err := os.ReadFile(s.path)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		// First run: start empty.
	case err != nil:
		return nil, fmt.Errorf("read saved list: %w", err)
	default:
		if err := json.Unmarshal(data, &s.items); err != nil {
			return nil, fmt.Errorf("parse %s: %w", s.path, err)
		}
	}

	// Save once now so an unwritable folder fails at startup, not on the
	// first change.
	if err := s.commit(s.items); err != nil {
		return nil, err
	}
	return s, nil
}

// commit writes items to disk and, only if that works, makes them the current
// list. Callers must hold s.mu and pass a slice that doesn't alias s.items
// if they modified it.
func (s *Store) commit(items []Item) error {
	data, err := json.MarshalIndent(items, "", "  ")
	if err != nil {
		return fmt.Errorf("encode list: %w", err)
	}
	if err := writeFileAtomic(s.path, data); err != nil {
		return fmt.Errorf("save list: %w", err)
	}
	s.items = items
	return nil
}

// writeFileAtomic writes to a temporary file in the same folder and renames it
// over path, so a crash leaves either the old file or the new one.
func writeFileAtomic(path string, data []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name()) // fails harmlessly after the rename

	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

// copyItems returns a copy of the list. Callers must hold s.mu.
func (s *Store) copyItems() []Item {
	return append([]Item{}, s.items...)
}

func (s *Store) List() []Item {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.copyItems()
}

func (s *Store) Add(name string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.commit(append(s.copyItems(), Item{Name: name}))
}

func (s *Store) Update(index int, name *string, checked *bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if index < 0 || index >= len(s.items) {
		return errIndexOutOfRange
	}
	items := s.copyItems()
	if name != nil {
		items[index].Name = *name
	}
	if checked != nil {
		items[index].Checked = *checked
	}
	return s.commit(items)
}

func (s *Store) Delete(index int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if index < 0 || index >= len(s.items) {
		return errIndexOutOfRange
	}
	items := s.copyItems()
	return s.commit(append(items[:index], items[index+1:]...))
}

func (s *Store) Clear() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.commit([]Item{})
}
