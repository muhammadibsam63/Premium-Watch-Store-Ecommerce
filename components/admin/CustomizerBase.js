'use client';
import { useState } from 'react';
import { api, act, Field } from './ui';
import { fmtPKR } from '@/lib/utils';

export default function CustomizerBase({ basePrice }) {
  const [price, setPrice] = useState(basePrice ?? 240000);
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    await act(setBusy, () => api('/api/admin/settings', {
      method: 'PATCH', body: { key: 'customizer', value: { basePrice: Number(price), enabled: true } },
    }), `Customizer base price set to ${fmtPKR(Number(price))}`);
  }
  return (
    <form className="card" onSubmit={save} style={{ marginBottom: 18 }}>
      <h3 style={{ marginTop: 0 }}>Base price</h3>
      <p className="muted">Every custom build starts at this price; option price deltas are added on top. Currently {fmtPKR(Number(price) || 0)}.</p>
      <div className="flex gap" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <Field label="Base price (PKR)">
          <input className="input" type="number" min="0" required value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-gold" disabled={busy} style={{ marginBottom: 14 }}>{busy ? 'Saving…' : 'Save base price'}</button>
      </div>
    </form>
  );
}
