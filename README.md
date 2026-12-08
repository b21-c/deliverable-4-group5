# Product Expiration Tracker

**IS 202 · Structured System Analysis and Methods · Group 5 · Deliverable 5**

The Product Expiration Tracker is a web app that helps grocery stores, bakeries, and cafés stop selling expired products and cut down on waste. Employees log products when deliveries arrive, see a daily list of items that are about to expire, and record items they throw away. Managers set how early each product category gets flagged and run expiration reports that show how much stock is at risk.

| | |
|---|---|
| **Live app** | https://expiration-tracker-group5.onrender.com |
| **Docker Hub image** | https://hub.docker.com/r/humasal/expiration-tracker/tags |
| **Pull command** | `docker pull humasal/expiration-tracker:1` |
| **Project board** | https://github.com/users/b21-c/projects/7 |

> The live app runs on Render's free plan, so it "sleeps" when nobody is using it. The first visit can take up to a minute to load; after that it is fast.

## The problem

In our interviews, the stores we spoke with checked expiration dates by hand. Expired products were sometimes missed and stayed on the shelf, and stores had no clear record of how much they threw away. Indus Grocery estimated about **1,000aweek**inexpiredproductandClassicBakeryabout**500 a week**.

Our goal was a simple tool that:

- shows staff exactly what to check each day,
- keeps a record of every delivery and every discarded item, and
- gives managers reports on what is expiring and what it is worth.

## Features

**For employees**
- See every item that is close to expiring, soonest first, with colour-coded urgency.
- Search the list by product, category, or shelf location.
- Log a delivery: product, category, location, quantity, expiration date, and optional price, brand, barcode, and batch number.
- Record discarded items with a quantity and reason. Stock goes down automatically.

**For managers**
- Set a warning period for each category (for example, Bakery 2 days, Dairy 3 days, Packaged 7 days).
- Run an expiration report for any number of days ahead, showing items flagged, total units, and dollar value at risk.
- Save reports to the database or print them.

**Behind the scenes**
- A daily job creates an alert for every item inside its warning period.
- Input is checked before saving (for example, quantity must be above 0, prices cannot be negative, and you cannot discard more than is in stock).

## Screens

| Screen | Page | Who uses it | What it does |
|---|---|---|---|
| Expiring today | `index.html` | Employees | Lists items inside their warning period, soonest first |
| Log delivery | `delivery.html` | Employees | Form for entering new stock |
| Discard | `discard.html` | Employees | Form for recording thrown-away items, plus a log of recent discards |
| Report | `report.html` | Managers | Expiration report with totals and value at risk |
| Warning periods | `settings.html` | Managers | Set how many days ahead each category is flagged |

Every page shares the same header and menu, so users always know where they are.

## Technologies

| Part | Technology |
|---|---|
| Front end | HTML, CSS, JavaScript |
| Back end | Node.js 20+ with Express |
| Database | PostgreSQL 15 |
| Containers | Docker and Docker Compose |
| Automation (CI/CD) | GitHub Actions |
| Image registry | Docker Hub |
| Hosting | Render (web service and PostgreSQL database) |
| Project management | GitHub Projects |
| Editor | VS Code |

## Repository structure

```
deliverable-4-group5/
├── .github/
│   └── workflows/
│       └── docker-publish.yml   # builds the image and pushes it to Docker Hub
├── expiration-tracker/          # the application
│   ├── db/
│   │   └── schema.sql           # creates the database tables
│   ├── public/                  # the web pages
│   │   ├── index.html           # Expiring today
│   │   ├── delivery.html        # Log delivery
│   │   ├── discard.html         # Discard
│   │   ├── report.html          # Report
│   │   ├── settings.html        # Warning periods
│   │   ├── app.js               # shared JavaScript
│   │   └── style.css            # shared styles
│   ├── server.js                # the server and API
│   ├── Dockerfile               # how to build the app image
│   ├── docker-compose.yml       # runs the app and database together locally
│   └── package.json             # Node.js dependencies
└── README.md
```

## Database design

The first five tables come from our ERD. We added two tables to support warning periods and discard records. All tables are created automatically from `db/schema.sql` the first time the app starts.

| Table | What it stores | Used by |
|---|---|---|
| `products` | Product name, category, brand, barcode, price | Log delivery |
| `inventory_items` | Each delivery: product, quantity, location, expiration date, status | Every screen |
| `expiration_alerts` | Alerts created by the daily job | Daily alert job |
| `users` | User accounts and roles (from the ERD, for future logins) | Not used yet |
| `expiration_reports` | Saved reports: date, items flagged, value at risk | Report |
| `category_settings` *(added)* | Warning days for each category | Warning periods, Expiring today |
| `discards` *(added)* | What was thrown away, how many, why, and by whom | Discard |

**Default warning periods:** Dairy 3 days, Bakery 2, Produce 3, Meat 2, Beverages 5, Packaged 7. Managers can change these on the Warning periods screen.

## Deployment on Render

The app runs as a container on Render, set up like this:

1. **Database:** a free PostgreSQL database on Render, in the Virginia (US East) region.
2. **Web service:** created from the existing image `docker.io/humasal/expiration-tracker:latest`, in the same region.
3. **Setting:** `DATABASE_URL` is set to the database's internal address in Render's Environment settings.
4. **Updating:** after the GitHub Action publishes a new image, choose **Manual Deploy → Deploy latest reference** in Render to run it.

Live app: https://expiration-tracker-group5.onrender.com

## Project phases

| Phase | Deliverable | Main work |
|---|---|---|
| 1. Planning | D1: Project Initiation | System request, feasibility, cost-benefit analysis, team setup |
| 2. Analysis | D2: Requirements and Use Cases | Store interviews, requirements, use case diagram |
| 3. Design (data) | D3: Project Database in Docker | ERD, database script, Docker Compose, GitHub repository |
| 4. Design (architecture) | D4: Data Modeling and Starting Design | Alternative matrix, system architecture, hardware and software choices |
| 5. Implementation and closing | D5: Closing | Interface prototypes, working program, GitHub Action, Docker Hub, Render deployment, demo |

## Team

| Name | Role | Email |
|---|---|---|
| Ron Bitange | Project Manager | Ronaldb1@umbc.edu |
| Brandon Choi | UI/UX Designer, contact person | brandoc1@umbc.edu |
| David Daniel | Business Analyst | davidd5@umbc.edu |
| Samarth Manjunath | Systems Analyst | samartm3@umbc.edu |
| Huma Salman | Business Analyst | humas1@umbc.edu |
