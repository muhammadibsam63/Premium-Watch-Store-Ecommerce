'use client';
import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GripVertical, Star, Trash2, ArrowUp, ArrowDown, Plus, Upload } from 'lucide-react';
import { api, act, toast, Field, PageHead } from '@/components/admin/ui';
import { fmtPKR, slugify } from '@/lib/utils';

const BLANK = {
  name: '', slug: '', sku: '', description: '', story: '', price: '', salePrice: '',
  images: [], categorySlugs: [], collectionSlug: '', gender: 'unisex',
  movement: '', caseMaterial: '', caseSize: '', caseFinish: '', dialColor: '', strapMaterial: '', strapColor: '',
  waterResistance: '', glass: '', warranty: '2-year international warranty', stock: 0, lowStockThreshold: 3,
  variants: [], featured: false, bestseller: false, newArrival: false, limited: false,
  status: 'draft', publishAt: '', seoTitle: '', seoDescription: '', tags: [],
};

let uidSeq = 0;
const withUid = (img) => ({ _uid: `img-${++uidSeq}`, url: img?.url || '', alt: img?.alt || '' });

export default function ProductEditor({ product, categories, collections, cloudinaryConfigured = false }) {
  const router = useRouter();
  const isNew = !product?._id;
  const [f, setF] = useState(() => ({
    ...BLANK, ...(product || {}),
    images: (product?.images || []).map(withUid),
    variants: (product?.variants || []).map((v) => ({ ...v, _uid: `var-${++uidSeq}` })),
    tags: product?.tags || [],
    categorySlugs: product?.categorySlugs || [],
    publishAt: product?.publishAt ? String(product.publishAt).slice(0, 16) : '',
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});
  const [savedAt, setSavedAt] = useState('');
  const [dragUid, setDragUid] = useState('');
  const [dropActive, setDropActive] = useState(false);
  const [overUid, setOverUid] = useState('');
  const fileRef = useRef(null);
  const initial = useRef(JSON.stringify(f));
  const dirty = JSON.stringify(f) !== initial.current;

  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const effectivePrice = useMemo(() => {
    const price = Number(f.price); const sale = Number(f.salePrice);
    if (!Number.isFinite(price)) return null;
    return f.salePrice !== '' && Number.isFinite(sale) && sale > 0 && sale < price ? sale : price;
  }, [f.price, f.salePrice]);

  /* ── Gallery: drag-and-drop + button reorder, primary = first ── */
  function moveImage(uid, dir) {
    setF((s) => {
      const images = [...s.images];
      const i = images.findIndex((x) => x._uid === uid);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= images.length) return s;
      [images[i], images[j]] = [images[j], images[i]];
      return { ...s, images };
    });
  }
  function dropOn(uid) {
    if (!dragUid || dragUid === uid) return;
    setF((s) => {
      const images = [...s.images];
      const from = images.findIndex((x) => x._uid === dragUid);
      const to = images.findIndex((x) => x._uid === uid);
      if (from < 0 || to < 0) return s;
      const [moved] = images.splice(from, 1);
      images.splice(to, 0, moved);
      return { ...s, images };
    });
    setDragUid(''); setOverUid('');
  }
  function makePrimary(uid) {
    setF((s) => {
      const i = s.images.findIndex((x) => x._uid === uid);
      if (i <= 0) return s;
      const images = [...s.images];
      const [moved] = images.splice(i, 1);
      images.unshift(moved);
      return { ...s, images };
    });
    toast('Primary image updated — it will save with the product');
  }
  async function uploadFiles(e) {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    if (!cloudinaryConfigured) {
      return toast('File upload is not configured (Cloudinary keys missing) — add the image by URL instead. Nothing was uploaded.', 'error');
    }
    setUploading(true);
    for (const file of files) {
      const fd = new FormData();
      fd.append('file', file);
      const r = await act(null, () => api('/api/admin/media/upload', { method: 'POST', body: fd }),
        `Uploaded ${file.name}`);
      const url = r?.media?.url || r?.url;
      if (url) setF((s) => ({ ...s, images: [...s.images, withUid({ url, alt: f.name || '' })] }));
    }
    setUploading(false);
  }

  async function dropMedia(e) {
    e.preventDefault(); setDropActive(false);
    const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      if (!cloudinaryConfigured) {
        return toast('File upload is not configured (Cloudinary keys missing) — drop an image URL instead. Nothing was uploaded.', 'error');
      }
      return uploadFiles({ target: { files, value: '' } });
    }
    const text = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').trim().split('\n')[0];
    if (/^(https?:\/\/|\/)/.test(text)) {
      setF((s) => ({ ...s, images: [...s.images, withUid({ url: text, alt: s.name || '' })] }));
      return toast('Image added by URL — it will save with the product');
    }
    return toast('Drop an image file or an image URL here', 'error');
  }

  function validate() {
    const errs = {};
    if (!f.name.trim()) errs.name = 'Product name is required';
    if (!f.sku.trim()) errs.sku = 'SKU is required';
    else if (!/^[A-Z0-9][A-Z0-9\-_]*$/i.test(f.sku.trim())) errs.sku = 'Letters, numbers, hyphens and underscores only';
    const price = Number(f.price);
    if (f.price === '' || !Number.isFinite(price) || price < 0) errs.price = 'Enter a price of 0 or more';
    if (f.salePrice !== '' && f.salePrice != null) {
      const sale = Number(f.salePrice);
      if (!Number.isFinite(sale) || sale < 0) errs.salePrice = 'Sale price cannot be negative';
      else if (Number.isFinite(price) && sale >= price) errs.salePrice = 'Sale price must be lower than the regular price';
    }
    if (!Number.isInteger(Number(f.stock)) || Number(f.stock) < 0) errs.stock = 'Stock must be a whole number, 0 or more';
    if (!Number.isInteger(Number(f.lowStockThreshold)) || Number(f.lowStockThreshold) < 0) errs.lowStockThreshold = 'Whole number, 0 or more';
    f.images.forEach((img) => {
      const u = img.url.trim();
      if (u && !(/^https?:\/\/\S+$/i.test(u) || /^\/\S*$/.test(u))) {
        errs.images = `Image URL is not valid: “${u.slice(0, 60)}”. Use https://… or a site path starting with /.`;
      }
    });
    const variantSkus = f.variants.map((v) => String(v.sku || '').trim().toUpperCase()).filter(Boolean);
    if (new Set(variantSkus).size !== variantSkus.length) errs.variants = 'Variant SKUs must be unique within the product';
    setErrors(errs);
    return errs;
  }

  async function save(e, stay = false) {
    e?.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) {
      toast(`Please fix: ${Object.values(errs)[0]}`, 'error');
      document.querySelector('.bi-input-error, .bi-field-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const payload = {
      name: f.name.trim(), slug: f.slug || slugify(f.name), sku: f.sku.trim().toUpperCase(),
      description: f.description, story: f.story,
      price: Number(f.price), salePrice: f.salePrice === '' || f.salePrice == null ? null : Number(f.salePrice),
      stock: Number(f.stock) || 0, lowStockThreshold: Number(f.lowStockThreshold) || 0,
      images: f.images.filter((i) => i.url.trim()).map((i) => ({ url: i.url.trim(), alt: i.alt || '' })),
      categorySlugs: f.categorySlugs, collectionSlug: f.collectionSlug, gender: f.gender,
      movement: f.movement, caseMaterial: f.caseMaterial, caseSize: f.caseSize, caseFinish: f.caseFinish,
      dialColor: f.dialColor, strapMaterial: f.strapMaterial, strapColor: f.strapColor,
      waterResistance: f.waterResistance, glass: f.glass, warranty: f.warranty,
      variants: f.variants.filter((v) => String(v.sku || '').trim()).map(({ _uid, ...v }) => v),
      featured: !!f.featured, bestseller: !!f.bestseller, newArrival: !!f.newArrival, limited: !!f.limited,
      status: f.status, publishAt: f.publishAt || null,
      seoTitle: f.seoTitle, seoDescription: f.seoDescription,
      tags: Array.isArray(f.tags) ? f.tags : String(f.tags).split(',').map((x) => x.trim()).filter(Boolean),
    };
    const r = await act(setBusy,
      () => api(isNew ? '/api/admin/products' : `/api/admin/products/${product._id}`,
        { method: isNew ? 'POST' : 'PATCH', body: payload }),
      isNew ? `Product created — “${payload.name}” (${payload.sku})` : `Saved — “${payload.name}” is up to date`);
    if (!r) return;
    setSavedAt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    initial.current = JSON.stringify(f);
    if (stay && isNew && r._id) router.replace(`/admin/products/${r._id}`);
    else if (!stay) { router.push('/admin/products'); router.refresh(); }
    else router.refresh();
  }

  const text = (k, label, props = {}) => (
    <Field label={label}>
      <input className={`input${errors[k] ? ' bi-input-error' : ''}`} value={f[k] ?? ''}
        onChange={(e) => set(k, e.target.value)} {...props} />
      {errors[k] && <p className="bi-field-error">{errors[k]}</p>}
    </Field>
  );
  const flag = (k, label, hint) => (
    <label className="check adm-flag-row">
      <input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} />
      <span><strong>{label}</strong>{hint && <span className="muted" style={{ display: 'block', fontSize: 12 }}>{hint}</span>}</span>
      {!!f[k] && <span className="badge badge-gold" style={{ marginLeft: 'auto' }}>marked</span>}
    </label>
  );

  return (
    <form className="bi" onSubmit={(e) => save(e, false)} noValidate>
      <PageHead eyebrow="Catalogue" title={isNew ? 'New Product' : `Edit — ${product.name}`}
        sub={isNew ? 'Create a timepiece for the house catalogue. It saves as the publication status you choose below.'
          : `${product.sku} · ${product.soldQty ?? 0} sold from real orders · duplicate SKU/slug is rejected with a clear error.`}>
        <Link href="/admin/products" className="btn btn-ghost" style={{ minHeight: 46 }}>← Products</Link>
        <button type="submit" className="btn btn-gold" disabled={busy} style={{ minHeight: 46 }}>
          {busy ? 'Saving…' : isNew ? 'Create Product' : 'Save Changes'}
        </button>
      </PageHead>

      <nav className="hc-editor-index" aria-label="Product editor sections">
        {[['GENERAL', 'editor-general'], ['MEDIA', 'editor-media'], ['PRICING', 'editor-pricing'],
          ['INVENTORY', 'editor-inventory'], ['VARIANTS', 'editor-variants'],
          ['COLLECTIONS', 'editor-collections'], ['SEO', 'editor-seo'],
          ['PUBLISHING', 'editor-publishing']].map(([label, id]) => (
          <a key={id} href={`#${id}`}>{label}</a>
        ))}
      </nav>
      <div className="bi-editor">
        <div className="bi-editor-col">
          <section className="bi-section bi-rise" id="editor-general">
            <h3 className="hc-section-head">GENERAL</h3>
            <p className="bi-section-sub">Name, SKU and slug identify the timepiece everywhere — storefront, orders and reports.</p>
            <div className="form-grid">
              {text('name', 'Name *', {
                required: true, placeholder: 'Emerald Royal Automatic',
                onBlur: () => { if (!f.slug) set('slug', slugify(f.name)); },
              })}
              {text('sku', 'SKU *', { required: true, placeholder: 'AUR-001' })}
              <Field label="Slug" hint="Leave blank to generate from the name">
                <input className="input" value={f.slug || ''} placeholder={slugify(f.name) || 'product-slug'}
                  onChange={(e) => set('slug', slugify(e.target.value))} />
              </Field>
              <Field label="Gender">
                <select className="select" value={f.gender} onChange={(e) => set('gender', e.target.value)}>
                  <option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex</option>
                </select>
              </Field>
            </div>
            <Field label="Description">
              <textarea className="textarea" rows={4} value={f.description || ''}
                onChange={(e) => set('description', e.target.value)}
                placeholder="What the customer reads on the product page…" />
            </Field>
            <Field label="Story">
              <textarea className="textarea" rows={4} value={f.story || ''}
                onChange={(e) => set('story', e.target.value)}
                placeholder="The heritage / craftsmanship story (optional)…" />
            </Field>
          </section>

          <section className="bi-section bi-rise" id="editor-media">
            <h3 className="hc-section-head">MEDIA</h3>
            <p className="bi-section-sub">
              Drag images to reorder, or use the arrows. The first image is the primary cover shown in the shop.
            </p>
            {!cloudinaryConfigured && (
              <div className="bi-honest" role="note">
                <strong>File upload is not configured</strong> — Cloudinary keys are not set for AUREVÉ, so images are
                added by URL. Paste a full <code>https://</code> image URL or a site path like <code>/images/watch.jpg</code>;
                nothing is uploaded or faked.
              </div>
            )}
            <div className={`hc-dropzone${dropActive ? ' is-active' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
              onDragLeave={() => setDropActive(false)}
              onDrop={dropMedia}
              role="note" aria-label="Drop image files or an image URL here">
              <Upload size={18} aria-hidden="true" />
              <span>{cloudinaryConfigured
                ? 'Drop image files here to upload via Cloudinary, or drop an image URL.'
                : 'Drop an image URL here to add it. File upload is not configured — dropped files will not be uploaded.'}</span>
            </div>
            {errors.images && <p className="bi-field-error" style={{ marginBottom: 10 }}>{errors.images}</p>}
            <div className="bi-gallery">
              {f.images.length === 0 && <div className="bi-empty">No images yet — add the first photograph by URL below.</div>}
              {f.images.map((img, i) => (
                <div key={img._uid}
                  className={`bi-gallery-item${dragUid === img._uid ? ' is-dragging' : ''}${overUid === img._uid && dragUid !== img._uid ? ' is-dragover' : ''}`}
                  draggable
                  onDragStart={(e) => { setDragUid(img._uid); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragEnd={() => { setDragUid(''); setOverUid(''); }}
                  onDragOver={(e) => { e.preventDefault(); setOverUid(img._uid); }}
                  onDrop={(e) => { e.preventDefault(); dropOn(img._uid); }}>
                  <span className="bi-drag-handle" title="Drag to reorder" aria-hidden="true"><GripVertical size={18} /></span>
                  <div className="bi-gallery-thumb">
                    {img.url.trim()
                      ? <img src={img.url} alt={img.alt || ''} />
                      : <span className="bi-thumb-none">No image</span>}
                    {i === 0 && <span className="bi-primary-tag">Primary</span>}
                  </div>
                  <div className="bi-gallery-fields">
                    <input className="input" placeholder="Image URL — https://… or /images/…" value={img.url}
                      aria-label={`Image ${i + 1} URL`}
                      onChange={(e) => set('images', f.images.map((x) => (x._uid === img._uid ? { ...x, url: e.target.value } : x)))} />
                    <input className="input" placeholder="Alt text (describe the photograph)" value={img.alt || ''}
                      aria-label={`Image ${i + 1} alt text`}
                      onChange={(e) => set('images', f.images.map((x) => (x._uid === img._uid ? { ...x, alt: e.target.value } : x)))} />
                  </div>
                  <div className="bi-gallery-tools">
                    <button type="button" className="bi-icon-btn" disabled={i === 0} onClick={() => moveImage(img._uid, -1)}
                      aria-label={`Move image ${i + 1} earlier`}><ArrowUp size={14} /></button>
                    <button type="button" className="bi-icon-btn" disabled={i === f.images.length - 1} onClick={() => moveImage(img._uid, 1)}
                      aria-label={`Move image ${i + 1} later`}><ArrowDown size={14} /></button>
                    {i !== 0 && (
                      <button type="button" className="bi-icon-btn" onClick={() => makePrimary(img._uid)}>
                        <Star size={14} /> Make primary
                      </button>
                    )}
                    <button type="button" className="bi-icon-btn is-danger"
                      onClick={() => set('images', f.images.filter((x) => x._uid !== img._uid))}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap" style={{ marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: 44 }}
                onClick={() => set('images', [...f.images, withUid()])}>
                <Plus size={15} /> Add image by URL
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: 44 }}
                disabled={uploading} onClick={() => fileRef.current?.click()}
                title={cloudinaryConfigured ? 'Upload via Cloudinary' : 'Cloudinary is not configured — this will explain instead of uploading'}>
                <Upload size={15} /> {uploading ? 'Uploading…' : cloudinaryConfigured ? 'Upload files' : 'Upload files (not configured)'}
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={uploadFiles} />
            </div>
          </section>

          <section className="bi-section bi-rise">
            <h3 className="hc-section-head">GENERAL — SPECIFICATION</h3>
            <p className="bi-section-sub">Only what is true for this reference — leave a field blank rather than inventing a spec.</p>
            <div className="form-grid">
              {text('movement', 'Movement', { placeholder: 'Automatic' })}
              {text('caseMaterial', 'Case material', { placeholder: 'Stainless steel' })}
              {text('caseSize', 'Case size', { placeholder: '40mm' })}
              {text('caseFinish', 'Case finish', { placeholder: 'Polished / brushed' })}
              {text('dialColor', 'Dial colour', { placeholder: 'Emerald green' })}
              {text('strapMaterial', 'Strap material', { placeholder: 'Leather' })}
              {text('strapColor', 'Strap colour', { placeholder: 'Cognac brown' })}
              {text('waterResistance', 'Water resistance', { placeholder: '100m' })}
              {text('glass', 'Glass', { placeholder: 'Sapphire' })}
              {text('warranty', 'Warranty')}
            </div>
          </section>

          <section className="bi-section bi-rise" id="editor-variants">
            <h3 className="hc-section-head">VARIANTS</h3>
            <p className="bi-section-sub">Optional configurations (size / material / strap) with their own SKU and stock.</p>
            {errors.variants && <p className="bi-field-error" style={{ marginBottom: 10 }}>{errors.variants}</p>}
            {f.variants.length === 0 && <div className="bi-empty">No variants — the product sells as a single configuration.</div>}
            {f.variants.map((v, i) => (
              <div key={v._uid} className="bi-variant">
                <div className="form-grid">
                  {[['sku', 'Variant SKU *'], ['label', 'Label'], ['caseSize', 'Case size'], ['caseMaterial', 'Case material'],
                    ['dialColor', 'Dial colour'], ['strapMaterial', 'Strap material'], ['strapColor', 'Strap colour']].map(([k, label]) => (
                    <Field key={k} label={label}>
                      <input className="input" value={v[k] || ''}
                        onChange={(e) => set('variants', f.variants.map((x) => (x._uid === v._uid ? { ...x, [k]: e.target.value } : x)))} />
                    </Field>
                  ))}
                  <Field label="Price delta (PKR)">
                    <input className="input" type="number" value={v.priceDelta ?? 0}
                      onChange={(e) => set('variants', f.variants.map((x) => (x._uid === v._uid ? { ...x, priceDelta: Number(e.target.value) } : x)))} />
                  </Field>
                  <Field label="Variant stock">
                    <input className="input" type="number" min="0" value={v.stock ?? 0}
                      onChange={(e) => set('variants', f.variants.map((x) => (x._uid === v._uid ? { ...x, stock: Number(e.target.value) } : x)))} />
                  </Field>
                </div>
                <button type="button" className="bi-icon-btn is-danger"
                  onClick={() => set('variants', f.variants.filter((x) => x._uid !== v._uid))}>
                  <Trash2 size={14} /> Remove variant {i + 1}
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: 44, marginTop: 6 }}
              onClick={() => set('variants', [...f.variants, { _uid: `var-${++uidSeq}`, sku: '', label: '', priceDelta: 0, stock: 0 }])}>
              <Plus size={15} /> Add variant
            </button>
          </section>
        </div>

        <div className="bi-editor-col">
          <section className="bi-section bi-rise" id="editor-pricing">
            <h3 className="hc-section-head">PRICING</h3>
            <p className="bi-section-sub">
              {effectivePrice != null ? <>Customer pays <strong>{fmtPKR(effectivePrice)}</strong>{f.salePrice ? ' (sale price)' : ''}.</> : 'Set the regular price in PKR.'}
            </p>
            <div className="form-grid">
              <Field label="Regular price (PKR) *">
                <input className={`input${errors.price ? ' bi-input-error' : ''}`} type="number" min="0" required
                  value={f.price} onChange={(e) => set('price', e.target.value)} placeholder="485000" />
                {errors.price && <p className="bi-field-error">{errors.price}</p>}
              </Field>
              <Field label="Sale price (PKR)">
                <input className={`input${errors.salePrice ? ' bi-input-error' : ''}`} type="number" min="0"
                  value={f.salePrice ?? ''} onChange={(e) => set('salePrice', e.target.value)} placeholder="Optional" />
                {errors.salePrice && <p className="bi-field-error">{errors.salePrice}</p>}
              </Field>
            </div>
          </section>

          <section className="bi-section bi-rise" id="editor-inventory">
            <h3 className="hc-section-head">INVENTORY</h3>
            <p className="bi-section-sub">Stock changes are recorded in the inventory log with your name.</p>
            <div className="form-grid">
              <Field label="Stock quantity">
                <input className={`input${errors.stock ? ' bi-input-error' : ''}`} type="number" min="0" step="1"
                  value={f.stock} onChange={(e) => set('stock', e.target.value)} />
                {errors.stock && <p className="bi-field-error">{errors.stock}</p>}
              </Field>
              <Field label="Low-stock threshold">
                <input className={`input${errors.lowStockThreshold ? ' bi-input-error' : ''}`} type="number" min="0" step="1"
                  value={f.lowStockThreshold} onChange={(e) => set('lowStockThreshold', e.target.value)} />
                {errors.lowStockThreshold && <p className="bi-field-error">{errors.lowStockThreshold}</p>}
              </Field>
            </div>
            {Number(f.stock) <= 0
              ? <span className="badge badge-red">out of stock</span>
              : Number(f.stock) <= Number(f.lowStockThreshold || 0)
                ? <span className="badge badge-gold">low stock</span>
                : <span className="badge badge-green">in stock</span>}
          </section>

          <section className="bi-section bi-rise" id="editor-collections">
            <h3 className="hc-section-head">COLLECTIONS</h3>
            <p className="bi-section-sub">Where this timepiece appears in the shop.</p>
            <Field label="Collection">
              <select className="select" value={f.collectionSlug || ''} onChange={(e) => set('collectionSlug', e.target.value)}>
                <option value="">— None —</option>
                {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Categories">
              {categories.length === 0
                ? <p className="muted">No categories yet — create them under Categories.</p>
                : (
                  <div className="bi-cat-grid">
                    {categories.map((c) => (
                      <label key={c.slug}>
                        <input type="checkbox" className="bi-check" checked={f.categorySlugs.includes(c.slug)}
                          onChange={(e) => set('categorySlugs', e.target.checked
                            ? [...f.categorySlugs, c.slug]
                            : f.categorySlugs.filter((x) => x !== c.slug))} />
                        {c.name}
                      </label>
                    ))}
                  </div>
                )}
            </Field>
          </section>

          <section className="bi-section bi-rise" id="editor-publishing">
            <h3 className="hc-section-head">PUBLISHING</h3>
            <p className="bi-section-sub">Draft products are hidden from the storefront; published ones are live.</p>
            <Field label="Status">
              <select className="select" value={f.status} onChange={(e) => set('status', e.target.value)}>
                <option value="published">Published — live in store</option>
                <option value="draft">Draft — hidden</option>
                <option value="archived">Archived — retired</option>
              </select>
            </Field>
            <Field label="Publish at (optional)">
              <input className="input" type="datetime-local" value={f.publishAt || ''}
                onChange={(e) => set('publishAt', e.target.value)} />
            </Field>
            <div className="bi-check-grid" style={{ marginTop: 6 }}>
              {flag('featured', 'Featured', 'Eligible for the homepage Featured Timepieces row.')}
              {flag('bestseller', 'Bestseller', 'Homepage Best Sellers row, ordered by units sold.')}
              {flag('newArrival', 'New arrival', 'Homepage New Arrivals row and “new” shop filter.')}
              {flag('limited', 'Limited edition', 'Homepage Limited Editions section.')}
            </div>
          </section>

          <section className="bi-section bi-rise" id="editor-seo">
            <h3 className="hc-section-head">SEO</h3>
            <p className="bi-section-sub">How this product appears in search results.</p>
            <Field label="SEO title">
              <input className="input" value={f.seoTitle || ''} maxLength={120}
                onChange={(e) => set('seoTitle', e.target.value)}
                placeholder={f.name ? `${f.name} — AUREVÉ` : 'Product — AUREVÉ'} />
              <p className="bi-seo-count">{(f.seoTitle || '').length}/70 recommended</p>
            </Field>
            <Field label="SEO description">
              <textarea className="textarea" rows={3} value={f.seoDescription || ''} maxLength={320}
                onChange={(e) => set('seoDescription', e.target.value)} />
              <p className="bi-seo-count">{(f.seoDescription || '').length}/160 recommended</p>
            </Field>
            <Field label="Tags (comma separated)">
              <input className="input"
                value={Array.isArray(f.tags) ? f.tags.join(', ') : f.tags}
                onChange={(e) => set('tags', e.target.value)} placeholder="automatic, emerald, gift" />
            </Field>
          </section>
        </div>
      </div>

      <div className="bi-savebar">
        <span className="bi-dirty" aria-live="polite">
          {busy ? 'Saving…' : dirty ? 'Unsaved changes' : savedAt ? `Saved at ${savedAt}` : 'No changes yet'}
        </span>
        <Link href="/admin/products" className="btn btn-ghost">Cancel</Link>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={(e) => save(e, true)}>
          {busy ? 'Saving…' : 'Save & keep editing'}
        </button>
        <button type="submit" className="btn btn-gold" disabled={busy}>
          {busy ? 'Saving…' : isNew ? 'Create Product' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
