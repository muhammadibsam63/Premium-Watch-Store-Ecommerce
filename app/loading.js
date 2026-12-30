export default function Loading() {
  return (
    <section className="section"><div className="container-wide">
      <div className="skeleton" style={{ height: 54, width: '46%', marginBottom: '1.4rem' }} />
      <div className="grid-4">{[0,1,2,3].map((i) => <div key={i} className="skeleton" style={{ height: 380 }} />)}</div>
    </div></section>
  );
}
