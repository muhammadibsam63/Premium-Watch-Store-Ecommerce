'use client';
import { useState } from 'react';
const Fa = ({ c, s = 16 }) => <i className={c} aria-hidden="true" style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />;
const FAQS = [
  ['Is Cash on Delivery available?', 'Yes — COD is available across Pakistan. You pay when your insured parcel arrives. Standard shipping is PKR 2,500 and complimentary above PKR 300,000.'],
  ['How long does delivery take?', 'Orders are prepared within 1 working day and delivered in 2–5 working days nationwide. Express delivery (PKR 6,000) is available at checkout.'],
  ['What warranty do AUREVÉ watches carry?', 'Every watch carries a 2-year international warranty covering movement and manufacturing defects. Keep your warranty card and order number for claims.'],
  ['Can I return my watch?', 'Unworn pieces in original packaging may be returned within 14 days for a full refund. Custom Build Your Watch pieces are made to order and returnable only if faulty.'],
  ['How does Build Your Watch pricing work?', 'You compose model, case, dial, strap and movement; the price updates live and is confirmed server-side when added to your bag. Custom pieces are built to order by the atelier.'],
  ['Are limited editions really limited?', 'Yes. Limited references are produced in small numbered runs. When a reference sells out it is closed permanently and never restocked.'],
  ['How do I choose a case size?', '14–16cm wrists suit 32–38mm, 16–18cm suit 38–41mm, and 18cm+ suit 42–44mm. See our Size Guide or message us on WhatsApp for honest advice.'],
  ['How do I track my order?', 'Use the Track Order page with your order number and email, or sign in to your account for a live status timeline.'],
];
export default function FaqAccordion() {
  const [open, setOpen] = useState(0);
  return (
    <div className="lx-faq">
      {FAQS.map(([q, a], i) => (
        <div key={q} className={`lx-faq-item ${open === i ? 'open' : ''}`}>
          <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} aria-controls={`faq-panel-${i}`}>
            <span>{q}</span>
            <span className="plus" aria-hidden="true"><Fa c="fa-solid fa-plus" s={15} /></span>
          </button>
          <div className="lx-faq-body" id={`faq-panel-${i}`} role="region" aria-hidden={open !== i}>
            <div><p>{a}</p></div>
          </div>
        </div>
      ))}
    </div>
  );
}
