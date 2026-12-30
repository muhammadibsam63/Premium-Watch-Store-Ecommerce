export default function Loading() {
  return (
    <section className="route-loading" aria-busy="true" aria-label="Loading">
      <div className="container-wide">
        <p className="sr-only" role="status">Loading AUREVÉ…</p>
        <div className="rl-rule" aria-hidden="true" />
        <div className="skeleton" style={{ height: 54, width: 'min(46%,420px)', marginBottom: '1.4rem' }} aria-hidden="true" />
        <div className="grid-4" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 380 }} />)}
        </div>
      </div>
    </section>
  );
}
