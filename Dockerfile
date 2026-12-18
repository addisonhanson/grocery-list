# Front end: TypeScript -> web/public/app.js
FROM node:24-alpine AS frontend
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
RUN npx tsc

# Server: a static Go binary
FROM golang:1.27-alpine AS backend
WORKDIR /src
COPY go.mod *.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /grocery-list .

# The server finds web/public relative to its working directory.
FROM scratch
WORKDIR /app
COPY --from=backend /grocery-list ./grocery-list
COPY --from=frontend /src/web/public ./web/public
ENV DATA_DIR=/data
USER 1000:1000
EXPOSE 8080
ENTRYPOINT ["/app/grocery-list"]
