import Link from 'next/link';
import Logo from '@/components/Logo';
export default function NotFound() {
  return (
    <section className="section center container-narrow">
      <Logo />
      <p className="display" style={{ margin: '2rem 0 .6rem' }}>404</p>
      <h2>This Minute Does Not Exist</h2>
      <p className="muted" style={{ margin: '1rem 0 2rem' }}>The page you are looking for has slipped out of time. Return to the boutique.</p>
      <div className="flex gap wrap" style={{ justifyContent: 'center' }}>
        <Link className="btn btn-gold" href="/">Home</Link>
        <Link className="btn btn-ghost" href="/shop">Shop Watches</Link>
      </div>
    </section>
  );
}
