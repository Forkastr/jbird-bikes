import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchCatalog, type Bike } from '@/lib/catalog';

// Serves /sales.html: the page in src/templates/sales.html with the available items already written
// into it, so search engines and AI assistants see them without JavaScript. In the browser the page's
// own script then replaces this simple list with the full rows, search and filters.
// Rebuilt from the Google Sheet feed at most every 5 minutes; a failed refresh keeps the last good page.
export const dynamic = 'force-static';
export const revalidate = 300;

const PLACEHOLDER = '<p class="message">Loading…</p>';

const text = (v: unknown) => String(v ?? '').trim();
const esc = (v: unknown) =>
  text(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// Same card markup as makeCard() in the page, so the page looks the same before its script runs.
function card(b: Bike) {
  const meta = [text(b['Subcategory']) || text(b['Category']), text(b['Brand'])].filter(Boolean).join(' - ');
  const img = text(b['Image-URL']);
  return `<a class="card" href="/product.html?slug=${encodeURIComponent(text(b['Slug']))}">
      <div class="card-img">${img ? `<img src="${esc(img)}" alt="${esc(b['Title'])}" loading="lazy">` : '<div class="no-img">Image coming soon</div>'}</div>
      <div class="card-body">
        <span class="card-meta">${esc(meta)}</span>
        <span class="card-name">${esc(b['Title'])}</span>
        <span class="card-view">View →</span>
      </div>
    </a>`;
}

export async function GET() {
  const template = await readFile(path.join(process.cwd(), 'src/templates/sales.html'), 'utf8');
  if (!template.includes(PLACEHOLDER)) throw new Error('sales.html: catalog placeholder not found');

  const available = (await fetchCatalog()).filter((b) => text(b['JBird Status']).toLowerCase() === 'available');
  // Rides first, accessories last (the sort is stable, so sheet order is kept inside each group).
  const isAccessory = (b: Bike) => Number(text(b['Category']).toLowerCase() === 'accessories');
  available.sort((a, b) => isAccessory(a) - isAccessory(b));

  // The function form keeps "$" in the catalog text literal.
  const html = template.replace(PLACEHOLDER, () => `<div class="grid">${available.map(card).join('')}</div>`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
