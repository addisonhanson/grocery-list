package main

import (
	"log"
	"net/http"
	"os"
)

func newMux(items, staples *Store) *http.ServeMux {
	mux := http.NewServeMux()
	list := &server{store: items}
	regulars := &server{store: staples}

	mux.Handle("/", http.FileServer(http.Dir("web/public")))
	mux.HandleFunc("/healthz", healthzHandler)
	mux.HandleFunc("/items", list.itemsHandler)
	mux.HandleFunc("/items/{id}", list.itemsHandler)
	mux.HandleFunc("POST /items/staples", func(w http.ResponseWriter, r *http.Request) {
		if err := items.AddStaples(staples.List()); err != nil {
			writeStoreError(w, err)
		}
	})
	mux.HandleFunc("/staples", regulars.itemsHandler)
	mux.HandleFunc("/staples/{id}", regulars.itemsHandler)
	return mux
}

func main() {
	dataDir := os.Getenv("DATA_DIR")
	if dataDir == "" {
		dataDir = "./data"
	}
	items, err := OpenStore(dataDir, itemsFile)
	if err != nil {
		log.Fatal(err)
	}
	staples, err := OpenStore(dataDir, staplesFile)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("saving lists in %s", dataDir)

	addr := ":8080"
	log.Printf("listening on %s", addr)
	if err := http.ListenAndServe(addr, newMux(items, staples)); err != nil {
		log.Fatal(err)
	}
}
