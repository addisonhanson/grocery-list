# Grocery List

A tiny self-hosted grocery list for the household. Add items from any phone or
computer during the week, then check them off at the store.

## Layout

```
main.go        server setup and routes
handlers.go    HTTP handlers
store.go       grocery list, saved to disk (mutex-guarded)
web/src/       TypeScript frontend source
web/public/    static files served at / (index.html + compiled app.js)
Dockerfile     multi-stage build; compose.yaml runs it
```

## Build and run without Docker

Requires Go and Node.js.

```sh
make build     # compiles the frontend (tsc) and the Go binary
make run       # build + start on :8080
go test ./... # run the tests
```

Run the binary from the repo root — it serves static files from `web/public`
by relative path.

## API

| Method | Path          | Body                                  | Notes                                     |
|--------|---------------|---------------------------------------|-------------------------------------------|
| GET    | `/items`      |                                       | JSON array of `{"id": ..., "item": ..., "checked": ...}` |
| POST   | `/items`      | `{"item": "milk"}`                    | 201 on success; new items are unchecked   |
| PUT    | `/items/{id}` | `{"item": "bread", "checked": true}`  | Either field optional; 404 if the item is gone |
| DELETE | `/items/{id}` |                                       | Remove one item; 404 if the item is gone  |
| DELETE | `/items`      |                                       | Clear the whole list ("start fresh")      |

## Run with Docker

Only Docker is needed; Go and Node.js run inside the build.

```sh
git clone https://github.com/addisonhanson/grocery-list.git
cd grocery-list
mkdir -p data                  # create it yourself, or Docker makes it root-owned
docker compose up --build -d
```

The container runs as user 1000, so `data/` must be writable by that user
(check yours with `id -u`; if it isn't 1000, run `sudo chown 1000:1000 data`).

It restarts on its own after a crash or reboot. To update to the latest code:

```sh
git pull
docker compose up --build -d
```

`docker compose logs` shows the server's output, and `docker compose down`
stops it. The list stays in `data/` either way.

## Reaching it

The server listens on port 8080: `http://<machine-ip>:8080` on the home
network, or `http://<tailscale-name>:8080` from anywhere over Tailscale. There
is no login, so don't expose the port to the internet.

## Saved data

The list is saved to `items.json` in the folder named by the `DATA_DIR`
environment variable (default `./data`), so it survives restarts. With Docker
Compose that folder is `/data` in the container and `./data` on the host. To
back up the list, copy that file.
