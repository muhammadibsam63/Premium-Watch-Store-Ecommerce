export default function Loading() {
  return (
    <section className="lx-section tight" aria-live="polite" aria-label="Loading timepieces">
      <div className="container-wide">
        <div className="lx-loading-note" style={{ paddingTop: 0 }}>
          <div className="lx-spinner" /><p>Preparing the boutique…</p>
        </div>
        <div className="lx-skel-grid" style={{ marginTop: '1.6rem' }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="lx-skel-card">
              <div className="media lx-skel" />
              <div className="lines"><i className="lx-skel short" /><i className="lx-skel" /><i className="lx-skel short" /></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
