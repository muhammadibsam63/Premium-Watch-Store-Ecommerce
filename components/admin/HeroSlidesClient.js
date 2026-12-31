'use client';
import { useState } from 'react';
import { api, act, Field, PageHead } from './ui';

/* Hero Slides admin: edit the three homepage hero slides (eyebrow,
   headline, copy, CTAs, image, order, visibility) with a live preview.
   Saved to Banner records via PUT /api/admin/hero-slides; the homepage
   hero consumes them through lib/data getHeroSlides(). Order is changed
   with the move buttons; at least one slide must stay visible. */
export default function HeroSlidesClient({ initialSlides }) {
  const [slides, setSlides] = useState(initialSlides);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(0);

  const set = (i, key, value) => setSlides((s) => s.map((x, j) => (j === i ? { ...x, [key]: value } : x)));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j > 2) return;
    setSlides((s) => { const n = [...s]; [n[i], n[j]] = [n[j], n[i]]; return n; });
    setPreview(j);
  };

  async function save() {
    const visible = slides.filter((s) => s.visible).length;
    if (!visible) return act(null, async () => { throw new Error('At least one hero slide must stay visible'); });
    const r = await act(setBusy, () => api('/api/admin/hero-slides', {
      method: 'PUT',
      body: {
        slides: slides.map((s) => ({
          ...s,
          headlineLines: String(s.headlineLines?.join ? s.headlineLines.join('\n') : s.headlineLines || '')
            .split('\n').map((l) => l.trim()).filter(Boolean),
        })),
      },
    }), (res) => res.message);
    if (r?.slides) setSlides(r.slides);
    return r;
  }

  const p = slides[preview] || slides[0];
  const pLines = String(p.headlineLines?.join ? p.headlineLines.join('\n') : p.headlineLines || '')
    .split('\n').map((l) => l.trim()).filter(Boolean);

  return (
    <div>
      <PageHead eyebrow="Content" title="Hero Slides"
        sub="The three homepage hero slides. Changes go live on save; hidden slides are skipped on the homepage.">
        <button type="button" className="btn btn-gold" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save hero slides'}
        </button>
      </PageHead>

      <section className="card" style={{ marginBottom: 18, padding: 0, overflow: 'hidden' }}>
        <div className="flex gap" style={{ padding: '12px 18px', flexWrap: 'wrap', alignItems: 'center' }}>
          <strong>Preview</strong>
          <div className="tabs">
            {slides.map((s, i) => (
              <button key={i} type="button" className={`tab ${preview === i ? 'active' : ''}`}
                onClick={() => setPreview(i)}>
                Slide {i + 1}{s.visible ? '' : ' (hidden)'}
              </button>
            ))}
          </div>
          {!p.visible && <span className="badge badge-red">hidden on homepage</span>}
        </div>
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))',
          background: 'linear-gradient(135deg,#05291F,#073B2E 55%,#0B4A38)', color: '#F7F1DF',
        }}>
          <div style={{ padding: '36px 32px' }}>
            <p style={{ letterSpacing: '0.28em', fontSize: 11, color: '#C9A85C', margin: '0 0 14px' }}>{p.eyebrow}</p>
            <h2 style={{ fontFamily: 'var(--font-head)', fontSize: '2.2rem', lineHeight: 1.08, margin: '0 0 14px', color: '#F7F1DF' }}>
              {pLines.map((l, i) => <span key={i} style={{ display: 'block' }}>{l}</span>)}
            </h2>
            <p style={{ opacity: 0.85, lineHeight: 1.7 }}>{p.copy}</p>
            <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 18 }}>
              <span className="btn btn-gold">{p.ctaLabel || '—'}</span>
              <span className="btn btn-light">{p.cta2Label || '—'}</span>
            </div>
          </div>
          <div style={{ display: 'grid', placeItems: 'center', padding: 24, minHeight: 300 }}>
            {p.image
              ? <img src={p.image} alt={p.imageAlt || ''} style={{ maxWidth: '100%', maxHeight: 340, objectFit: 'contain' }} />
              : <span style={{ opacity: 0.6 }}>No image</span>}
          </div>
        </div>
      </section>

      <div style={{ display: 'grid', gap: 18 }}>
        {slides.map((s, i) => (
          <section key={i} className="card">
            <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Slide {i + 1} — {s.name || 'Untitled'}</h3>
              <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="flex gap" style={{ alignItems: 'center', fontSize: 14 }}>
                  <input type="checkbox" checked={!!s.visible}
                    onChange={(e) => set(i, 'visible', e.target.checked)} /> Visible
                </label>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0}
                  onClick={() => move(i, -1)}>↑ Move up</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 2}
                  onClick={() => move(i, 1)}>↓ Move down</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(i)}>Preview</button>
              </div>
            </div>
            <div className="grid-2" style={{ marginTop: 14 }}>
              <Field label="Eyebrow / kicker">
                <input className="input" value={s.eyebrow || ''} onChange={(e) => set(i, 'eyebrow', e.target.value)} />
              </Field>
              <Field label="Slide name (tab label)">
                <input className="input" value={s.name || ''} onChange={(e) => set(i, 'name', e.target.value)} />
              </Field>
            </div>
            <Field label="Headline (one line per row, max 3)" hint="The last line is rendered in italic gold on the homepage.">
              <textarea className="textarea" rows={2}
                value={Array.isArray(s.headlineLines) ? s.headlineLines.join('\n') : s.headlineLines || ''}
                onChange={(e) => set(i, 'headlineLines', e.target.value)} />
            </Field>
            <Field label="Copy">
              <textarea className="textarea" rows={2} value={s.copy || ''}
                onChange={(e) => set(i, 'copy', e.target.value)} />
            </Field>
            <div className="grid-2">
              <Field label="Image (site path or https URL)" hint="Use a full-watch frame — the hero never crops the watch.">
                <input className="input" value={s.image || ''} onChange={(e) => set(i, 'image', e.target.value)}
                  placeholder="/images/hero-emerald.webp" />
              </Field>
              <Field label="Image alt text">
                <input className="input" value={s.imageAlt || ''} onChange={(e) => set(i, 'imageAlt', e.target.value)} />
              </Field>
              <Field label="Primary button label">
                <input className="input" value={s.ctaLabel || ''} onChange={(e) => set(i, 'ctaLabel', e.target.value)} />
              </Field>
              <Field label="Primary button link">
                <input className="input" value={s.ctaHref || ''} onChange={(e) => set(i, 'ctaHref', e.target.value)} placeholder="/shop" />
              </Field>
              <Field label="Secondary button label">
                <input className="input" value={s.cta2Label || ''} onChange={(e) => set(i, 'cta2Label', e.target.value)} />
              </Field>
              <Field label="Secondary button link">
                <input className="input" value={s.cta2Href || ''} onChange={(e) => set(i, 'cta2Href', e.target.value)} placeholder="/craftsmanship" />
              </Field>
            </div>
          </section>
        ))}
      </div>

      <div className="flex gap" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-gold" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save hero slides'}
        </button>
      </div>
    </div>
  );
}
