/* Route loading: soft skeleton cards that mirror the real card geometry
   (aspect-ratio media + content lines) instead of fixed-height blocks,
   so the layout does not jump when the catalogue arrives. */
export default function Loading() {
  return (
    <section className="route-loading" aria-busy="true" aria-label="Loading">
      <div className="container-wide">
        <p className="sr-only" role="status">Loading AUREVÉ…</p>
        <div className="rl-rule" aria-hidden="true" />
        <div className="skeleton rl-title" aria-hidden="true" />
        <div className="rl-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rl-card">
              <div className="skeleton rl-media" />
              <div className="rl-lines">
                <span className="skeleton rl-line rl-line-micro" />
                <span className="skeleton rl-line" />
                <span className="skeleton rl-line rl-line-short" />
                <span className="skeleton rl-line rl-line-price" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
