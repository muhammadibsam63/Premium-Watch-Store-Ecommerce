export default function Logo({ light = false, compact = false }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`} aria-label="AUREVÉ">
      <svg className="logo-mark" width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="22.4" stroke="#C9A85C" strokeWidth="1" opacity=".55" />
        <circle cx="24" cy="24" r="19.6" stroke="#C9A85C" strokeWidth=".7" opacity=".35" />
        <path d="M13.5 30.5 L17.2 17.5 L21.8 25 L24 14.5 L26.2 25 L30.8 17.5 L34.5 30.5 Z" fill="none" stroke="#C9A85C" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx="24" cy="11.2" r="1.7" fill="#E9DFC9" />
        <circle cx="17.2" cy="14.6" r="1.05" fill="#C9A85C" />
        <circle cx="30.8" cy="14.6" r="1.05" fill="#C9A85C" />
        <path d="M15.5 34.6 H32.5" stroke="#C9A85C" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M19 37.4 H29" stroke="#C9A85C" strokeWidth=".8" opacity=".6" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="logo-text">
          <span className="logo-word">AUREVÉ<sup className="logo-reg">®</sup></span>
          <span className="logo-sub">Timeless by Design</span>
        </span>
      )}
    </span>
  );
}
