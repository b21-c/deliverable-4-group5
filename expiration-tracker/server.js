const express = require('express');
const fs = require('fs');
const path = require('path');
const pg = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifting)
pg.types.setTypeParser(1082, (v) => v);

const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/expiration_tracker',
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
});

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, msg) => res.status(400).json({ error: msg });

// Shared query: active stock that is inside its warning window.
// $1 = optional override in days (null = use each category's warning period)
const EXPIRING_SQL = `
  SELECT i.inventory_id, p.product_name, p.category, p.brand, i.batch_number,
         i.store_location, i.quantity_in_stock, i.expiration_date,
         (i.expiration_date - CURRENT_DATE) AS days_left,
         p.unit_price,
         COALESCE(c.warning_days, 3) AS warning_days
  FROM inventory_items i
  JOIN products p ON p.product_id = i.product_id
  LEFT JOIN category_settings c ON lower(c.category) = lower(p.category)
  WHERE i.status = 'active'
    AND i.quantity_in_stock > 0
    AND i.expiration_date <= CURRENT_DATE + COALESCE($1::int, c.warning_days, 3)
  ORDER BY i.expiration_date, p.product_name`;

app.get('/api/health', wrap(async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
}));

// ---- Form: log a delivery (writes products + inventory_items) ----
app.post('/api/deliveries', wrap(async (req, res) => {
  const b = req.body || {};
  const name = (b.product_name || '').trim();
  const category = (b.category || '').trim();
  const location = (b.store_location || '').trim();
  const qty = Number(b.quantity);
  const price = b.unit_price === '' || b.unit_price == null ? 0 : Number(b.unit_price);
  const upc = (b.upc_barcode || '').trim() || null;

  if (!name) return bad(res, 'Product name is required.');
  if (!category) return bad(res, 'Category is required.');
  if (!location) return bad(res, 'Shelf location is required.');
  if (!Number.isInteger(qty) || qty <= 0) return bad(res, 'Quantity must be a whole number above 0.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.expiration_date || '')) return bad(res, 'Expiration date is required.');
  if (Number.isNaN(price) || price < 0) return bad(res, 'Price cannot be negative.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let found;
    if (upc) {
      found = await client.query('SELECT product_id FROM products WHERE upc_barcode = $1', [upc]);
    } else {
      found = await client.query(
        'SELECT product_id FROM products WHERE lower(product_name) = lower($1) AND lower(category) = lower($2) LIMIT 1',
        [name, category]
      );
    }
    let productId;
    if (found.rows.length) {
      productId = found.rows[0].product_id;
    } else {
      const ins = await client.query(
        `INSERT INTO products (upc_barcode, product_name, category, brand, unit_price)
         VALUES ($1, $2, $3, $4, $5) RETURNING product_id`,
        [upc, name, category, (b.brand || '').trim() || null, price]
      );
      productId = ins.rows[0].product_id;
    }
    const inv = await client.query(
      `INSERT INTO inventory_items (product_id, batch_number, expiration_date, quantity_in_stock, store_location)
       VALUES ($1, $2, $3, $4, $5) RETURNING inventory_id`,
      [productId, (b.batch_number || '').trim() || null, b.expiration_date, qty, location]
    );
    await client.query('COMMIT');
    res.status(201).json({ inventory_id: inv.rows[0].inventory_id, product_id: productId });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// ---- Inventory search ----
app.get('/api/inventory', wrap(async (req, res) => {
  const q = `%${(req.query.search || '').trim()}%`;
  const r = await pool.query(
    `SELECT i.inventory_id, p.product_name, p.category, i.store_location,
            i.quantity_in_stock, i.expiration_date,
            (i.expiration_date - CURRENT_DATE) AS days_left
     FROM inventory_items i JOIN products p ON p.product_id = i.product_id
     WHERE i.status = 'active' AND i.quantity_in_stock > 0
       AND (p.product_name ILIKE $1 OR p.category ILIKE $1 OR i.store_location ILIKE $1)
     ORDER BY i.expiration_date, p.product_name
     LIMIT 200`,
    [q]
  );
  res.json(r.rows);
}));

// ---- Daily expiring list (per-category warning periods) ----
app.get('/api/expiring', wrap(async (req, res) => {
  const r = await pool.query(EXPIRING_SQL, [null]);
  res.json(r.rows);
}));

// ---- Form: record discarded items ----
app.post('/api/discards', wrap(async (req, res) => {
  const b = req.body || {};
  const invId = Number(b.inventory_id);
  const qty = Number(b.quantity);
  const reason = (b.reason || '').trim();
  const by = (b.discarded_by || '').trim();
  if (!Number.isInteger(invId)) return bad(res, 'Choose a product.');
  if (!Number.isInteger(qty) || qty <= 0) return bad(res, 'Quantity must be a whole number above 0.');
  if (!reason) return bad(res, 'Reason is required.');
  if (!by) return bad(res, 'Your name is required.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query(
      'SELECT quantity_in_stock FROM inventory_items WHERE inventory_id = $1 FOR UPDATE',
      [invId]
    );
    if (!cur.rows.length) {
      await client.query('ROLLBACK');
      return bad(res, 'Product not found.');
    }
    if (qty > cur.rows[0].quantity_in_stock) {
      await client.query('ROLLBACK');
      return bad(res, `Only ${cur.rows[0].quantity_in_stock} left in stock.`);
    }
    await client.query(
      `UPDATE inventory_items
       SET quantity_in_stock = quantity_in_stock - $1,
           status = CASE WHEN quantity_in_stock - $1 = 0 THEN 'discarded' ELSE status END
       WHERE inventory_id = $2`,
      [qty, invId]
    );
    const d = await client.query(
      `INSERT INTO discards (inventory_id, quantity, reason, discarded_by)
       VALUES ($1, $2, $3, $4) RETURNING discard_id`,
      [invId, qty, reason, by]
    );
    await client.query('COMMIT');
    res.status(201).json({ discard_id: d.rows[0].discard_id });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// ---- Discard log (report data) ----
app.get('/api/discards', wrap(async (req, res) => {
  const r = await pool.query(
    `SELECT d.discard_id, d.discarded_at, p.product_name, p.category, d.quantity,
            d.reason, d.discarded_by, (d.quantity * p.unit_price) AS value
     FROM discards d
     JOIN inventory_items i ON i.inventory_id = d.inventory_id
     JOIN products p ON p.product_id = i.product_id
     ORDER BY d.discarded_at DESC
     LIMIT 100`
  );
  res.json(r.rows);
}));

// ---- Expiration report: products expiring within N days ----
async function buildReport(days) {
  const r = await pool.query(EXPIRING_SQL, [days]);
  const rows = r.rows;
  const totalValue = rows.reduce((s, x) => s + Number(x.unit_price) * x.quantity_in_stock, 0);
  return {
    days,
    rows,
    total_items: rows.length,
    total_units: rows.reduce((s, x) => s + x.quantity_in_stock, 0),
    total_value: Math.round(totalValue * 100) / 100,
  };
}

app.get('/api/report', wrap(async (req, res) => {
  const days = Number(req.query.days ?? 7);
  if (!Number.isInteger(days) || days < 0 || days > 365) return bad(res, 'Days must be between 0 and 365.');
  res.json(await buildReport(days));
}));

// Save a generated report into expiration_reports
app.post('/api/report', wrap(async (req, res) => {
  const days = Number(req.body?.days ?? 7);
  if (!Number.isInteger(days) || days < 0 || days > 365) return bad(res, 'Days must be between 0 and 365.');
  const rep = await buildReport(days);
  const r = await pool.query(
    `INSERT INTO expiration_reports (report_type, generated_by_user, total_items_flagged, total_waste_cost, notes)
     VALUES ($1, $2, $3, $4, $5) RETURNING report_id, generated_at`,
    [`Expiring within ${days} days`, (req.body?.generated_by || '').trim() || null,
     rep.total_items, rep.total_value, (req.body?.notes || '').trim() || null]
  );
  res.status(201).json(r.rows[0]);
}));

// ---- Manager: warning periods per category ----
app.get('/api/categories', wrap(async (req, res) => {
  const r = await pool.query('SELECT category, warning_days FROM category_settings ORDER BY category');
  res.json(r.rows);
}));

app.put('/api/categories/:category', wrap(async (req, res) => {
  const days = Number(req.body?.warning_days);
  if (!Number.isInteger(days) || days < 0 || days > 60) return bad(res, 'Warning days must be between 0 and 60.');
  await pool.query(
    `INSERT INTO category_settings (category, warning_days) VALUES ($1, $2)
     ON CONFLICT (category) DO UPDATE SET warning_days = EXCLUDED.warning_days`,
    [req.params.category, days]
  );
  res.json({ category: req.params.category, warning_days: days });
}));

// ---- Daily alert job: writes expiration_alerts rows once per day per item ----
async function generateAlerts() {
  const r = await pool.query(
    `INSERT INTO expiration_alerts (inventory_id, days_until_expiration, alert_status)
     SELECT i.inventory_id, (i.expiration_date - CURRENT_DATE), 'open'
     FROM inventory_items i
     JOIN products p ON p.product_id = i.product_id
     LEFT JOIN category_settings c ON lower(c.category) = lower(p.category)
     WHERE i.status = 'active' AND i.quantity_in_stock > 0
       AND i.expiration_date <= CURRENT_DATE + COALESCE(c.warning_days, 3)
       AND NOT EXISTS (
         SELECT 1 FROM expiration_alerts a
         WHERE a.inventory_id = i.inventory_id AND a.alert_date::date = CURRENT_DATE)`
  );
  console.log(`Alert job: ${r.rowCount} new alert(s)`);
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

async function start() {
  // Create tables on first run so a fresh database just works
  const schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
  await pool.query(schema);
  await generateAlerts().catch((e) => console.error('Alert job failed', e));
  setInterval(() => generateAlerts().catch((e) => console.error('Alert job failed', e)), 24 * 60 * 60 * 1000);
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Expiration Tracker running on port ${port}`));
}

start().catch((e) => {
  console.error('Failed to start', e);
  process.exit(1);
});
