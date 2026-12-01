# Build frontend
FROM node:22-alpine AS frontend
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY index.html vite.config.js ./
COPY src ./src
RUN npm run client -- --help >/dev/null 2>&1 || true
RUN npx vite build

# Build Go backend
FROM golang:1.24-alpine AS backend
WORKDIR /app
COPY go.mod ./
COPY api ./api
COPY cmd ./cmd
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o owlcast ./cmd/owlcast

# Final minimal runtime
FROM alpine:3.20
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY --from=frontend /app/dist ./dist
COPY --from=backend /app/owlcast ./owlcast
ENV PORT=3001
ENV PUBLIC_URL=https://owlcast.bond
EXPOSE 3001
CMD ["./owlcast"]
