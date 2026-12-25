import { NextRequest, NextResponse } from 'next/server';

// Receives a bike reservation from /checkout.html and saves it to the "JBird Bike Reservations"
// Google Sheet through its Apps Script, which also emails the shop.
// The script's web app link is private: set it in Netlify as RESERVATIONS_URL, never in this repo.
export const dynamic = 'force-dynamic';

// Both calls together must finish inside Netlify's function time limit.
const CATALOG_TIMEOUT_MS = 2500;
const SAVE_TIMEOUT_MS = 7000;

type Bike = Record<string, unknown>;
const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

// The bike's name and price come from the catalog, not from the visitor's browser.
async function findBike(origin: string, slug: string): Promise<Bike | null | undefined> {
  try {
    const res = await fetch(`${origin}/api/catalog`, { cache: 'no-store', signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS) });
    if (!res.ok) return undefined;
    const bikes = (await res.json()) as Bike[];
    return bikes.find((b) => text(b['Slug'], 200).toLowerCase() === slug.toLowerCase()) ?? null;
  } catch {
    return undefined; // Catalog unreachable: still take the reservation, without a price.
  }
}

export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const sentFrom = req.headers.get('origin');
  if (sentFrom && new URL(sentFrom).host !== req.headers.get('host')) return fail('forbidden', 403);

  const raw = await req.text();
  if (raw.length > 4000) return fail('invalid', 400);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid', 400);
  }
  if (!body || typeof body !== 'object') return fail('invalid', 400);

  // Hidden field that people never see; only spam bots fill it in.
  if (text(body.website, 200)) return NextResponse.json({ ok: true });

  const name = text(body.name, 80);
  const phone = String(body.phone ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const slug = text(body.slug, 200);
  if (name.length < 2 || phone.length !== 10 || !slug) return fail('invalid', 400);

  const saveUrl = process.env.RESERVATIONS_URL ?? '';
  if (!saveUrl.startsWith('https://script.google.com/')) {
    console.error('RESERVATIONS_URL is missing or is not an Apps Script link');
    return fail('unavailable', 503);
  }

  const bike = await findBike(origin, slug);
  if (bike === null) return fail('unknown-bike', 404);
  const brand = text(bike?.['Brand'], 60);
  const title = text(bike?.['Title'], 120) || slug;
  const price = Number(String(bike?.['Cash Price'] || bike?.['JBird Retail Price'] || '').replace(/[$,]/g, ''));

  try {
    const res = await fetch(saveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        phone,
        bike: brand && !title.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${title}` : title,
        color: text(body.color, 60),
        price: price > 0 ? price : '',
        page: `https://jbirdbikes.com/product.html?slug=${encodeURIComponent(slug)}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
    });
    // Google can return an error page with status 200, so only a clear "ok" counts as saved.
    const saved = await res.json();
    if (saved?.ok !== true) throw new Error(String(saved?.error ?? 'not saved'));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Reservation was not saved:', err instanceof Error ? err.message : err);
    return fail('not-saved', 502);
  }
}
