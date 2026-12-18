# Grocery List

A tiny self-hosted grocery list for the household. Add items from any phone or
computer on the home network during the week, then check them off at the store.

## Layout

```
main.go        server setup and routes
handlers.go    HTTP handlers
store.go       grocery list, saved to disk (mutex-guarded)
web/src/       TypeScript frontend source
web/public/    static files served at / (index.html + compiled app.js)
```

## Build and run

Requires Go and Node.js.

```sh
make build   # compiles the frontend (tsc) and the Go binary
make run     # build + start on :8080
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

## Hosting at home

The server listens on all interfaces on port 8080, so once it's running,
anything on your Wi-Fi can reach it at `http://<machine-ip>:8080` (find the IP
with `ip addr`). Give the machine a static IP or DHCP reservation in your
router so the address doesn't change, then bookmark it on your phones.

To keep it running across reboots, a minimal systemd unit
(`/etc/systemd/system/grocery-list.service`):

```ini
[Unit]
Description=Grocery list server
After=network.target

[Service]
WorkingDirectory=/home/addison/projects/grocery-list
ExecStart=/home/addison/projects/grocery-list/grocery-list
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then `sudo systemctl enable --now grocery-list`.

## Saved data

The list is saved to `items.json` in the folder named by the `DATA_DIR`
environment variable (default `./data`), so it survives restarts.
