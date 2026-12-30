'use client';

export default function AccountError({ error, reset }) {
  return (
    <div className="card acct-error-card acct-reveal" role="alert">
      <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
      <h2 style={{ margin: '0 0 .6rem', fontSize: '1.5rem' }}>Something interrupted the atelier</h2>
      <p className="acct-muted">
        This section could not be loaded. Your account and orders are safe — please try again.
      </p>
      <div className="acct-acts" style={{ justifyContent: 'center', marginTop: '1.1rem' }}>
        <button type="button" className="btn btn-gold" onClick={() => reset()}>Try Again</button>
        <a className="btn btn-ghost" href="/account">Back to Overview</a>
        <a className="btn btn-ghost" href="/account/support">Support Center</a>
      </div>
    </div>
  );
}
