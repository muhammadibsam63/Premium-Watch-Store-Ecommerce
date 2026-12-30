'use client';
import Link from 'next/link';
export default function ErrorPage({ reset }) {
  return (
    <section className="section center container-narrow">
      <span className="eyebrow">AUREVÉ</span>
      <h1 style={{ margin: '1.2rem 0' }}>A Momentary Pause</h1>
      <p className="muted">Something interrupted the movement. Please try again — your bag and account are safe.</p>
      <div className="flex gap wrap" style={{ justifyContent: 'center', marginTop: '2rem' }}>
        <button className="btn btn-gold" onClick={() => reset()}>Try Again</button>
        <Link className="btn btn-ghost" href="/">Home</Link>
      </div>
    </section>
  );
}
