'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, act, toast, Empty, Field, PageHead, Pagination, fmtDay } from './ui';

export default function MediaClient() {
  const fileRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [cloudinary, setCloudinary] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [altEdits, setAltEdits] = useState({});

  const load = useCallback(async (p = 1, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 24 });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/media?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page); setCloudinary(!!d.cloudinaryConfigured);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q]);
  useEffect(() => { load(1, ''); }, []); // eslint-disable-line

  async function addByUrl(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api('/api/admin/media', { method: 'POST', body: { url, alt } }), (res) => res.message);
    if (r) { setUrl(''); setAlt(''); load(1); }
  }
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file); form.append('alt', alt);
    const r = await act(setBusy, () => api('/api/admin/media/upload', { method: 'POST', body: form }), (res) => res.message);
    if (r) load(1);
  }
  async function saveAlt(m) {
    const r = await act(setBusy, () => api(`/api/admin/media/${m._id}`, { method: 'PATCH', body: { alt: altEdits[m._id] ?? m.alt ?? '' } }), (res) => res.message);
    if (r) load(page);
  }
  async function remove(m) {
    if (!window.confirm('Remove this media record?')) return;
    const r = await act(setBusy, () => api(`/api/admin/media/${m._id}`, { method: 'DELETE' }), (res) => res.message);
    if (r) load(page);
  }
  async function copy(m) {
    try { await navigator.clipboard.writeText(m.url); toast('URL copied'); }
    catch { toast('Copy failed — select the URL manually', 'error'); }
  }

  return (
    <div>
      <PageHead eyebrow="Catalogue" title="Media Library" sub={`${total} asset(s). ${cloudinary ? 'Cloudinary upload is configured.' : 'Cloudinary is not configured — add media by URL, or set the Cloudinary env keys to enable uploads.'}`} />
      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Add media</h3>
        <form onSubmit={addByUrl} className="form-grid">
          <Field label="Image URL"><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></Field>
          <Field label="Alt text"><input className="input" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the image" /></Field>
        </form>
        {url && <img src={url} alt={alt} style={{ width: 220, height: 150, objectFit: 'cover', borderRadius: 10, marginBottom: 12 }} />}
        <div className="flex gap" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-gold" disabled={busy || !url} onClick={addByUrl}>{busy ? 'Adding…' : 'Add by URL'}</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Uploading…' : 'Upload file (Cloudinary)'}</button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
        </div>
      </section>

      <div className="card">
        <form className="flex gap" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search URL or alt text…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No media yet. Add the first image above." />
          : (
            <div className="grid-3">
              {rows.map((m) => (
                <article key={m._id} className="card" style={{ padding: 12 }}>
                  <img src={m.url} alt={m.alt || ''} style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 8 }} loading="lazy" />
                  <p className="muted" style={{ fontSize: 12, wordBreak: 'break-all', margin: '10px 0 4px' }}>{m.url}</p>
                  <p className="muted" style={{ fontSize: 12, margin: 0 }}>{m.source} · {fmtDay(m.createdAt)}{m.width ? ` · ${m.width}×${m.height}` : ''}</p>
                  <input className="input" style={{ marginTop: 10 }} placeholder="Alt text"
                    value={altEdits[m._id] ?? m.alt ?? ''} onChange={(e) => setAltEdits((s) => ({ ...s, [m._id]: e.target.value }))} aria-label="Alt text" />
                  <div className="flex gap" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(m)}>Copy URL</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => saveAlt(m)}>Save alt</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(m)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
