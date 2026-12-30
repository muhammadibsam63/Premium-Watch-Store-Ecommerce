'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ArrowRight, SearchX } from 'lucide-react';
import { fmtPKR, productPrice } from '@/lib/utils';
import { api } from '@/components/StoreProvider';

const titleCase = (s) => String(s || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/* Instant search: debounced /api/search, thumbnails, prices, categories,
   full keyboard navigation (↑ ↓ Enter Esc), honest empty state. */
export default function SearchClient({ initialQuery = '' }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const boxRef = useRef(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); setSearched(false); setLoading(false); return; }
    setLoading(true);
    const seq = ++seqRef.current;
    const t = setTimeout(() => {
      api(`/api/search?q=${encodeURIComponent(term)}&limit=8`)
        .then((d) => {
          if (seq !== seqRef.current) return; // stale response
          setResults(d.products || []);
          setSearched(true);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => { if (seq === seqRef.current) { setResults([]); setSearched(true); } })
        .finally(() => { if (seq === seqRef.current) setLoading(false); });
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const go = (p) => { setOpen(false); router.push(`/product/${p.slug}`); };
  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && results[active]) { go(results[active]); return; }
    setOpen(false);
    router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search');
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault(); setOpen(true);
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === 'Escape') {
      setOpen(false); setActive(-1);
    }
  };

  const showPanel = open && q.trim().length >= 2;

  return (
    <div className="lx-scope" style={{ marginBottom: '2.2rem' }}>
      <div className="lx-instant" ref={boxRef}>
        <form className="lx-instant-box" onSubmit={submit} role="search">
          <Search size={20} aria-hidden="true" />
          <input value={q} autoFocus={!initialQuery}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => q.trim().length >= 2 && setOpen(true)}
            onKeyDown={onKey}
            placeholder="Search by name, movement, material or reference…"
            aria-label="Search timepieces"
            role="combobox" aria-expanded={showPanel} aria-controls="lx-instant-list"
            aria-activedescendant={active >= 0 ? `lx-instant-${active}` : undefined}
            autoComplete="off" />
          <button className="lx-btn gold sm" type="submit">
            {loading ? 'Searching…' : <>Search <ArrowRight size={14} /></>}
          </button>
        </form>

        {showPanel && (
          <div className="lx-instant-results" id="lx-instant-list" role="listbox" aria-label="Search suggestions">
            {results.length ? results.map((p, i) => (
              <button key={p.slug} id={`lx-instant-${i}`} role="option" aria-selected={i === active}
                className={`lx-instant-item ${i === active ? 'active' : ''}`}
                onMouseEnter={() => setActive(i)} onClick={() => go(p)}>
                {p.images?.[0]?.url
                  ? <img src={p.images[0].url} alt="" loading="lazy" />
                  : <span style={{ width: 52, height: 60, flex: 'none' }} aria-hidden="true" />}
                <span className="tx">
                  <strong>{p.name}</strong>
                  <span>
                    {[titleCase(p.collectionSlug), (p.categorySlugs || []).slice(0, 2).map(titleCase).join(', '),
                      p.movement, p.stock <= 0 ? 'Sold out' : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="pr">{fmtPKR(productPrice(p))}</span>
              </button>
            )) : searched && !loading ? (
              <div className="lx-instant-empty">
                <SearchX size={26} style={{ margin: '0 auto .6rem', color: 'var(--gold-muted)' }} />
                <p>No timepieces match <b>“{q.trim()}”</b>.</p>
                <p>Try a movement, a material, a collection — or browse the full boutique below.</p>
              </div>
            ) : (
              <div className="lx-instant-empty"><p>Searching the atelier…</p></div>
            )}
          </div>
        )}
      </div>
      <p className="lx-hint" style={{ marginTop: '.7rem' }}>
        Use ↑ ↓ to move, Enter to open a piece, Esc to close suggestions. Full refined results appear below.
      </p>
    </div>
  );
}
