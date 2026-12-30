'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, post, toast, fmtPKR, fmtDate, guestId } from '@/components/checkout/ui.js';
import { useStore } from '@/components/StoreProvider.js';

/* My Watch Studio: saved Build Your Watch configurations (server-loaded),
   with guest-saved configurations claimed into the account on first visit. */
export default function WatchStudio({ initial = [] }) {
  const router = useRouter();
  const store = useStore();
  const [list, setList] = useState(initial);
  const [busyId, setBusyId] = useState('');
  const [renaming, setRenaming] = useState('');
  const [nameDraft, setNameDraft] = useState('');

  useEffect(() => {
    const gid = guestId();
    if (!gid) return;
    post('/api/account/watch-configs', { action: 'claim', guestId: gid })
      .then((d) => { if (d.claimed) { setList(d.configs || []); toast('Your guest configuration was saved to your studio.'); router.refresh(); } })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addToCart(c) {
    setBusyId(c._id);
    try {
      await post(`/api/account/watch-configs/${c._id}`, { action: 'addToCart', qty: 1 });
      toast(`${c.name || 'Your custom watch'} added to your bag.`);
      store?.refreshCart?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }
  async function remove(c) {
    if (!window.confirm(`Delete "${c.name || 'this configuration'}" from your studio?`)) return;
    setBusyId(c._id);
    try {
      await api(`/api/account/watch-configs/${c._id}`, { method: 'DELETE' });
      setList((s) => s.filter((x) => x._id !== c._id));
      toast('Configuration deleted.');
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }
  async function rename(c) {
    const name = nameDraft.trim();
    if (!name) { toast('Give your configuration a name.', 'error'); return; }
    setBusyId(c._id);
    try {
      await api(`/api/account/watch-configs/${c._id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
      setList((s) => s.map((x) => (x._id === c._id ? { ...x, name } : x)));
      setRenaming('');
      toast('Configuration renamed.');
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }

  if (!list.length) return (
    <div className="empty acct-reveal">
      <i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" />
      <p>No saved configurations yet. Compose a timepiece in the atelier and save it here to order whenever you are ready.</p>
      <a className="btn btn-gold" href="/build-your-watch">Build Your Watch</a>
    </div>
  );

  return (
    <div className="acct-studio-grid">
      {list.map((c) => {
        const busy = busyId === c._id;
        const dial = (c.parts || []).find((p) => p.group === 'dialColor' || p.group === 'dial');
        return (
          <article key={c._id} className="card acct-studio-card acct-reveal">
            <div className="dial" aria-hidden="true">
              <i className="fa-regular fa-clock" />
              <span>{dial ? dial.label : 'AUREVÉ Atelier'}</span>
            </div>
            <h2 style={{ margin: '0 0 .3rem', fontSize: '1.35rem' }}>{c.name || 'Custom AUREVÉ Watch'}</h2>
            <p className="acct-muted acct-small" style={{ margin: 0 }}>Saved {fmtDate(c.createdAt)}</p>
            <dl className="acct-spec">
              {(c.parts || []).map((p) => (
                <div key={p.group}>
                  <dt>{p.groupLabel}</dt>
                  <dd>{p.label}{p.priceDelta ? ` · +${fmtPKR(p.priceDelta)}` : ''}</dd>
                </div>
              ))}
            </dl>
            <p style={{ margin: '0 0 1.1rem' }}>
              <span className="price" style={{ fontSize: '1.35rem' }}>{fmtPKR(c.price)}</span>
              {c.savedPrice && c.savedPrice !== c.price
                ? <span className="acct-muted acct-small"> · atelier price updated since you saved it (was {fmtPKR(c.savedPrice)})</span>
                : <span className="acct-muted acct-small"> · made to order</span>}
            </p>
            <div className="acct-acts">
              <button type="button" className="btn btn-gold" disabled={busy} aria-busy={busy} onClick={() => addToCart(c)}>
                {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-bag-shopping" aria-hidden="true" />}
                {busy ? 'Working…' : 'Add to Bag'}
              </button>
              <a className="btn btn-ghost" href="/build-your-watch">Compose Another</a>
              <button type="button" className="btn btn-ghost" disabled={busy}
                onClick={() => { setRenaming(renaming === c._id ? '' : c._id); setNameDraft(c.name || ''); }}>
                <i className="fa-solid fa-pen" aria-hidden="true" /> Rename
              </button>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => remove(c)}
                aria-label={`Delete ${c.name || 'configuration'}`}>
                <i className="fa-regular fa-trash-can" aria-hidden="true" /> Delete
              </button>
            </div>
            {renaming === c._id ? (
              <form className="acct-rename" onSubmit={(e) => { e.preventDefault(); rename(c); }}>
                <input className="input" value={nameDraft} maxLength={80} autoFocus
                  aria-label="Configuration name" onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Name this configuration" />
                <button className="btn btn-gold" disabled={busy}>{busy ? 'Saving…' : 'Save Name'}</button>
              </form>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
