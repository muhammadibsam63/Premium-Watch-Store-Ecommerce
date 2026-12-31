'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  SlidersHorizontal, X, Scale, Search, LayoutGrid, Rows3, Star, SearchX,
  ShoppingBag, ArrowDownWideNarrow, ChevronDown,
} from 'lucide-react';
import ProductCard, { readCompare, writeCompare, COMPARE_EVENT, COMPARE_MAX } from './ProductCard';
import { fmtPKR, productPrice } from '@/lib/utils';
import { useStore } from './StoreProvider';

const PAGE = 24; // load-more batch — all 81 pieces reachable in 4 taps

/* Dial/strap colour words → honest swatch dots (visual aid only) */
const SWATCHES = [
  [/emerald|green|forest/, '#052B21'], [/black|onyx|noir/, '#07120F'], [/ivory|cream|white|pearl/, '#F2E9D8'],
  [/champagne|gold/, '#C9A75D'], [/rose/, '#B76E5D'], [/navy|blue|midnight|azure/, '#1B2A4A'],
  [/burgundy|wine|red|oxblood/, '#5C1A24'], [/brown|tan|cognac|chocolate|chestnut|sand/, '#6B4226'],
  [/silver|grey|gray|steel|platinum/, '#B9BEC4'], [/purple|plum/, '#3E2A4A'], [/teal/, '#0E4A4A'],
];
const swatchFor = (label) => SWATCHES.find(([re]) => re.test(String(label || '').toLowerCase()))?.[1] || null;
const titleCase = (s) => String(s || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
/* Case finish is read from the record (product or variant) when present —
   the facet simply does not render until genuine values exist. */
const finishOf = (p) => p.caseFinish || p.variants?.find((v) => v.caseFinish)?.caseFinish || '';

/* Expandable filter group — module-level so inputs inside (search, price)
   never remount and lose focus while typing. A group holding an active
   selection stays open and badges its count. */
function Group({ title, children, selected = 0, open = false, onToggle }) {
  const isOpen = open || selected > 0;
  return (
    <div className={`lx-filter-group ${isOpen ? 'open' : ''}`}>
      <h3>
        <button type="button" className="lx-filter-toggle" aria-expanded={isOpen} onClick={onToggle}>
          <span>{title}{selected > 0 && <span className="lx-filter-selected">{selected}</span>}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </h3>
      <div className="lx-filter-collapse" aria-hidden={!isOpen}>
        <div className="lx-filter-body">{children}</div>
      </div>
    </div>
  );
}

export default function ShopClient({ products, categories, collections, ratings = {}, initial = {}, locked = {}, showStrip = false }) {
  const { addToCart } = useStore();
  const priceCeil = useMemo(() => {
    const max = Math.max(0, ...products.map((p) => productPrice(p) || 0));
    return Math.max(100000, Math.ceil(max / 10000) * 10000);
  }, [products]);
  const priceFloor = useMemo(() => {
    const prices = products.map((p) => productPrice(p) || 0).filter(Boolean);
    return prices.length ? Math.max(0, Math.floor(Math.min(...prices) / 10000) * 10000) : 0;
  }, [products]);
  const hasRatings = useMemo(() => Object.values(ratings).some((r) => r?.count > 0), [ratings]);
  /* Best-selling sort exists only when real sales data exists. */
  const hasSales = useMemo(() => products.some((p) => (p.soldCount || 0) > 0), [products]);
  const finishes = useMemo(() => [...new Set(products.map(finishOf).filter(Boolean))].sort(), [products]);

  const [q, setQ] = useState(initial.q || '');
  const [cats, setCats] = useState(initial.category ? [initial.category] : []);
  const [cols, setCols] = useState(initial.collection ? [initial.collection] : []);
  const [materials, setMaterials] = useState([]);
  const [movements, setMovements] = useState([]);
  const [dials, setDials] = useState([]);
  const [straps, setStraps] = useState([]);
  const [strapColours, setStrapColours] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [genders, setGenders] = useState([]);
  const [finishSel, setFinishSel] = useState([]);
  const [minPrice, setMinPrice] = useState(null); // null = catalogue floor
  const [maxPrice, setMaxPrice] = useState(null); // null = catalogue ceiling
  const [availability, setAvailability] = useState('all'); // all | in | out | low
  const [onlyNew, setOnlyNew] = useState(!!initial.new);
  const [onlyBest, setOnlyBest] = useState(!!initial.best);
  const [onlyFeatured, setOnlyFeatured] = useState(!!initial.featured);
  const [minRating, setMinRating] = useState(0);
  const [sort, setSort] = useState('featured');
  const [view, setView] = useState('grid');
  /* Layout choice persists across visits (grid/list). */
  useEffect(() => {
    try {
      const saved = localStorage.getItem('aureve_shop_view');
      if (saved === 'list' || saved === 'grid') setView(saved);
    } catch {}
  }, []);
  const chooseView = (v) => {
    setView(v);
    try { localStorage.setItem('aureve_shop_view', v); } catch {}
  };
  const [visible, setVisible] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [railHidden, setRailHidden] = useState(false);
  /* Expandable filter groups: primary refinements open, the rest one tap
     away; a group holding an active selection always shows its count. */
  const [openGroups, setOpenGroups] = useState({
    Search: true, 'Price Range': true, 'Category & Style': true, Collection: true, Availability: true,
  });
  const [compare, setCompare] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const gridRef = useRef(null);
  const compareRef = useRef(null);

  const lo = minPrice ?? priceFloor;
  const hi = maxPrice ?? priceCeil;
  const uniq = (key) => [...new Set(products.map((p) => p[key]).filter(Boolean))].sort();
  const countBy = (fn) => products.filter(fn).length;
  const resetVisible = () => setVisible(PAGE);
  const toggle = (list, set, v) => { set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]); resetVisible(); };

  /* Compare tray syncs with cards / product page via localStorage. */
  useEffect(() => {
    const sync = () => setCompare(readCompare());
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(COMPARE_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  const removeCompare = (slug) => writeCompare(readCompare().filter((x) => x.slug !== slug));
  const clearCompare = () => { writeCompare([]); setCompareOpen(false); };
  /* Resolve compare entries against the live catalogue when possible. */
  const compareRows = useMemo(() => compare.map((snap) => {
    const live = products.find((p) => p.slug === snap.slug);
    return live ? { ...snap, live, price: productPrice(live), stock: live.stock } : { ...snap, live: null };
  }), [compare, products]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = products.filter((p) => {
      if (needle && !`${p.name} ${p.description || ''} ${p.movement || ''} ${titleCase(p.collectionSlug)} ${p.sku || ''} ${p.caseMaterial || ''} ${p.dialColor || ''} ${p.strapMaterial || ''} ${(p.categorySlugs || []).join(' ')}`.toLowerCase().includes(needle)) return false;
      if (cats.length && !cats.some((c) => p.categorySlugs?.includes(c))) return false;
      if (cols.length && !cols.includes(p.collectionSlug)) return false;
      if (materials.length && !materials.includes(p.caseMaterial)) return false;
      if (movements.length && !movements.includes(p.movement)) return false;
      if (dials.length && !dials.includes(p.dialColor)) return false;
      if (straps.length && !straps.includes(p.strapMaterial)) return false;
      if (strapColours.length && !strapColours.includes(p.strapColor)) return false;
      if (sizes.length && !sizes.includes(p.caseSize)) return false;
      if (genders.length && !genders.includes(p.gender)) return false;
      if (finishSel.length && !finishSel.includes(finishOf(p))) return false;
      const price = productPrice(p);
      if (price < lo || price > hi) return false;
      if (availability === 'in' && p.stock <= 0) return false;
      if (availability === 'out' && p.stock > 0) return false;
      if (availability === 'low' && !(p.stock > 0 && p.stock <= (p.lowStockThreshold || 3))) return false;
      if (onlyNew && !p.newArrival) return false;
      if (onlyBest && !p.bestseller) return false;
      if (onlyFeatured && !p.featured) return false;
      if (minRating > 0 && !((ratings[p.slug]?.avg || 0) >= minRating)) return false;
      return true;
    });
    const by = {
      featured: (a, b) => (b.featured - a.featured) || ((b.soldCount || 0) - (a.soldCount || 0)) || (new Date(b.createdAt) - new Date(a.createdAt)),
      newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      'price-asc': (a, b) => productPrice(a) - productPrice(b),
      'price-desc': (a, b) => productPrice(b) - productPrice(a),
      'best-selling': (a, b) => (b.soldCount || 0) - (a.soldCount || 0),
      rating: (a, b) => (ratings[b.slug]?.avg || 0) - (ratings[a.slug]?.avg || 0) || (ratings[b.slug]?.count || 0) - (ratings[a.slug]?.count || 0),
    };
    return [...list].sort(by[sort] || by.featured);
  }, [products, q, cats, cols, materials, movements, dials, straps, strapColours, sizes, genders, finishSel,
    lo, hi, availability, onlyNew, onlyBest, onlyFeatured, minRating, sort, ratings]);

  const pageItems = filtered.slice(0, visible);
  const hasMore = visible < filtered.length;

  const chips = [
    ...(q ? [{ key: 'q', label: `“${q}”`, clear: () => setQ('') }] : []),
    ...(locked.category ? [] : cats.map((c) => ({ key: `cat-${c}`, label: categories.find((x) => x.slug === c)?.name || titleCase(c), clear: () => toggle(cats, setCats, c) }))),
    ...(locked.collection ? [] : cols.map((c) => ({ key: `col-${c}`, label: collections.find((x) => x.slug === c)?.name || titleCase(c), clear: () => toggle(cols, setCols, c) }))),
    ...materials.map((m) => ({ key: `mat-${m}`, label: m, clear: () => toggle(materials, setMaterials, m) })),
    ...movements.map((m) => ({ key: `mov-${m}`, label: m, clear: () => toggle(movements, setMovements, m) })),
    ...dials.map((m) => ({ key: `dial-${m}`, label: `${m} dial`, clear: () => toggle(dials, setDials, m) })),
    ...straps.map((m) => ({ key: `strap-${m}`, label: `${m} strap`, clear: () => toggle(straps, setStraps, m) })),
    ...strapColours.map((m) => ({ key: `scol-${m}`, label: `${m} strap colour`, clear: () => toggle(strapColours, setStrapColours, m) })),
    ...sizes.map((m) => ({ key: `size-${m}`, label: m, clear: () => toggle(sizes, setSizes, m) })),
    ...genders.map((m) => ({ key: `gen-${m}`, label: titleCase(m), clear: () => toggle(genders, setGenders, m) })),
    ...finishSel.map((m) => ({ key: `fin-${m}`, label: `${m} finish`, clear: () => toggle(finishSel, setFinishSel, m) })),
    ...(lo > priceFloor || hi < priceCeil
      ? [{ key: 'price', label: `${fmtPKR(lo)} – ${fmtPKR(hi)}`, clear: () => { setMinPrice(null); setMaxPrice(null); } }] : []),
    ...(availability !== 'all'
      ? [{ key: 'avail', label: { in: 'In stock', out: 'Sold out', low: 'Low stock' }[availability], clear: () => setAvailability('all') }] : []),
    ...(onlyNew ? [{ key: 'new', label: 'New arrivals', clear: () => setOnlyNew(false) }] : []),
    ...(onlyBest ? [{ key: 'best', label: 'Best sellers', clear: () => setOnlyBest(false) }] : []),
    ...(onlyFeatured ? [{ key: 'featured', label: 'Featured', clear: () => setOnlyFeatured(false) }] : []),
    ...(minRating ? [{ key: 'rating', label: `${minRating}★ & above`, clear: () => setMinRating(0) }] : []),
  ];
  const activeCount = chips.length;
  const clearAll = useCallback(() => {
    setCats(locked.category ? [locked.category] : []);
    setCols(locked.collection ? [locked.collection] : []);
    setMaterials([]); setMovements([]); setDials([]); setStraps([]); setStrapColours([]);
    setSizes([]); setGenders([]); setFinishSel([]);
    setAvailability('all'); setOnlyNew(false); setOnlyBest(false); setOnlyFeatured(false);
    setMinRating(0); setMinPrice(null); setMaxPrice(null); setQ(''); setVisible(PAGE);
  }, [locked.category, locked.collection]);

  /* ── Category strip (shop only) ────────────────────────────────────
     Every entry is a preset over the SAME facet state the sidebar
     uses — no navigation, no separate filter engine. Mapping is
     honest to fields present in the data:
       MEN'S     → gender facet ('men')
       STAINLESS → case-material facet, steel case values actually
                   present (stainless / polished / brushed steel)
       AUTOMATIC → movement facet, values containing 'Automatic'
       CLASSIC   → category facet ('classic')
       DRESS     → category facet ('dress-watches')
       LEATHER   → strap-material facet ('Leather')
       NEW / BEST SELLERS → newArrival / bestseller flags
     Counts are computed from the live catalogue with the identical
     predicate the filter applies; an entry with zero matches is
     hidden instead of rendered as a dead/fake chip. */
  const stripPresets = useMemo(() => {
    const steelCases = uniq('caseMaterial').filter((m) => /^(stainless|polished|brushed) steel$/i.test(m));
    const autoMovements = uniq('movement').filter((m) => /automatic/i.test(m));
    const leatherStrap = uniq('strapMaterial').filter((m) => /^leather$/i.test(m));
    const hasMen = products.some((p) => p.gender === 'men');
    return [
      { key: 'all', label: 'ALL PIECES', count: products.length },
      hasMen && { key: 'mens', label: "MEN'S", count: countBy((p) => p.gender === 'men') },
      steelCases.length && { key: 'stainless', label: 'STAINLESS', values: steelCases, count: countBy((p) => steelCases.includes(p.caseMaterial)) },
      autoMovements.length && { key: 'automatic', label: 'AUTOMATIC', values: autoMovements, count: countBy((p) => autoMovements.includes(p.movement)) },
      { key: 'classic', label: 'CLASSIC', count: countBy((p) => p.categorySlugs?.includes('classic')) },
      { key: 'dress', label: 'DRESS', count: countBy((p) => p.categorySlugs?.includes('dress-watches')) },
      leatherStrap.length && { key: 'leather', label: 'LEATHER', values: leatherStrap, count: countBy((p) => leatherStrap.includes(p.strapMaterial)) },
      { key: 'new', label: 'NEW', count: countBy((p) => p.newArrival) },
      { key: 'best', label: 'BEST SELLERS', count: countBy((p) => p.bestseller) },
    ].filter((s) => s && s.count > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);
  const sameSet = (a, b) => a.length === b.length && a.every((v) => b.includes(v));
  /* A strip entry reads active only when its facet holds exactly the
     preset and no other strip-controlled facet is engaged — sidebar
     refinements beyond the preset honestly clear the highlight. */
  const stripActive = (preset) => {
    const engaged = {
      mens: genders.length > 0, stainless: materials.length > 0,
      automatic: movements.length > 0, classic: cats.length > 0,
      dress: cats.length > 0, leather: straps.length > 0,
      new: onlyNew, best: onlyBest, featured: onlyFeatured,
    };
    if (preset.key === 'all') return !Object.values(engaged).some(Boolean);
    const exact = {
      mens: sameSet(genders, ['men']),
      stainless: sameSet(materials, preset.values || []),
      automatic: sameSet(movements, preset.values || []),
      classic: sameSet(cats, ['classic']),
      dress: sameSet(cats, ['dress-watches']),
      leather: sameSet(straps, preset.values || []),
      new: onlyNew, best: onlyBest,
    }[preset.key];
    const others = Object.entries(engaged)
      .filter(([k]) => k !== preset.key && !(preset.key === 'classic' && k === 'dress') && !(preset.key === 'dress' && k === 'classic'))
      .some(([, v]) => v);
    return !!exact && !others;
  };
  const applyStrip = (preset) => {
    if (preset.key === 'all') { clearAll(); return; }
    /* Preset replaces the strip-controlled facets only; search, price,
       collection, dial, size, availability etc. stay as the shopper
       left them. */
    setGenders(preset.key === 'mens' ? ['men'] : []);
    setMaterials(preset.key === 'stainless' ? preset.values : []);
    setMovements(preset.key === 'automatic' ? preset.values : []);
    setCats(preset.key === 'classic' ? ['classic'] : preset.key === 'dress' ? ['dress-watches'] : (locked.category ? [locked.category] : []));
    setStraps(preset.key === 'leather' ? preset.values : []);
    setOnlyNew(preset.key === 'new');
    setOnlyBest(preset.key === 'best');
    setOnlyFeatured(false);
    resetVisible();
  };

  /* Mobile filter drawer: Escape + scroll lock */
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e) => e.key === 'Escape' && setFiltersOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [filtersOpen]);

  /* GSAP stagger reveal for the visible batch */
  const pageKey = pageItems.map((p) => p.slug).join('|') + view;
  useEffect(() => {
    const el = gridRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-product-cell', { opacity: 0, y: 34 },
        { opacity: 1, y: 0, duration: 0.8, stagger: { each: 0.055, amount: Math.min(0.7, pageItems.length * 0.055) }, ease: 'power3.out', clearProps: 'transform' });
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  const groupProps = (title) => ({
    open: !!openGroups[title],
    onToggle: () => setOpenGroups((g) => ({ ...g, [title]: !openGroups[title] })),
  });
  const Opt = ({ label, checked, onChange, count, swatch }) => (
    <label className={`lx-filter-opt ${checked ? 'is-checked' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      {swatch && <span className="swatch-dot" style={{ background: swatch }} aria-hidden="true" />}
      <span>{label}</span>
      {typeof count === 'number' && <span className="count">{count}</span>}
    </label>
  );
  const facet = (title, key, list, set, suffix = '') => {
    /* Zero-match values never render (a selected value always stays
       visible so it can be released). */
    const values = uniq(key).filter((m) => list.includes(m) || countBy((p) => p[key] === m) > 0);
    if (!values.length) return null;
    return (
      <Group title={title} selected={list.length} {...groupProps(title)}>
        {values.map((m) => (
          <Opt key={m} label={m} swatch={/dialColor|strapColor/.test(key) ? swatchFor(m) : null}
            checked={list.includes(m)} count={countBy((p) => p[key] === m)}
            onChange={() => toggle(list, set, m)} />
        ))}
        {suffix}
      </Group>
    );
  };

  const pricePresets = [
    { key: 'under250', label: 'Under 250k', lo: priceFloor, hi: 250000 },
    { key: '250-450', label: '250k – 450k', lo: 250000, hi: 450000 },
    { key: '450plus', label: '450k+', lo: 450000, hi: priceCeil },
  ].map((pr) => ({ ...pr, hi: Math.min(pr.hi, priceCeil), count: countBy((p) => { const v = productPrice(p); return v >= pr.lo && v <= Math.min(pr.hi, priceCeil); }) }))
    .filter((pr) => pr.count > 0 && pr.hi > pr.lo);
  const applyPreset = (pr) => {
    const active = lo === pr.lo && hi === pr.hi;
    setMinPrice(active || pr.lo <= priceFloor ? null : pr.lo);
    setMaxPrice(active || pr.hi >= priceCeil ? null : pr.hi);
    resetVisible();
  };
  const pct = (v) => (priceCeil > priceFloor ? ((v - priceFloor) / (priceCeil - priceFloor)) * 100 : 0);

  return (
    <div className="lx-scope">
      {showStrip && stripPresets.length > 1 && (
        <nav className="lx-strip" aria-label="Shop by category">
          {stripPresets.map((preset) => {
            const active = stripActive(preset);
            return (
              <button key={preset.key} type="button" className={active ? 'active' : ''}
                aria-pressed={active} onClick={() => applyStrip(preset)}>
                {preset.label}<span className="lx-strip-count">{preset.count}</span>
              </button>
            );
          })}
        </nav>
      )}
      <div className={`lx-filter-scrim ${filtersOpen ? 'open' : ''}`} onClick={() => setFiltersOpen(false)} aria-hidden="true" />
      <div className={`lx-shop-layout ${railHidden ? 'rail-hidden' : ''}`}>
        <aside className={`lx-filters ${filtersOpen ? 'open' : ''}`} aria-label="Refine timepieces">
          <div className="lx-filters-head">
            <div>
              <span className="lx-filters-eyebrow">The Archive</span>
              <h2>Refine the Collection</h2>
              <p className="lx-filters-sub" aria-live="polite">
                {activeCount > 0 ? `${activeCount} refinement${activeCount === 1 ? '' : 's'} active · ` : ''}{filtered.length} timepiece{filtered.length === 1 ? '' : 's'}
              </p>
            </div>
            <span style={{ display: 'inline-flex', gap: '.4rem', alignItems: 'center' }}>
              {activeCount > 0 && <button className="lx-filters-clear" onClick={clearAll}>Clear all</button>}
              <button className="icon-btn lx-filters-btn" onClick={() => setFiltersOpen(false)} aria-label="Close filters"><X /></button>
            </span>
          </div>
          {chips.length > 0 && (
            <div className="lx-active-chips lx-panel-chips" aria-label="Selected filters">
              {chips.map((c) => (
                <span key={c.key} className="lx-chip">{c.label}
                  <button onClick={() => { c.clear(); resetVisible(); }} aria-label={`Remove filter ${c.label}`}><X size={13} /></button>
                </span>
              ))}
            </div>
          )}
          <div className="lx-filters-scroll">
          <Group title="Search" {...groupProps("Search")}>
            <div className="lx-searchbox">
              <Search size={17} aria-hidden="true" />
              <input className="lx-input" value={q} onChange={(e) => { setQ(e.target.value); resetVisible(); }}
                placeholder="Name, movement, reference" aria-label="Search within shop" />
              {q && (
                <button type="button" className="lx-search-clear" aria-label="Clear search"
                  onClick={() => { setQ(''); resetVisible(); }}><X size={15} /></button>
              )}
            </div>
          </Group>

          <Group title="Price Range" {...groupProps("Price Range")} selected={(lo > priceFloor || hi < priceCeil) ? 1 : 0}>
            <div className="lx-dual-range" style={{ '--lo': `${pct(lo)}%`, '--hi': `${pct(hi)}%` }}>
              <div className="lx-dual-track" aria-hidden="true"><span className="lx-dual-fill" /></div>
              <input type="range" className="lx-dual-input" min={priceFloor} max={priceCeil} step="10000" value={lo}
                onChange={(e) => { const v = +e.target.value; setMinPrice(v <= priceFloor ? null : Math.min(v, hi)); resetVisible(); }}
                aria-label="Minimum price" aria-valuetext={`From ${fmtPKR(lo)}`} />
              <input type="range" className="lx-dual-input lx-dual-input-hi" min={priceFloor} max={priceCeil} step="10000" value={hi}
                onChange={(e) => { const v = +e.target.value; setMaxPrice(v >= priceCeil ? null : Math.max(v, lo)); resetVisible(); }}
                aria-label="Maximum price" aria-valuetext={`Up to ${fmtPKR(hi)}`} />
            </div>
            <div className="lx-price-inputs">
              <label className="lx-price-field"><span>PKR</span>
                <input className="lx-input" type="text" inputMode="numeric" value={lo.toLocaleString('en-US')}
                  aria-label="Minimum price in PKR"
                  onChange={(e) => { const v = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10); setMinPrice(!v || v <= priceFloor ? null : Math.min(v, hi)); resetVisible(); }} />
              </label>
              <span className="lx-price-dash" aria-hidden="true">—</span>
              <label className="lx-price-field"><span>PKR</span>
                <input className="lx-input" type="text" inputMode="numeric" value={hi.toLocaleString('en-US')}
                  aria-label="Maximum price in PKR"
                  onChange={(e) => { const v = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10); setMaxPrice(!v || v >= priceCeil ? null : Math.max(v, lo)); resetVisible(); }} />
              </label>
            </div>
            <p className="lx-range-summary" aria-live="polite">{fmtPKR(lo)} <span>—</span> <b>{fmtPKR(hi)}</b></p>
            {pricePresets.length > 0 && (
              <div className="lx-price-presets" role="group" aria-label="Price presets">
                {pricePresets.map((pr) => {
                  const active = lo === pr.lo && hi === pr.hi;
                  return (
                    <button key={pr.key} type="button" className={active ? 'active' : ''} aria-pressed={active}
                      onClick={() => applyPreset(pr)}>{pr.label}<span>{pr.count}</span></button>
                  );
                })}
              </div>
            )}
          </Group>

          {!locked.category && categories.length > 0 && (
            <Group title="Category & Style" {...groupProps("Category & Style")} selected={cats.length}>
              {categories.filter((c) => cats.includes(c.slug) || countBy((p) => p.categorySlugs?.includes(c.slug)) > 0).map((c) => (
                <Opt key={c.slug} label={c.name} checked={cats.includes(c.slug)}
                  count={countBy((p) => p.categorySlugs?.includes(c.slug))}
                  onChange={() => toggle(cats, setCats, c.slug)} />
              ))}
            </Group>
          )}
          {!locked.collection && collections.length > 0 && (
            <Group title="Collection" {...groupProps("Collection")} selected={cols.length}>
              {collections.filter((c) => cols.includes(c.slug) || countBy((p) => p.collectionSlug === c.slug) > 0).map((c) => (
                <Opt key={c.slug} label={c.name} checked={cols.includes(c.slug)}
                  count={countBy((p) => p.collectionSlug === c.slug)}
                  onChange={() => toggle(cols, setCols, c.slug)} />
              ))}
            </Group>
          )}
          {facet('Movement', 'movement', movements, setMovements)}
          {facet('Case Material', 'caseMaterial', materials, setMaterials)}
          {finishes.length > 0 && (
            <Group title="Case Finish" {...groupProps("Case Finish")} selected={finishSel.length}>
              {finishes.map((m) => (
                <Opt key={m} label={m} checked={finishSel.includes(m)}
                  count={countBy((p) => finishOf(p) === m)}
                  onChange={() => toggle(finishSel, setFinishSel, m)} />
              ))}
            </Group>
          )}
          {facet('Case Size', 'caseSize', sizes, setSizes)}
          {facet('Dial Colour', 'dialColor', dials, setDials)}
          {facet('Strap Material', 'strapMaterial', straps, setStraps)}
          {facet('Strap Colour', 'strapColor', strapColours, setStrapColours)}
          {uniq('gender').length > 1 && (
            <Group title="Gender" {...groupProps("Gender")} selected={genders.length}>
              {uniq('gender').map((m) => (
                <Opt key={m} label={titleCase(m)} checked={genders.includes(m)}
                  count={countBy((p) => p.gender === m)}
                  onChange={() => toggle(genders, setGenders, m)} />
              ))}
            </Group>
          )}
          {hasRatings && (
            <Group title="Owner Rating" {...groupProps("Owner Rating")} selected={minRating ? 1 : 0}>
              {[4, 3].map((n) => (
                <label key={n} className={`lx-filter-opt ${minRating === n ? 'is-checked' : ''}`}>
                  <input type="checkbox" checked={minRating === n}
                    onChange={() => { setMinRating(minRating === n ? 0 : n); resetVisible(); }} />
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}>
                    <Star size={14} fill="currentColor" style={{ color: 'var(--gold-muted)' }} /> {n}.0 &amp; above
                  </span>
                  <span className="count">{countBy((p) => (ratings[p.slug]?.avg || 0) >= n)}</span>
                </label>
              ))}
              <p className="lx-hint">From approved owner reviews only.</p>
            </Group>
          )}
          <Group title="Availability" {...groupProps("Availability")} selected={(availability !== 'all' ? 1 : 0) + (onlyNew ? 1 : 0) + (onlyBest ? 1 : 0) + (onlyFeatured ? 1 : 0)}>
            {[['all', 'All pieces'], ['in', 'In stock'], ['low', 'Low stock'], ['out', 'Sold out']].map(([v, label]) => (
              <label key={v} className={`lx-filter-opt is-radio ${availability === v ? 'is-checked' : ''}`}>
                <input type="radio" name="lx-availability" checked={availability === v}
                  onChange={() => { setAvailability(v); resetVisible(); }} />
                <span>{label}</span>
                <span className="count">
                  {v === 'all' ? products.length
                    : v === 'in' ? countBy((p) => p.stock > 0)
                    : v === 'out' ? countBy((p) => p.stock <= 0)
                    : countBy((p) => p.stock > 0 && p.stock <= (p.lowStockThreshold || 3))}
                </span>
              </label>
            ))}
            <Opt label="New arrivals" checked={onlyNew} count={countBy((p) => p.newArrival)}
              onChange={() => { setOnlyNew(!onlyNew); resetVisible(); }} />
            <Opt label="Best sellers" checked={onlyBest} count={countBy((p) => p.bestseller)}
              onChange={() => { setOnlyBest(!onlyBest); resetVisible(); }} />
            <Opt label="Featured" checked={onlyFeatured} count={countBy((p) => p.featured)}
              onChange={() => { setOnlyFeatured(!onlyFeatured); resetVisible(); }} />
          </Group>
          </div>
          {/* Mobile drawer footer — filters apply live, so Apply closes
              with the live result count; Reset clears every refinement.
              Hidden on desktop where the rail is always visible. */}
          <div className="lx-filters-foot">
            <button className="lx-btn ghost" onClick={clearAll} disabled={activeCount === 0}>Reset</button>
            <button className="lx-btn gold" onClick={() => setFiltersOpen(false)}>
              Apply · Show {filtered.length} timepiece{filtered.length === 1 ? '' : 's'}
            </button>
          </div>
        </aside>

        <div style={{ minWidth: 0 }}>
          <div className="lx-toolbar">
            <span>
              <span className="lx-count" aria-live="polite"><b>{filtered.length}</b> timepiece{filtered.length === 1 ? '' : 's'}{activeCount ? ' · refined' : ''}</span>
              {filtered.length > 0 && <span className="lx-showing" style={{ display: 'block' }}>Showing {pageItems.length} of {filtered.length}</span>}
            </span>
            <div className="lx-toolbar-tools">
              <button className="lx-btn ghost sm lx-filter-toggle-btn"
                onClick={() => (window.matchMedia('(max-width: 960px)').matches ? setFiltersOpen(true) : setRailHidden((v) => !v))}
                aria-expanded={railHidden ? false : true} aria-label="Toggle filters">
                <SlidersHorizontal size={15} /> FILTER{activeCount ? ` (${activeCount})` : ''}
              </button>
              <div className="lx-viewtoggle" role="group" aria-label="Layout">
                <button className={view === 'grid' ? 'active' : ''} onClick={() => chooseView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'}><LayoutGrid size={16} /><span>GRID</span></button>
                <button className={view === 'list' ? 'active' : ''} onClick={() => chooseView('list')} aria-label="List view" aria-pressed={view === 'list'}><Rows3 size={16} /><span>LIST</span></button>
              </div>
              <label className="lx-label lx-sort-label" htmlFor="lx-sort" style={{ margin: 0 }}>SORT</label>
              <select id="lx-sort" className="lx-select lx-sort" value={sort}
                onChange={(e) => { setSort(e.target.value); resetVisible(); }}>
                <option value="featured">Featured</option>
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                {hasSales && <option value="best-selling">Best Selling</option>}
                {hasRatings && <option value="rating">Owner Rating</option>}
              </select>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="lx-active-chips" aria-label="Active filters">
              {chips.map((c) => (
                <span key={c.key} className="lx-chip">{c.label}
                  <button onClick={() => { c.clear(); resetVisible(); }} aria-label={`Remove filter ${c.label}`}><X size={13} /></button>
                </span>
              ))}
              <button className="lx-clear" onClick={clearAll}>CLEAR ALL</button>
            </div>
          )}

          {pageItems.length ? (
            <div ref={gridRef} className={`lx-product-grid ${view === 'list' ? 'list' : ''}`}>
              {pageItems.map((p) => (
                <div key={p.slug} className="lx-product-cell">
                  <ProductCard product={p} rating={ratings[p.slug]} />
                </div>
              ))}
            </div>
          ) : (
            <div className="lx-empty">
              <div className="lx-empty-mark"><SearchX size={30} /></div>
              <p className="lx-empty-eyebrow">No Results</p>
              <h3>No timepieces match</h3>
              <p>The atelier holds nothing under this exact refinement. Widen the price or release a filter or two.</p>
              <div className="lx-empty-actions">
                <button className="lx-btn gold" onClick={clearAll}>Clear Filters</button>
                <Link className="lx-btn ghost" href="/collections">Browse Collections</Link>
              </div>
            </div>
          )}

          {hasMore && (
            <div className="lx-loadmore">
              <button className="lx-btn ghost" onClick={() => setVisible((v) => v + PAGE)}>
                <ArrowDownWideNarrow size={16} /> Load More Timepieces
              </button>
              <span className="lx-hint">{filtered.length - pageItems.length} more in the boutique</span>
            </div>
          )}

          {compareOpen && compareRows.length >= 2 && (
            <section ref={compareRef} className="lx-panel lx-compare" aria-label="Product comparison" id="compare">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <span className="lx-eyebrow">Side by side</span>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, marginTop: '.4rem' }}>Compare Timepieces</h3>
                </div>
                <button className="lx-btn ghost sm" onClick={clearCompare}><X size={14} /> Clear comparison</button>
              </div>
              <div className="table-wrap" style={{ marginTop: '1.2rem', overflowX: 'auto' }}>
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Specification</th>
                      {compareRows.map((p) => (
                        <th key={p.slug}>
                          {p.image && <img src={p.image} alt="" style={{ width: 64, height: 74, objectFit: 'contain', display: 'block', marginBottom: '.5rem', borderRadius: 10, background: 'var(--forest)', padding: 4, boxSizing: 'border-box' }} />}
                          <Link href={`/product/${p.slug}`}>{p.name}</Link>
                          <div>
                            <button className="lx-btn gold sm" disabled={p.stock != null && p.stock <= 0}
                              onClick={() => addToCart({ slug: p.slug })}>
                              <ShoppingBag size={13} /> {p.stock != null && p.stock <= 0 ? 'Sold Out' : 'Add to Bag'}
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[['Price', (p) => fmtPKR(p.price)],
                      ['Collection', (p) => titleCase(p.collectionSlug) || '—'],
                      ['Owner rating', (p) => ratings[p.slug]?.count ? `${ratings[p.slug].avg} ★ (${ratings[p.slug].count})` : 'No reviews yet'],
                      ['Movement', (p) => p.movement || '—'],
                      ['Case', (p) => [p.caseMaterial, p.caseSize].filter(Boolean).join(' · ') || '—'],
                      ['Dial', (p) => p.dialColor || '—'],
                      ['Strap', (p) => [p.strapColor, p.strapMaterial].filter(Boolean).join(' ') || '—'],
                      ['Water Resistance', (p) => p.waterResistance || '—'],
                      ['Availability', (p) => p.stock == null ? 'See product page' : p.stock > 0 ? `${p.stock} available` : 'Out of stock'],
                    ].map(([label, fn]) => (
                      <tr key={label}><td><strong>{label}</strong></td>{compareRows.map((p) => <td key={p.slug}>{fn(p)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Persistent compare tray */}
      {compare.length > 0 && (
        <div className="lx-compare-tray" role="region" aria-label="Comparison tray">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.5rem', fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', fontSize: '.72rem' }}>
            <Scale size={16} /> Compare {compare.length}/{COMPARE_MAX}
          </span>
          <div className="items">
            {compareRows.map((p) => (
              <span key={p.slug} className="item">
                {p.image && <img src={p.image} alt="" />}
                <span>{p.name}</span>
                <button onClick={() => removeCompare(p.slug)} aria-label={`Remove ${p.name} from comparison`}><X size={13} /></button>
              </span>
            ))}
          </div>
          {compare.length < 2
            ? <span className="hint">Choose one more piece to compare.</span>
            : (
              <button className="lx-btn gold sm" aria-expanded={compareOpen}
                onClick={() => {
                  setCompareOpen((o) => !o);
                  if (!compareOpen) setTimeout(() => compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }}>
                {compareOpen ? 'Hide Comparison' : 'Compare Now'}
              </button>
            )}
          <button className="lx-btn light sm" onClick={clearCompare}>Clear</button>
        </div>
      )}
    </div>
  );
}
