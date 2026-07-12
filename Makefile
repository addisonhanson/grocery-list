.PHONY: build frontend backend run clean

build: frontend backend

frontend:
	cd web && npm install --no-fund --no-audit && npx tsc

backend:
	go build -o grocery-list .

run: build
	./grocery-list

clean:
	rm -f grocery-list web/public/app.js
