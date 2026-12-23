import { fetchCatalog, type Bike } from '@/lib/catalog';

// Server component: the bikes are in the HTML that search engines and AI assistants receive.
// Pages that use it set `revalidate = 300`, so Google Sheet edits show within about 5 minutes.
const HIDDEN_CATEGORIES = ['escooters', 'hoverboard', 'kids ride-ons', 'accessories'];

const text = (v: unknown) => String(v ?? '').trim();

// Brand comes from the sheet's Brand column; falls back to the Slug prefix (e.g. "Gotrax-ECargo").
const brandOf = (b: Bike) => (text(b['Brand']) || text(b['Slug']).split('-')[0]).toLowerCase();

const CSS = `
  .b-bike-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1.2rem; }
  .b-bike-card { background: white; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; transition: transform 0.2s, box-shadow 0.2s; display: flex; flex-direction: column; }
  .b-bike-card:hover { transform: translateY(-4px); box-shadow: 0 8px 30px rgba(45,106,79,0.13); }
  .b-bike-img { width: 100%; height: 180px; background: #f0f4f0; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .b-bike-img img { width: 100%; height: 100%; object-fit: cover; }
  .b-bike-grid-full .b-bike-img { background: white; }
  .b-bike-grid-full .b-bike-img img { object-fit: contain; }
  .b-bike-body { padding: 1rem; flex: 1; display: flex; flex-direction: column; }
  .b-bike-status { font-size: 0.65rem; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: #2d6a4f; margin-bottom: 0.4rem; }
  .b-bike-title { font-family: 'Bebas Neue', sans-serif; font-size: 1.2rem; font-weight: 400; letter-spacing: 1px; color: #0a0a0a; margin-bottom: 0.4rem; flex: 1; }
  .b-bike-range { font-size: 0.78rem; color: #6b7280; margin-bottom: 1rem; }
  .b-btn-findout { display: block; text-align: center; background: #2d6a4f; color: white; text-decoration: none; padding: 0.6rem 1rem; border-radius: 8px; font-size: 0.8rem; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; transition: background 0.2s; }
  .b-btn-findout:hover { background: #40916c; }
`;

// includeTrikes is for brands whose eTrikes belong on the page (Narrak).
// categories shows only those categories, for pages split into sections (Gyroor); label names them when none are in stock.
export default async function BrandBikes({
  brand,
  includeTrikes = false,
  categories,
  label = 'eBikes',
}: {
  brand: string;
  includeTrikes?: boolean;
  categories?: string[];
  label?: string;
}) {
  const only = categories?.map((c) => c.toLowerCase());
  const hidden = includeTrikes ? HIDDEN_CATEGORIES : [...HIDDEN_CATEGORIES, 'etrikes'];
  const bikes = (await fetchCatalog()).filter(
    (b) =>
      brandOf(b) === brand.toLowerCase() &&
      (only
        ? only.includes(text(b['Category']).toLowerCase())
        : !hidden.includes(text(b['Category']).toLowerCase())) &&
      text(b['JBird Status']).toLowerCase() === 'available',
  );

  if (bikes.length === 0) {
    return (
      <p style={{ color: '#6b7280', textAlign: 'center', padding: '3rem' }}>
        No {brand} {label} in stock right now. <a href="/sales.html">See all our bikes</a> or call (504) 521-6997.
      </p>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className={only ? 'b-bike-grid b-bike-grid-full' : 'b-bike-grid'}>
        {bikes.map((b) => (
          <div className="b-bike-card" key={text(b['Slug'])}>
            <div className="b-bike-img">
              {text(b['Image-URL']) ? (
                <img src={text(b['Image-URL'])} alt={text(b['Title'])} loading="lazy" />
              ) : (
                <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>Image Coming Soon</span>
              )}
            </div>
            <div className="b-bike-body">
              <div className="b-bike-status">Available</div>
              <h3 className="b-bike-title">{text(b['Title'])}</h3>
              <div className="b-bike-range">{text(b['Range']) ? `Range: ${text(b['Range'])}` : ''}</div>
              <a className="b-btn-findout" href={`/product.html?slug=${encodeURIComponent(text(b['Slug']))}`}>Find Out More</a>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
