export default function Loading() {
  return (
    <section className="lx-section tight" aria-live="polite" aria-label="Loading timepiece">
      <div className="container-wide">
        <div className="lx-pd-grid" style={{ marginTop: 0 }}>
          <div className="lx-skel" style={{ aspectRatio: '4/4.55', borderRadius: 'var(--radius-lg)' }} />
          <div style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
            <div className="lx-skel" style={{ height: 22, width: '42%' }} />
            <div className="lx-skel" style={{ height: 58, width: '88%' }} />
            <div className="lx-skel" style={{ height: 20, width: '55%' }} />
            <div className="lx-skel" style={{ height: 74 }} />
            <div className="lx-skel" style={{ height: 120 }} />
            <div className="lx-skel" style={{ height: 54, width: '70%' }} />
          </div>
        </div>
        <div className="lx-loading-note"><div className="lx-spinner" /><p>Opening the presentation case…</p></div>
      </div>
    </section>
  );
}
