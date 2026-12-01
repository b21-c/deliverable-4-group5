const PAGES = [
  ['index.html', 'Expiring today'],
  ['delivery.html', 'Log delivery'],
  ['discard.html', 'Discard'],
  ['report.html', 'Report'],
  ['settings.html', 'Warning periods'],
];

function renderHeader() {
  const here = location.pathname.split('/').pop() || 'index.html';
  const links = PAGES.map(([href, label]) =>
    `<a href="${href}" ${href === here ? 'class="active" aria-current="page"' : ''}>${label}</a>`).join('');
  document.getElementById('site-header').innerHTML =
    `<div class="bar"><h1>Product Expiration Tracker</h1><nav aria-label="Main">${links}</nav></div>`;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(n) {
  return Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${m}/${d}/${y}`;
}

function badge(days) {
  days = Number(days);
  if (days < 0) return `<span class="badge red">Expired ${-days}d ago</span>`;
  if (days === 0) return '<span class="badge red">Expires today</span>';
  if (days <= 1) return '<span class="badge red">1 day left</span>';
  if (days <= 3) return `<span class="badge amber">${days} days left</span>`;
  return `<span class="badge green">${days} days left</span>`;
}

function showMsg(id, text, type) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = `msg show ${type}`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

document.addEventListener('DOMContentLoaded', renderHeader);
