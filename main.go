package main

import (
	"log"
	"net/http"
	"os"
)

func newMux(store *Store) *http.ServeMux {
	mux := http.NewServeMux()
	s := &server{store: store}

	mux.Handle("/", http.FileServer(http.Dir("web/public")))
	mux.HandleFunc("/healthz", healthzHandler)
	mux.HandleFunc("/items", s.itemsHandler)
	mux.HandleFunc("/items/{id}", s.itemsHandler)
	return mux
}

func main() {
	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "./data"
	}
	store, err := OpenStore(dataDir)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("saving the list in %s", dataDir)

	addr := ":8080"
	log.Printf("listening on %s", addr)
	if err := http.ListenAndServe(addr, newMux(store)); err != nil {
		log.Fatal(err)
	}
}
