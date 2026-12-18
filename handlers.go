package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
)

type server struct {
	store *Store
}

// writeStoreError reports a missing item as 404 and anything else (a failed
// save) as 500.
func writeStoreError(w http.ResponseWriter, err error) {
	if errors.Is(err, errIndexOutOfRange) {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	log.Print(err)
	http.Error(w, "could not save the list", http.StatusInternalServerError)
}

func healthzHandler(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	w.Write([]byte("ok"))
}

func (s *server) itemsHandler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		s.listItemsHandler(w, r)
	case http.MethodPost:
		s.createItemHandler(w, r)
	case http.MethodPut:
		s.updateItemHandler(w, r)
	case http.MethodDelete:
		if r.PathValue("id") == "" {
			s.clearItemsHandler(w, r)
		} else {
			s.deleteItemHandler(w, r)
		}
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (s *server) listItemsHandler(w http.ResponseWriter, r *http.Request) {
	json.NewEncoder(w).Encode(s.store.List())
}

func (s *server) createItemHandler(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Item string `json:"item"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Item == "" {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	if err := s.store.Add(body.Item); err != nil {
		writeStoreError(w, err)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

func (s *server) updateItemHandler(w http.ResponseWriter, r *http.Request) {
	index, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		http.Error(w, "invalid item id", http.StatusBadRequest)
		return
	}
	var body struct {
		Item    *string `json:"item"`
		Checked *bool   `json:"checked"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	if body.Item == nil && body.Checked == nil {
		http.Error(w, "nothing to update", http.StatusBadRequest)
		return
	}
	if body.Item != nil && *body.Item == "" {
		http.Error(w, "item cannot be empty", http.StatusBadRequest)
		return
	}
	if err := s.store.Update(index, body.Item, body.Checked); err != nil {
		writeStoreError(w, err)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (s *server) deleteItemHandler(w http.ResponseWriter, r *http.Request) {
	index, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		http.Error(w, "invalid item id", http.StatusBadRequest)
		return
	}
	if err := s.store.Delete(index); err != nil {
		writeStoreError(w, err)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (s *server) clearItemsHandler(w http.ResponseWriter, r *http.Request) {
	if err := s.store.Clear(); err != nil {
		writeStoreError(w, err)
		return
	}
	w.WriteHeader(http.StatusOK)
}
