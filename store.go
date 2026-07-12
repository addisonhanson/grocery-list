package main

import (
	"errors"
	"sync"
)

type Item struct {
	Name    string `json:"item"`
	Checked bool   `json:"checked"`
}

var (
	groceryList []Item
	mu          sync.Mutex
)

var errIndexOutOfRange = errors.New("index out of range")

func addItem(name string) {
	mu.Lock()
	defer mu.Unlock()
	groceryList = append(groceryList, Item{Name: name})
}

func listItems() []Item {
	mu.Lock()
	defer mu.Unlock()
	items := make([]Item, len(groceryList))
	copy(items, groceryList)
	return items
}

func updateItem(index int, name *string, checked *bool) error {
	mu.Lock()
	defer mu.Unlock()
	if index < 0 || index >= len(groceryList) {
		return errIndexOutOfRange
	}
	if name != nil {
		groceryList[index].Name = *name
	}
	if checked != nil {
		groceryList[index].Checked = *checked
	}
	return nil
}

func deleteItem(index int) error {
	mu.Lock()
	defer mu.Unlock()
	if index < 0 || index >= len(groceryList) {
		return errIndexOutOfRange
	}
	groceryList = append(groceryList[:index], groceryList[index+1:]...)
	return nil
}

func clearItems() {
	mu.Lock()
	defer mu.Unlock()
	groceryList = nil
}
