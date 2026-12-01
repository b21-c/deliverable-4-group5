# Product Expiration Tracker

IS 202 Group 5 - Deliverable 5. A web app that helps grocery stores, bakeries and cafes track product expiration dates.

Stack: Node.js + Express, PostgreSQL 15, plain HTML/CSS/JavaScript front end, Docker.

## Screens

| Page | Purpose | Data |
|---|---|---|
| `index.html` | Expiring soon list (employees) | reads `inventory_items`, `products`, `category_settings` |
| `delivery.html` | Log a delivery (form) | writes `products`, `inventory_items` |
| `discard.html` | Record discarded items (form + log) | writes `discards`, updates `inventory_items` |
| `report.html` | Expiration report (report) | reads inventory, writes `expiration_reports` |
| `settings.html` | Manager warning periods | writes `category_settings` |

A daily job writes rows to `expiration_alerts` for items inside their warning window.

## Run locally with Docker

```
docker compose up --build
```

Open http://localhost:3000. The tables are created automatically on first start (`db/schema.sql`).

## Environment variables

| Name | Meaning |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `PGSSL` | set to `true` if the database requires SSL |
| `PORT` | web port (default 3000) |

## Docker Hub publishing

`.github/workflows/docker-publish.yml` builds the image on every push to `main` and pushes it to Docker Hub. Add two repository secrets in GitHub (Settings > Secrets and variables > Actions):

- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN` (a Docker Hub access token)

Image: `https://hub.docker.com/r/<your-username>/expiration-tracker/tags`

Pull command: `docker pull <your-username>/expiration-tracker:<run-number>`

## Deploy on Render

1. Create a PostgreSQL database on Render and copy its connection URL.
2. Create a new Web Service from an existing image: `docker.io/<your-username>/expiration-tracker:latest`.
3. Set `DATABASE_URL` to the database URL. If you use the external URL, also set `PGSSL=true`.
4. Deploy and open the Render URL.
