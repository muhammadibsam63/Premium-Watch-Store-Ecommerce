'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowDown, X, Check, Eye, EyeOff } from 'lucide-react';
import { api, act, Field, PageHead } from './ui';
import { HOMEPAGE_SECTIONS } from '@/lib/utils';

/* Homepage Studio writes the exact StoreSettings.homepage shape app/page.js
   reads: flat section visibility booleans, sectionOrder, and the featured
   product/collection slug lists. The announcement bar writes
   { text, visible } — the shape components/Header.js reads. Hero slides are
   Banner records (placement "hero"), managed under Banners. */
export default function HomepageStudioClient({ homepage, announcement, products, collections, heroSlides }) {
  const hp = homepage || {};
  const [visible, setVisible] = useState(() => Object.fromEntries(
    HOMEPAGE_SECTIONS.map(([k]) => [k, hp[k] !== false])));
  const [order, setOrder] = useState(() => {
    const known = HOMEPAGE_SECTIONS.map(([k]) => k);
    const saved = (hp.sectionOrder || []).filter((k) => known.includes(k));
    return [...saved, ...known.filter((k) => !saved.includes(k))];
  });
  const [featuredProducts, setFeaturedProducts] = useState(() => hp.featuredProductSlugs || []);
  const [featuredCollections, setFeaturedCollections] = useState(() => hp.featuredCollectionSlugs || []);
  const [ann, setAnn] = useState(() => ({ text: announcement?.text || '', visible: announcement?.visible !== false }));
  const [busy, setBusy] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(null);

  const labelOf = useMemo(() => Object.fromEntries(HOMEPAGE_SECTIONS), []);
  const productBySlug = useMemo(() => Object.fromEntries(products.map((p) => [p.slug, p])), [products]);
  const collectionBySlug = useMemo(() => Object.fromEntries(collections.map((c) => [c.slug, c])), [collections]);

  const snapshot = JSON.stringify({ visible, order, featuredProducts, featuredCollections, ann });
  const dirty = savedSnapshot === null ? false : snapshot !== savedSnapshot;
  const [initialSnapshot] = useState(snapshot);
  const isDirty = savedSnapshot ? dirty : snapshot !== initialSnapshot;

  const move = (list, setList, i, dir) => {
    const next = [...list];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
  };

  async function save() {
    const value = {
      ...hp, ...visible,
      sectionOrder: order,
      featuredProductSlugs: featuredProducts,
      featuredCollectionSlugs: featuredCollections,
    };
    delete value.sections;
    const r = await act(setBusy, () => api('/api/admin/settings', {
      method: 'PATCH',
      body: { settings: { homepage: value, announcement: { text: ann.text.trim(), visible: ann.visible } } },
    }), 'Homepage saved — the live homepage now uses these sections, order and featured picks');
    if (r) setSavedSnapshot(snapshot);
  }

  function Picker({ title, hint, chosen, setChosen, options, bySlug }) {
    const available = options.filter((o) => !chosen.includes(o.slug));
    return (
      <section className="card">
        <h3 style={{ marginTop: 0 }}>{title}</h3>
        <p className="muted" style={{ fontSize: 14 }}>{hint}</p>
        {chosen.length === 0
          ? <p className="muted" style={{ fontSize: 14 }}>No picks — the homepage falls back to the flagged records.</p>
          : (
            <ol className="adm-pick-list">
              {chosen.map((slug, i) => (
                <li key={slug}>
                  <span className="adm-pick-num">{i + 1}</span>
                  {bySlug[slug]?.images?.[0]?.url && <img src={bySlug[slug].images[0].url} alt="" />}
                  {bySlug[slug]?.image && <img src={bySlug[slug].image} alt="" />}
                  <span className="adm-pick-name">{bySlug[slug]?.name || slug}
                    {!bySlug[slug] && <span className="badge badge-red" style={{ marginLeft: 8 }}>missing</span>}
                  </span>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0}
                    onClick={() => move(chosen, setChosen, i, -1)} aria-label={`Move ${slug} up`}><ArrowUp size={14} /></button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === chosen.length - 1}
                    onClick={() => move(chosen, setChosen, i, 1)} aria-label={`Move ${slug} down`}><ArrowDown size={14} /></button>
                  <button type="button" className="btn btn-ghost btn-sm"
                    onClick={() => setChosen(chosen.filter((s) => s !== slug))} aria-label={`Remove ${slug}`}><X size={14} /></button>
                </li>
              ))}
            </ol>
          )}
        {available.length > 0 && (
          <select className="select" value="" aria-label={`Add to ${title}`}
            onChange={(e) => { if (e.target.value) setChosen([...chosen, e.target.value]); }}>
            <option value="">+ Add…</option>
            {available.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
          </select>
        )}
      </section>
    );
  }

  return (
    <div>
      <PageHead eyebrow="Content" title="Homepage Studio"
        sub="Sections, order, featured picks and the announcement bar — saved values are what the live homepage renders.">
        {isDirty && <span className="adm-dirty"><i />Unsaved changes</span>}
        <a href="/" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">View homepage ↗</a>
        <button type="button" className="btn btn-gold" disabled={busy || !isDirty} onClick={save}>
          {busy ? <><span className="adm-spin" /> Saving…</> : <><Check size={16} /> Save homepage</>}
        </button>
      </PageHead>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Homepage sections</h3>
          <p className="muted" style={{ fontSize: 14 }}>
            Toggle visibility and reorder. The hero and marquee always lead; the final call-to-action always closes.
          </p>
          <ol className="adm-pick-list">
            {order.map((key, i) => (
              <li key={key} className={visible[key] ? '' : 'is-hidden-row'}>
                <span className="adm-pick-num">{i + 1}</span>
                <span className="adm-pick-name">{labelOf[key]}</span>
                <button type="button" className="btn btn-ghost btn-sm"
                  onClick={() => setVisible({ ...visible, [key]: !visible[key] })}
                  aria-pressed={visible[key]} aria-label={`${visible[key] ? 'Hide' : 'Show'} ${labelOf[key]}`}>
                  {visible[key] ? <Eye size={14} /> : <EyeOff size={14} />} {visible[key] ? 'Shown' : 'Hidden'}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0}
                  onClick={() => move(order, setOrder, i, -1)} aria-label={`Move ${labelOf[key]} up`}><ArrowUp size={14} /></button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === order.length - 1}
                  onClick={() => move(order, setOrder, i, 1)} aria-label={`Move ${labelOf[key]} down`}><ArrowDown size={14} /></button>
              </li>
            ))}
          </ol>
        </section>

        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Announcement bar</h3>
            <label className="check" style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
              <input type="checkbox" checked={ann.visible}
                onChange={(e) => setAnn({ ...ann, visible: e.target.checked })} />
              Show announcement bar
            </label>
            <Field label="Announcement text" hint="Shown first in the rotating header bar.">
              <input className="input" value={ann.text} maxLength={300}
                onChange={(e) => setAnn({ ...ann, text: e.target.value })}
                placeholder="Complimentary insured delivery across Pakistan" />
            </Field>
            {ann.visible && ann.text.trim() && (
              <p className="adm-ann-preview">{ann.text.trim()}</p>
            )}
          </section>

          <section className="card">
            <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Hero slides</h3>
              <Link href="/admin/banners" className="gold">Manage banners →</Link>
            </div>
            <p className="muted" style={{ fontSize: 14 }}>
              Hero images, titles and buttons come from active “hero” banners, in sort order.
            </p>
            {!heroSlides.length
              ? <p className="muted" style={{ fontSize: 14 }}>No hero banners yet — the homepage uses its built-in fallback slide. Add one under Banners.</p>
              : (
                <ol className="adm-pick-list">
                  {heroSlides.map((s, i) => (
                    <li key={s._id}>
                      <span className="adm-pick-num">{i + 1}</span>
                      {s.image && <img src={s.image} alt="" />}
                      <span className="adm-pick-name">{s.title || 'Untitled slide'}
                        <span className="muted" style={{ display: 'block', fontSize: 12 }}>{s.ctaLabel || ''} {s.ctaHref ? `→ ${s.ctaHref}` : ''}</span>
                      </span>
                      <span className={`badge ${s.active ? 'badge-green' : ''}`}>{s.active ? 'live' : 'hidden'}</span>
                    </li>
                  ))}
                </ol>
              )}
          </section>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Picker title="Featured products" chosen={featuredProducts} setChosen={setFeaturedProducts}
          options={products} bySlug={productBySlug}
          hint="Shown in the Featured Timepieces row, in this order. Empty = products flagged Featured." />
        <Picker title="Featured collections" chosen={featuredCollections} setChosen={setFeaturedCollections}
          options={collections} bySlug={collectionBySlug}
          hint="Shown in the Collections grid, in this order. Empty = all active collections in their sort order." />
      </div>
    </div>
  );
}
