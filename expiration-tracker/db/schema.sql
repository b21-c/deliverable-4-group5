-- Product Expiration Tracker schema (PostgreSQL 15)
-- First five tables come from the Deliverable 3 ERD. category_settings and
-- discards are additions needed for warning periods and discard records.
-- Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS products (
  product_id            SERIAL PRIMARY KEY,
  upc_barcode           VARCHAR(50) UNIQUE,
  product_name          VARCHAR(150) NOT NULL,
  category              VARCHAR(80)  NOT NULL,
  brand                 VARCHAR(80),
  unit_price            NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  default_shelf_life_days INT CHECK (default_shelf_life_days > 0),
  created_at            TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  inventory_id      SERIAL PRIMARY KEY,
  product_id        INT NOT NULL REFERENCES products(product_id),
  batch_number      VARCHAR(50),
  expiration_date   DATE NOT NULL,
  quantity_in_stock INT NOT NULL CHECK (quantity_in_stock >= 0),
  store_location    VARCHAR(80) NOT NULL,
  status            VARCHAR(20) NOT NULL DEFAULT 'active',
  received_date     DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS expiration_alerts (
  alert_id              SERIAL PRIMARY KEY,
  inventory_id          INT NOT NULL REFERENCES inventory_items(inventory_id),
  alert_date            TIMESTAMP NOT NULL DEFAULT NOW(),
  days_until_expiration INT,
  alert_status          VARCHAR(20) NOT NULL DEFAULT 'open',
  action_taken          VARCHAR(100),
  resolved_at           TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  user_id   SERIAL PRIMARY KEY,
  username  VARCHAR(60) NOT NULL UNIQUE,
  user_pw   VARCHAR(255) NOT NULL,
  user_role VARCHAR(20) NOT NULL DEFAULT 'employee'
);

CREATE TABLE IF NOT EXISTS expiration_reports (
  report_id          SERIAL PRIMARY KEY,
  generated_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  report_type        VARCHAR(50) NOT NULL,
  generated_by_user  VARCHAR(60),
  total_items_flagged INT NOT NULL DEFAULT 0,
  total_waste_cost   NUMERIC(10,2) NOT NULL DEFAULT 0,
  notes              TEXT
);

-- Added: manager-set warning period for each product category
CREATE TABLE IF NOT EXISTS category_settings (
  category     VARCHAR(80) PRIMARY KEY,
  warning_days INT NOT NULL CHECK (warning_days >= 0)
);

-- Added: record of discarded items
CREATE TABLE IF NOT EXISTS discards (
  discard_id    SERIAL PRIMARY KEY,
  inventory_id  INT NOT NULL REFERENCES inventory_items(inventory_id),
  quantity      INT NOT NULL CHECK (quantity > 0),
  reason        VARCHAR(100) NOT NULL,
  discarded_by  VARCHAR(60) NOT NULL,
  discarded_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_expiration ON inventory_items (expiration_date);
CREATE INDEX IF NOT EXISTS idx_products_name ON products (lower(product_name));

INSERT INTO category_settings (category, warning_days) VALUES
  ('Dairy', 3),
  ('Bakery', 2),
  ('Produce', 3),
  ('Meat', 2),
  ('Beverages', 5),
  ('Packaged', 7)
ON CONFLICT (category) DO NOTHING;
