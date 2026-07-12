package main

import (
	"encoding/json"
	"net/http"
	"strconv"
)

func healthzHandler(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	w.Write([]byte("ok"))
}

func itemsHandler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		listItemsHandler(w, r)
	case http.MethodPost:
		createItemHandler(w, r)
	case http.MethodPut:
		updateItemHandler(w, r)
	case http.MethodDelete:
		if r.PathValue("id") == "" {
			clearItemsHandler(w, r)
		} else {
			deleteItemHandler(w, r)
		}
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func listItemsHandler(w http.ResponseWriter, r *http.Request) {
	json.NewEncoder(w).Encode(listItems())
}

func createItemHandler(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Item string `json:"item"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Item == "" {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	addItem(body.Item)
	w.WriteHeader(http.StatusCreated)
}

func updateItemHandler(w http.ResponseWriter, r *http.Request) {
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
	if err := updateItem(index, body.Item, body.Checked); err != nil {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func deleteItemHandler(w http.ResponseWriter, r *http.Request) {
	index, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		http.Error(w, "invalid item id", http.StatusBadRequest)
		return
	}
	if err := deleteItem(index); err != nil {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func clearItemsHandler(w http.ResponseWriter, r *http.Request) {
	clearItems()
	w.WriteHeader(http.StatusOK)
}
