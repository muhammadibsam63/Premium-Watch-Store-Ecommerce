'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, act, Field, PageHead } from './ui';
import { slugify } from '@/lib/utils';

const BLANK = {
  name: '', slug: '', sku: '', description: '', story: '', price: '', salePrice: '',
  images: [{ url: '', alt: '' }], categorySlugs: [], collectionSlug: '', gender: 'unisex',
  movement: '', caseMaterial: '', caseSize: '', dialColor: '', strapMaterial: '', strapColor: '',
  waterResistance: '', glass: '', warranty: '2-year international warranty', stock: 0, lowStockThreshold: 3,
  variants: [], featured: false, bestseller: false, newArrival: false, limited: false,
  status: 'draft', publishAt: '', seoTitle: '', seoDescription: '',
};

export default function ProductForm({ product, categories, collections }) {
  const router = useRouter();
  const isNew = !product?._id;
  const [f, setF] = useState(() => ({ ...BLANK, ...(product || {}), images: product?.images?.length ? product.images : [{ url: '', alt: '' }] }));
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const moveImg = (i, dir) => setF((s) => {
    const images = [...s.images]; const j = i + dir;
    if (j < 0 || j >= images.length) return s;
    [images[i], images[j]] = [images[j], images[i]];
    return { ...s, images };
  });

  async function save(e) {
    e.preventDefault();
    const payload = {
      ...f,
      slug: f.slug || slugify(f.name),
      price: Number(f.price), salePrice: f.salePrice === '' || f.salePrice == null ? null : Number(f.salePrice),
      stock: Number(f.stock) || 0, lowStockThreshold: Number(f.lowStockThreshold) || 0,
      images: f.images.filter((i) => i.url.trim()),
      publishAt: f.publishAt || null,
    };
    const r = await act(setBusy,
      () => api(isNew ? '/api/admin/products' : `/api/admin/products/${product._id}`, { method: isNew ? 'POST' : 'PATCH', body: payload }),
      isNew ? 'Product created' : 'Product saved');
    if (r) { router.push('/admin/products'); router.refresh(); }
  }

  const text = (k, label, props = {}) => (
    <Field label={label}><input className="input" value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)} {...props} /></Field>
  );
  const flag = (k, label, hint) => (
    <label className="check adm-flag-row">
      <input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} />
      <span><strong>{label}</strong>{hint && <span className="muted" style={{ display: 'block', fontSize: 12 }}>{hint}</span>}</span>
      {!!f[k] && <span className="badge badge-gold" style={{ marginLeft: 'auto' }}>marked</span>}
    </label>
  );

  return (
    <form onSubmit={save}>
      <PageHead eyebrow="Catalogue" title={isNew ? 'New Product' : `Edit — ${product.name}`} sub="All fields save to the live catalogue. Duplicate SKU/slug is rejected with a clear error.">
        <Link href="/admin/products" className="btn btn-ghost">← Products</Link>
        <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Create Product' : 'Save Changes'}</button>
      </PageHead>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Identity</h3>
            <div className="form-grid">
              {text('name', 'Name *', { required: true, onBlur: () => { if (!f.slug) set('slug', slugify(f.name)); } })}
              {text('sku', 'SKU *', { required: true, placeholder: 'AUR-001' })}
              <Field label="Slug" hint="Leave blank to generate from the name">
                <input className="input" value={f.slug || ''} onChange={(e) => set('slug', slugify(e.target.value))} placeholder={slugify(f.name) || 'product-slug'} />
              </Field>
              <Field label="Status">
                <select className="select" value={f.status} onChange={(e) => set('status', e.target.value)}>
                  <option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
                </select>
              </Field>
              <Field label="Publish at (optional)">
                <input className="input" type="datetime-local" value={f.publishAt ? String(f.publishAt).slice(0, 16) : ''} onChange={(e) => set('publishAt', e.target.value)} />
              </Field>
              <Field label="Gender">
                <select className="select" value={f.gender} onChange={(e) => set('gender', e.target.value)}>
                  <option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex</option>
                </select>
              </Field>
            </div>
            <Field label="Description"><textarea className="textarea" rows={4} value={f.description || ''} onChange={(e) => set('description', e.target.value)} /></Field>
            <Field label="Story"><textarea className="textarea" rows={4} value={f.story || ''} onChange={(e) => set('story', e.target.value)} /></Field>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Images</h3>
            <p className="muted" style={{ fontSize: 13 }}>First image is the cover. Use ↑ ↓ to reorder.</p>
            {f.images.map((img, i) => (
              <div key={i} className="flex gap" style={{ alignItems: 'flex-start', marginBottom: 12, flexWrap: 'wrap' }}>
                {img.url ? <img src={img.url} alt={img.alt || ''} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8 }} />
                  : <div style={{ width: 84, height: 84, borderRadius: 8, border: '1px dashed rgba(214,179,106,.4)', display: 'grid', placeItems: 'center' }} className="muted">no image</div>}
                <div style={{ flex: 1, minWidth: 220 }}>
                  <input className="input" placeholder="Image URL" value={img.url} onChange={(e) => set('images', f.images.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
                  <input className="input" placeholder="Alt text" value={img.alt || ''} style={{ marginTop: 6 }} onChange={(e) => set('images', f.images.map((x, j) => j === i ? { ...x, alt: e.target.value } : x))} />
                </div>
                <div className="flex gap">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveImg(i, -1)} aria-label="Move up">↑</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveImg(i, 1)} aria-label="Move down">↓</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('images', f.images.filter((_, j) => j !== i))}>Remove</button>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('images', [...f.images, { url: '', alt: '' }])}>+ Add image</button>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Variants</h3>
            {f.variants.length === 0 && <p className="muted">No variants — the product sells as a single configuration.</p>}
            {f.variants.map((v, i) => (
              <div key={i} className="card" style={{ marginBottom: 12, padding: 14 }}>
                <div className="form-grid">
                  {[['sku', 'Variant SKU *'], ['label', 'Label'], ['caseSize', 'Case size'], ['caseMaterial', 'Case material'],
                    ['dialColor', 'Dial colour'], ['strapMaterial', 'Strap material'], ['strapColor', 'Strap colour']].map(([k, label]) => (
                    <Field key={k} label={label}>
                      <input className="input" value={v[k] || ''} onChange={(e) => set('variants', f.variants.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x))} />
                    </Field>
                  ))}
                  <Field label="Price delta (PKR)"><input className="input" type="number" value={v.priceDelta ?? 0} onChange={(e) => set('variants', f.variants.map((x, j) => j === i ? { ...x, priceDelta: Number(e.target.value) } : x))} /></Field>
                  <Field label="Variant stock"><input className="input" type="number" min="0" value={v.stock ?? 0} onChange={(e) => set('variants', f.variants.map((x, j) => j === i ? { ...x, stock: Number(e.target.value) } : x))} /></Field>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('variants', f.variants.filter((_, j) => j !== i))}>Remove variant</button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('variants', [...f.variants, { sku: '', label: '', priceDelta: 0, stock: 0 }])}>+ Add variant</button>
          </section>
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Pricing & Stock</h3>
            <div className="form-grid">
              <Field label="Price (PKR) *"><input className="input" type="number" min="0" required value={f.price} onChange={(e) => set('price', e.target.value)} /></Field>
              <Field label="Sale price (PKR)"><input className="input" type="number" min="0" value={f.salePrice ?? ''} onChange={(e) => set('salePrice', e.target.value)} placeholder="Optional" /></Field>
              <Field label="Stock"><input className="input" type="number" min="0" value={f.stock} onChange={(e) => set('stock', e.target.value)} /></Field>
              <Field label="Low-stock threshold"><input className="input" type="number" min="0" value={f.lowStockThreshold} onChange={(e) => set('lowStockThreshold', e.target.value)} /></Field>
            </div>
            <h4 className="adm-flag-head">Homepage &amp; catalogue marking</h4>
            <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
              {flag('featured', 'Featured', 'Eligible for the homepage Featured Timepieces row (Homepage Studio picks override).')}
              {flag('bestseller', 'Bestseller', 'Mark explicitly to show in the homepage Best Sellers row, ordered by units sold.')}
              {flag('newArrival', 'New arrival', 'Mark explicitly to show in the homepage New Arrivals row and “new” shop filter.')}
              {flag('limited', 'Limited edition', 'Shows in the homepage Limited Editions section.')}
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Classification</h3>
            <Field label="Collection">
              <select className="select" value={f.collectionSlug || ''} onChange={(e) => set('collectionSlug', e.target.value)}>
                <option value="">— None —</option>
                {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Categories">
              <div style={{ display: 'grid', gap: 8 }}>
                {categories.length === 0 && <p className="muted">No categories yet — create them under Categories.</p>}
                {categories.map((c) => (
                  <label key={c.slug} className="check" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <input type="checkbox" checked={f.categorySlugs.includes(c.slug)}
                      onChange={(e) => set('categorySlugs', e.target.checked ? [...f.categorySlugs, c.slug] : f.categorySlugs.filter((x) => x !== c.slug))} />
                    {c.name}
                  </label>
                ))}
              </div>
            </Field>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Specification</h3>
            <div className="form-grid">
              {text('movement', 'Movement')}{text('caseMaterial', 'Case material')}{text('caseSize', 'Case size')}
              {text('dialColor', 'Dial colour')}{text('strapMaterial', 'Strap material')}{text('strapColor', 'Strap colour')}
              {text('waterResistance', 'Water resistance')}{text('glass', 'Glass')}{text('warranty', 'Warranty')}
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>SEO</h3>
            {text('seoTitle', 'SEO title')}
            <Field label="SEO description"><textarea className="textarea" rows={3} value={f.seoDescription || ''} onChange={(e) => set('seoDescription', e.target.value)} /></Field>
          </section>
        </div>
      </div>
      <div className="flex gap" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
        <Link href="/admin/products" className="btn btn-ghost">Cancel</Link>
        <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Create Product' : 'Save Changes'}</button>
      </div>
    </form>
  );
}
