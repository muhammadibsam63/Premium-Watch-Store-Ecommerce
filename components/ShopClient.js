'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { SlidersHorizontal, X, Scale, Search, LayoutGrid, Rows3, ChevronLeft, ChevronRight, Star, SearchX } from 'lucide-react';
import ProductCard from './ProductCard';
import { fmtPKR, productPrice } from '@/lib/utils';

const PAGE = 9;

/* Dial/strap colour words → honest swatch dots (visual aid only) */
const SWATCHES = [
  [/emerald|green|forest/, '#063D32'], [/black|onyx|noir/, '#17181a'], [/ivory|cream|white|pearl/, '#EEE8DC'],
  [/champagne|gold/, '#D6B36A'], [/rose/, '#B76E5D'], [/navy|blue|midnight/, '#1B2A4A'],
  [/burgundy|wine|red|oxblood/, '#5C1A24'], [/brown|tan|cognac|chocolate/, '#6B4226'],
  [/silver|grey|gray|steel|platinum/, '#B9BEC4'], [/purple|plum/, '#3E2A4A'], [/teal/, '#0E4A4A'],
];
const swatchFor = (label) => SWATCHES.find(([re]) => re.test(String(label || '').toLowerCase()))?.[1] || null;

export default function ShopClient({ products, categories, collections, ratings = {}, initial = {} }) {
  const priceCeil = useMemo(() => {
    const max = Math.max(0, ...products.map((p) => productPrice(p) || 0));
    return Math.max(100000, Math.ceil(max / 10000) * 10000);
  }, [products]);
  const priceFloor = useMemo(() => {
    const min = Math.min(...products.map((p) => productPrice(p) || 0).filter(Boolean), priceCeil);
    return Math.max(0, Math.floor(min / 10000) * 10000);
  }, [products, priceCeil]);
  const hasRatings = useMemo(() => Object.values(ratings).some((r) => r?.count > 0), [ratings]);

  const [q, setQ] = useState(initial.q || '');
  const [cats, setCats] = useState(initial.category ? [initial.category] : []);
  const [cols, setCols] = useState(initial.collection ? [initial.collection] : []);
  const [materials, setMaterials] = useState([]);
  const [movements, setMovements] = useState([]);
  const [dials, setDials] = useState([]);
  const [straps, setStraps] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [maxPrice, setMaxPrice] = useState(null); // null = no cap (full range)
  const [inStock, setInStock] = useState(false);
  const [onlyNew, setOnlyNew] = useState(!!initial.new);
  const [onlyBest, setOnlyBest] = useState(!!initial.best);
  const [onlyFeatured, setOnlyFeatured] = useState(!!initial.featured);
  const [minRating, setMinRating] = useState(0);
  const [sort, setSort] = useState('featured');
  const [view, setView] = useState('grid');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compare, setCompare] = useState([]);
  const gridRef = useRef(null);

  const cap = maxPrice ?? priceCeil;
  const uniq = (key) => [...new Set(products.map((p) => p[key]).filter(Boolean))].sort();
  const countBy = (fn) => products.filter(fn).length;
  const toggle = (list, set, v) => { set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]); setPage(1); };

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (q && !`${p.name} ${p.description} ${p.movement} ${p.collectionSlug} ${p.sku || ''} ${p.caseMaterial || ''} ${p.dialColor || ''}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (cats.length && !cats.some((c) => p.categorySlugs?.includes(c))) return false;
      if (cols.length && !cols.includes(p.collectionSlug)) return false;
      if (materials.length && !materials.includes(p.caseMaterial)) return false;
      if (movements.length && !movements.includes(p.movement)) return false;
      if (dials.length && !dials.includes(p.dialColor)) return false;
      if (straps.length && !straps.includes(p.strapMaterial)) return false;
      if (sizes.length && !sizes.includes(p.caseSize)) return false;
      if (productPrice(p) > cap) return false;
      if (inStock && p.stock <= 0) return false;
      if (onlyNew && !p.newArrival) return false;
      if (onlyBest && !p.bestseller) return false;
      if (onlyFeatured && !p.featured) return false;
      if (minRating > 0 && !((ratings[p.slug]?.avg || 0) >= minRating)) return false;
      return true;
    });
    const by = {
      featured: (a, b) => (b.featured - a.featured) || (b.soldCount - a.soldCount),
      newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      'price-asc': (a, b) => productPrice(a) - productPrice(b),
      'price-desc': (a, b) => productPrice(b) - productPrice(a),
      popularity: (a, b) => b.soldCount - a.soldCount || b.views - a.views,
      rating: (a, b) => (ratings[b.slug]?.avg || 0) - (ratings[a.slug]?.avg || 0) || (ratings[b.slug]?.count || 0) - (ratings[a.slug]?.count || 0),
    };
    return list.sort(by[sort] || by.featured);
  }, [products, q, cats, cols, materials, movements, dials, straps, sizes, cap, inStock, onlyNew, onlyBest, onlyFeatured, minRating, sort, ratings]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, pages);
  const pageItems = filtered.slice((safePage - 1) * PAGE, safePage * PAGE);

  const chips = [
    ...(q ? [{ key: 'q', label: `“${q}”`, clear: () => setQ('') }] : []),
    ...cats.map((c) => ({ key: `cat-${c}`, label: categories.find((x) => x.slug === c)?.name || c, clear: () => toggle(cats, setCats, c) })),
    ...cols.map((c) => ({ key: `col-${c}`, label: collections.find((x) => x.slug === c)?.name || c, clear: () => toggle(cols, setCols, c) })),
    ...materials.map((m) => ({ key: `mat-${m}`, label: m, clear: () => toggle(materials, setMaterials, m) })),
    ...movements.map((m) => ({ key: `mov-${m}`, label: m, clear: () => toggle(movements, setMovements, m) })),
    ...dials.map((m) => ({ key: `dial-${m}`, label: `${m} dial`, clear: () => toggle(dials, setDials, m) })),
    ...straps.map((m) => ({ key: `strap-${m}`, label: `${m} strap`, clear: () => toggle(straps, setStraps, m) })),
    ...sizes.map((m) => ({ key: `size-${m}`, label: m, clear: () => toggle(sizes, setSizes, m) })),
    ...(cap < priceCeil ? [{ key: 'price', label: `Up to ${fmtPKR(cap)}`, clear: () => setMaxPrice(null) }] : []),
    ...(inStock ? [{ key: 'stock', label: 'In stock', clear: () => setInStock(false) }] : []),
    ...(onlyNew ? [{ key: 'new', label: 'New arrivals', clear: () => setOnlyNew(false) }] : []),
    ...(onlyBest ? [{ key: 'best', label: 'Best sellers', clear: () => setOnlyBest(false) }] : []),
    ...(onlyFeatured ? [{ key: 'featured', label: 'Featured', clear: () => setOnlyFeatured(false) }] : []),
    ...(minRating ? [{ key: 'rating', label: `${minRating}★ & above`, clear: () => setMinRating(0) }] : []),
  ];
  const activeCount = chips.length;
  const clearAll = () => {
    setCats([]); setCols([]); setMaterials([]); setMovements([]); setDials([]); setStraps([]); setSizes([]);
    setInStock(false); setOnlyNew(false); setOnlyBest(false); setOnlyFeatured(false); setMinRating(0); setMaxPrice(null); setQ(''); setPage(1);
  };
  const toggleCompare = (p) => setCompare((c) => c.some((x) => x.slug === p.slug) ? c.filter((x) => x.slug !== p.slug) : [...c.slice(-2), p]);

  /* Mobile filter drawer: Escape + scroll lock */
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e) => e.key === 'Escape' && setFiltersOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [filtersOpen]);

  /* GSAP entrance for the visible page of pieces */
  const pageKey = pageItems.map((p) => p.slug).join('|') + view;
  useEffect(() => {
    const el = gridRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-product-cell', { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.85, stagger: 0.07, ease: 'power3.out', clearProps: 'transform' });
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  const Group = ({ title, children }) => (
    <div className="lx-filter-group"><h3>{title}</h3>{children}</div>
  );
  const Opt = ({ label, checked, onChange, count, swatch }) => (
    <label className="lx-filter-opt">
      <input type="checkbox" checked={checked} onChange={onChange} />
      {swatch && <span className="swatch-dot" style={{ background: swatch }} aria-hidden="true" />}
      <span>{label}</span>
      {typeof count === 'number' && <span className="count">{count}</span>}
    </label>
  );

  return (
    <div className="lx-scope">
      <div className={`lx-filter-scrim ${filtersOpen ? 'open' : ''}`} onClick={() => setFiltersOpen(false)} aria-hidden="true" />
      <div className="lx-shop-layout">
        <aside className={`lx-filters ${filtersOpen ? 'open' : ''}`} aria-label="Refine timepieces">
          <div className="lx-filters-head">
            <h2>Refine</h2>
            <span style={{ display: 'inline-flex', gap: '.4rem', alignItems: 'center' }}>
              {activeCount > 0 && <button className="lx-btn ghost sm" onClick={clearAll}><X size={14} /> Clear ({activeCount})</button>}
              <button className="icon-btn lx-filters-btn" onClick={() => setFiltersOpen(false)} aria-label="Close filters"><X /></button>
            </span>
          </div>

          <Group title="Search">
            <div className="lx-searchbox">
              <Search size={17} aria-hidden="true" />
              <input className="lx-input" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }}
                placeholder="Name, movement, reference…" aria-label="Search within shop" />
            </div>
          </Group>

          <Group title="Price">
            <input type="range" className="lx-range" min={priceFloor} max={priceCeil} step="10000" value={cap}
              style={{ '--fill': `${priceCeil > priceFloor ? ((cap - priceFloor) / (priceCeil - priceFloor)) * 100 : 100}%` }}
              onChange={(e) => { setMaxPrice(+e.target.value >= priceCeil ? null : +e.target.value); setPage(1); }}
              aria-label="Maximum price" aria-valuetext={`Up to ${fmtPKR(cap)}`} />
            <div className="lx-range-meta"><span>{fmtPKR(priceFloor)}</span><span>Up to <b>{fmtPKR(cap)}</b></span></div>
          </Group>

          {categories.length > 0 && (
            <Group title="Category">
              {categories.map((c) => (
                <Opt key={c.slug} label={c.name} checked={cats.includes(c.slug)}
                  count={countBy((p) => p.categorySlugs?.includes(c.slug))}
                  onChange={() => toggle(cats, setCats, c.slug)} />
              ))}
            </Group>
          )}
          {collections.length > 0 && (
            <Group title="Collection">
              {collections.map((c) => (
                <Opt key={c.slug} label={c.name} checked={cols.includes(c.slug)}
                  count={countBy((p) => p.collectionSlug === c.slug)}
                  onChange={() => toggle(cols, setCols, c.slug)} />
              ))}
            </Group>
          )}
          <Group title="Movement">
            {uniq('movement').map((m) => <Opt key={m} label={m} checked={movements.includes(m)} count={countBy((p) => p.movement === m)} onChange={() => toggle(movements, setMovements, m)} />)}
          </Group>
          <Group title="Case Material">
            {uniq('caseMaterial').map((m) => <Opt key={m} label={m} checked={materials.includes(m)} count={countBy((p) => p.caseMaterial === m)} onChange={() => toggle(materials, setMaterials, m)} />)}
          </Group>
          <Group title="Case Size">
            {uniq('caseSize').map((m) => <Opt key={m} label={m} checked={sizes.includes(m)} count={countBy((p) => p.caseSize === m)} onChange={() => toggle(sizes, setSizes, m)} />)}
          </Group>
          <Group title="Dial Colour">
            {uniq('dialColor').map((m) => <Opt key={m} label={m} swatch={swatchFor(m)} checked={dials.includes(m)} count={countBy((p) => p.dialColor === m)} onChange={() => toggle(dials, setDials, m)} />)}
          </Group>
          <Group title="Strap">
            {uniq('strapMaterial').map((m) => <Opt key={m} label={m} checked={straps.includes(m)} count={countBy((p) => p.strapMaterial === m)} onChange={() => toggle(straps, setStraps, m)} />)}
          </Group>
          {hasRatings && (
            <Group title="Owner Rating">
              {[4, 3].map((n) => (
                <label key={n} className="lx-filter-opt">
                  <input type="checkbox" checked={minRating === n} onChange={() => { setMinRating(minRating === n ? 0 : n); setPage(1); }} />
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}>
                    <Star size={14} fill="currentColor" style={{ color: 'var(--gold-muted)' }} /> {n}.0 &amp; above
                  </span>
                  <span className="count">{countBy((p) => (ratings[p.slug]?.avg || 0) >= n)}</span>
                </label>
              ))}
              <p className="lx-hint">From approved, verified-owner reviews only.</p>
            </Group>
          )}
          <Group title="Availability">
            <Opt label="In stock only" checked={inStock} onChange={() => { setInStock(!inStock); setPage(1); }} />
            <Opt label="New arrivals" checked={onlyNew} onChange={() => { setOnlyNew(!onlyNew); setPage(1); }} />
            <Opt label="Best sellers" checked={onlyBest} onChange={() => { setOnlyBest(!onlyBest); setPage(1); }} />
            <Opt label="Featured" checked={onlyFeatured} onChange={() => { setOnlyFeatured(!onlyFeatured); setPage(1); }} />
          </Group>
          <div style={{ padding: '1.1rem 0 1.4rem' }}>
            <button className="lx-btn gold block lx-filters-btn" onClick={() => setFiltersOpen(false)}>
              Show {filtered.length} timepiece{filtered.length === 1 ? '' : 's'}
            </button>
          </div>
        </aside>

        <div style={{ minWidth: 0 }}>
          <div className="lx-toolbar">
            <span className="lx-count" aria-live="polite"><b>{filtered.length}</b> timepiece{filtered.length === 1 ? '' : 's'}{activeCount ? ' · refined' : ''}</span>
            <div className="lx-toolbar-tools">
              <button className="lx-btn ghost sm lx-filters-btn" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}>
                <SlidersHorizontal size={15} /> Filters{activeCount ? ` (${activeCount})` : ''}
              </button>
              <div className="lx-viewtoggle" role="group" aria-label="Layout">
                <button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'}><LayoutGrid size={17} /></button>
                <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'}><Rows3 size={17} /></button>
              </div>
              <label className="lx-label" htmlFor="lx-sort" style={{ margin: 0 }}>Sort</label>
              <select id="lx-sort" className="lx-select lx-sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
                <option value="featured">Featured</option>
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="popularity">Popularity</option>
                {hasRatings && <option value="rating">Owner Rating</option>}
              </select>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="lx-active-chips" aria-label="Active filters">
              {chips.map((c) => (
                <span key={c.key} className="lx-chip">{c.label}
                  <button onClick={() => { c.clear(); setPage(1); }} aria-label={`Remove filter ${c.label}`}><X size={13} /></button>
                </span>
              ))}
              <button className="lx-clear" onClick={clearAll}>Clear all</button>
            </div>
          )}

          {pageItems.length ? (
            <div ref={gridRef} className={`lx-product-grid ${view === 'list' ? 'list' : ''}`}>
              {pageItems.map((p, i) => (
                <div key={p.slug} className={`lx-product-cell ${view === 'grid' && safePage === 1 && activeCount === 0 && i === 0 ? 'lx-cell-lead' : ''}`}>
                  <ProductCard product={p} rating={ratings[p.slug]} />
                  <button className="lx-compare-btn" onClick={() => toggleCompare(p)} aria-pressed={compare.some((x) => x.slug === p.slug)}>
                    <Scale size={14} /> {compare.some((x) => x.slug === p.slug) ? 'In Compare' : 'Compare'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="lx-empty">
              <div className="lx-empty-mark"><SearchX size={30} /></div>
              <h3>No timepieces match</h3>
              <p>The atelier holds nothing under this exact refinement. Widen the price or release a filter or two.</p>
              <div className="lx-empty-actions">
                <button className="lx-btn gold" onClick={clearAll}>Clear All Filters</button>
                <Link className="lx-btn ghost" href="/collections">Browse Collections</Link>
              </div>
            </div>
          )}

          {pages > 1 && (
            <nav className="lx-pagination" aria-label="Pagination">
              <button disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} className={safePage === i + 1 ? 'active' : ''} aria-current={safePage === i + 1 ? 'page' : undefined}
                  onClick={() => setPage(i + 1)}>{i + 1}</button>
              ))}
              <button disabled={safePage >= pages} onClick={() => setPage(safePage + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
            </nav>
          )}

          {compare.length >= 2 && (
            <section className="lx-panel lx-compare" aria-label="Product comparison">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <span className="lx-eyebrow">Side by side</span>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, marginTop: '.4rem' }}>Compare Timepieces</h3>
                </div>
                <button className="icon-btn" onClick={() => setCompare([])} aria-label="Clear comparison"><X /></button>
              </div>
              <div className="table-wrap" style={{ marginTop: '1.2rem' }}>
                <table className="tbl">
                  <thead><tr><th>Specification</th>{compare.map((p) => <th key={p.slug}><Link href={`/product/${p.slug}`}>{p.name}</Link></th>)}</tr></thead>
                  <tbody>
                    {[['Price', (p) => fmtPKR(productPrice(p))],
                      ['Owner rating', (p) => ratings[p.slug]?.count ? `${ratings[p.slug].avg} ★ (${ratings[p.slug].count})` : 'No reviews yet'],
                      ['Movement', (p) => p.movement || '—'],
                      ['Case', (p) => [p.caseMaterial, p.caseSize].filter(Boolean).join(' · ') || '—'],
                      ['Dial', (p) => p.dialColor || '—'],
                      ['Strap', (p) => [p.strapColor, p.strapMaterial].filter(Boolean).join(' ') || '—'],
                      ['Water Resistance', (p) => p.waterResistance || '—'],
                      ['Availability', (p) => p.stock > 0 ? `${p.stock} available` : 'Out of stock'],
                    ].map(([label, fn]) => (
                      <tr key={label}><td><strong>{label}</strong></td>{compare.map((p) => <td key={p.slug}>{fn(p)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {compare.length === 1 && (
            <p className="lx-hint" style={{ marginTop: '1.4rem', textAlign: 'center' }}>
              <Scale size={14} style={{ verticalAlign: '-2px' }} /> Choose one more piece to compare with <b>{compare[0].name}</b>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
