'use client';
import { fmtPKR } from '@/lib/utils.js';
import { StatusBadge } from '@/components/checkout/ui.js';
import { VerifiedBadge, ResendVerifyButton } from '@/components/VerifyActions.js';
import OrderSteps from '@/components/account/OrderSteps.js';
import ProductMiniCard from '@/components/account/ProductMiniCard.js';
import {
  api, useAccountData, AccountState, asList, optional, fmtDate, titleCase, paymentState,
  recommendedFrom, collectionsWithCounts, buildActivity,
  ACTIVE_ORDER_STATUSES, COMPLETED_ORDER_STATUSES,
} from '@/components/account/clientAccount.js';

function greeting() {
  const hour = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Karachi' }));
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}


export default function AccountOverviewClient() {
  const { loading, error, data, retry } = useAccountData(async () => {
    const [profile, ordersD, wishlistD, notifsD, addressesD, productsD, collectionsD, reviewsD, supportD, configsD] = await Promise.all([
      api('/api/account/profile'),
      api('/api/account/orders'),
      optional(api('/api/wishlist'), { products: [] }),
      optional(api('/api/account/notifications'), { notifications: [] }),
      optional(api('/api/account/addresses'), { addresses: [] }),
      optional(api('/api/public/products?limit=500'), { products: [] }),
      optional(api('/api/public/collections'), { collections: [] }),
      optional(api('/api/account/reviews'), { reviews: [] }),
      optional(api('/api/account/support'), { tickets: [] }),
      optional(api('/api/account/watch-configs'), { configs: [] }),
    ]);
    const user = profile.user;
    const orders = asList(ordersD, 'orders');
    const wishlistProducts = asList(wishlistD, 'products');
    const notifications = asList(notifsD, 'notifications');
    const products = asList(productsD, 'products');
    return {
      user, orders, wishlistProducts,
      unread: notifications.filter((n) => !n.read).length,
      recentNotifs: notifications,
      addressCount: asList(addressesD, 'addresses').length,
      recs: recommendedFrom(products, orders, wishlistProducts, 4),
      collections: collectionsWithCounts(asList(collectionsD, 'collections'), products, 3),
      activity: buildActivity(user, {
        orders, notifs: notifications,
        reviews: asList(reviewsD, 'reviews'),
        tickets: asList(supportD, 'tickets'),
        configs: asList(configsD, 'configs'),
      }, 7),
    };
  });
  if (loading || error || !data) return <AccountState loading={loading} error={error} retry={retry} />;
  const { user, orders, wishlistProducts, unread, recentNotifs, addressCount, recs, collections, activity } = data;
  const active = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
  const completed = orders.filter((o) => COMPLETED_ORDER_STATUSES.includes(o.status));
  const spent = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status))
    .reduce((s, o) => s + (o.total || 0), 0);
  const tracking = active[0] || null;
  const recent = orders.slice(0, 4);
  const notifs = recentNotifs.slice(0, 4);
  const verified = !!user?.emailVerified;
  const accountStatus = user?.status === 'suspended' ? 'Suspended' : 'Active';
  const stats = [
    ['fa-solid fa-box-open', 'Total orders', orders.length, '/account/orders'],
    ['fa-solid fa-truck-fast', 'Active orders', active.length, '/account/track-order'],
    ['fa-solid fa-circle-check', 'Completed orders', completed.length, '/account/orders'],
    ['fa-regular fa-heart', 'Wishlist pieces', wishlistProducts.length, '/account/wishlist'],
  ];
  const actions = [
    ['/shop', 'fa-solid fa-bag-shopping', 'Continue Shopping', 'Explore the Emerald Royal collection.'],
    ['/build-your-watch', 'fa-solid fa-screwdriver-wrench', 'Build Your Watch', 'Compose a timepiece of your own.'],
    ['/account/track-order', 'fa-solid fa-truck-fast', 'Order Tracking', 'Follow your delivery timeline.'],
    ['/account/support', 'fa-regular fa-life-ring', 'Support Center', 'Our atelier team is here to help.'],
  ];
  const initial = (user.name || 'A').trim().charAt(0).toUpperCase() || 'A';
  return (
    <div>
      <section className="acct-hero acct-reveal">
        <p className="eyebrow">Overview</p>
        <h1>{greeting()}, <em>{user.name?.split(' ')[0]}</em></h1>
        <p className="meta">
          Member since {fmtDate(user.createdAt)} · {user.email} · Account {accountStatus.toLowerCase()}
        </p>
        <VerifiedBadge verified={verified} />
        {verified && user.emailVerifiedAt
          ? <span style={{ marginLeft: 8, fontSize: 13, color: 'rgba(234,226,210,.75)' }}>since {fmtDate(user.emailVerifiedAt)}</span> : null}
        {!verified ? (
          <div className="acct-verify-cta">
            <p><strong>Verify your email</strong> — enter the 6-digit code we sent to <strong>{user.email}</strong> to confirm your address and unlock checkout.</p>
            <a className="btn btn-gold" href="/verify-email">Enter Verification Code</a>
            <ResendVerifyButton className="btn btn-light" label="Resend Code" />
          </div>
        ) : null}
      </section>

      <div className="acct-stats">
        {stats.map(([icon, label, value, href]) => (
          <a key={label} href={href} className="acct-stat acct-reveal" aria-label={`${label}: ${value}`}>
            <i className={icon} aria-hidden="true" />
            <div className="sv" data-count={value}>{value}</div>
            <div className="sl">{label}</div>
          </a>
        ))}
      </div>

      <div className="acct-grid-2">
        <section className="card acct-track-widget acct-reveal">
          <div className="acct-card-head">
            <h2>Order tracking</h2>
            <a href="/account/track-order" className="gold-link">Track orders</a>
          </div>
          {tracking ? (
            <>
              <div className="tw-head">
                <b>{tracking.orderNumber}</b>
                <StatusBadge status={tracking.status} />
              </div>
              <OrderSteps order={tracking} />
              <p className="acct-muted acct-small" style={{ margin: '.7rem 0 0' }}>
                {(tracking.items || []).map((i) => i.name).filter(Boolean).join(', ')}
                {tracking.trackingNumber
                  ? <> · Tracking <strong>{tracking.trackingNumber}</strong>{tracking.courier ? ` via ${tracking.courier}` : ''}</>
                  : ' · Tracking number appears once it ships'}
                {' · '}{paymentState(tracking).label}
              </p>
            </>
          ) : (
            <p className="acct-muted" style={{ margin: 0 }}>
              No orders in flight. {orders.length
                ? <>Your latest order is <a className="gold-link" href={`/account/orders/${orders[0]._id}`}>{orders[0].orderNumber}</a> ({titleCase(orders[0].status)}).</>
                : <>When you place an order, its live delivery timeline appears here.</>}
            </p>
          )}
        </section>

        <section className="card acct-reveal">
          <div className="acct-card-head">
            <h2>Profile summary</h2>
            <a href="/account/profile" className="gold-link">My Profile</a>
          </div>
          <div className="acct-profile-summary">
            {user.avatarUrl
              ? <img className="acct-avatar" src={user.avatarUrl} alt="" />
              : <div className="acct-monogram" aria-hidden="true">{initial}</div>}
            <div className="who">
              <b>{user.name}</b>
              <span>{user.email}</span>
              <span style={{ display: 'block' }}>{user.phone || 'No phone added'} · {addresses} saved address{addresses === 1 ? '' : 'es'}</span>
            </div>
            <VerifiedBadge verified={verified} />
          </div>
          <dl className="acct-info" style={{ marginTop: '1.2rem' }}>
            <div><dt>Account status</dt><dd>{accountStatus}</dd></div>
            <div><dt>Email</dt><dd>{verified ? 'Verified' : 'Not verified'}</dd></div>
            <div><dt>Total spent</dt><dd>{fmtPKR(spent)}</dd></div>
            <div><dt>Unread notifications</dt><dd>{unread}</dd></div>
          </dl>
        </section>

        <section className="card acct-reveal">
          <div className="acct-card-head">
            <h2>Recent purchases</h2>
            <a href="/account/orders" className="gold-link">My Orders</a>
          </div>
          {recent.length ? recent.map((o) => {
            const first = (o.items || [])[0] || {};
            return (
              <div key={o._id} className="acct-row">
                {first.image
                  ? <img className="acct-thumb" style={{ width: 52, height: 52 }} src={first.image} alt={first.name || ''} loading="lazy" />
                  : <span className="acct-thumb acct-thumb-fallback" style={{ width: 52, height: 52 }} aria-hidden="true"><i className="fa-regular fa-clock" /></span>}
                <span className="grow">
                  <a className="num" href={`/account/orders/${o._id}`}>{o.orderNumber}</a>
                  <span className="sub">{first.name || 'AUREVÉ order'} · {fmtDate(o.createdAt)}</span>
                </span>
                <StatusBadge status={o.status} />
                <span className="price">{fmtPKR(o.total)}</span>
              </div>
            );
          }) : <p className="acct-muted" style={{ margin: 0 }}>No purchases yet. <a href="/shop" className="gold-link">Explore the collection</a>.</p>}
        </section>

        <section className="card acct-reveal">
          <div className="acct-card-head">
            <h2>Notifications</h2>
            <a href="/account/notifications" className="gold-link">View all</a>
          </div>
          {notifs.length ? notifs.map((n) => (
            <div key={n._id} className="acct-notif" style={{ opacity: n.read ? 0.75 : 1 }}>
              <strong>{n.title}</strong>
              {!n.read ? <span className="badge badge-gold" style={{ marginLeft: 8 }}>New</span> : null}
              <p>{n.body} · {fmtDate(n.createdAt)}</p>
            </div>
          )) : <p className="acct-muted" style={{ margin: 0 }}>Nothing new. Order, payment and shipping updates will appear here.</p>}
        </section>
      </div>

      {recs.length ? (
        <section className="acct-section">
          <div className="acct-card-head acct-reveal">
            <h2 style={{ fontFamily: 'var(--font-head)', color: 'var(--forest)', fontSize: '1.5rem', margin: 0 }}>Recommended for you</h2>
            <a href="/shop" className="gold-link">Shop all watches</a>
          </div>
          <div className="acct-rec-grid">
            {recs.map((p) => <ProductMiniCard key={p.slug} product={p} />)}
          </div>
        </section>
      ) : null}

      {collections.length ? (
        <section className="acct-section">
          <div className="acct-card-head acct-reveal">
            <h2 style={{ fontFamily: 'var(--font-head)', color: 'var(--forest)', fontSize: '1.5rem', margin: 0 }}>Recommended collections</h2>
            <a href="/collections" className="gold-link">All collections</a>
          </div>
          <div className="acct-coll-grid">
            {collections.map((c) => (
              <a key={c.slug} href={`/collections/${c.slug}`} className="acct-coll-card acct-reveal"
                aria-label={`Explore ${c.name}, ${c.pieceCount} pieces`}>
                {c.image ? <img src={c.image} alt="" loading="lazy" /> : null}
                <span className="tx">
                  <span className="cnt">{c.pieceCount} piece{c.pieceCount === 1 ? '' : 's'}</span>
                  <b>{c.name}</b>
                  {c.tagline || c.description ? <span>{c.tagline || c.description}</span> : null}
                </span>
              </a>
            ))}
          </div>
        </section>
      ) : null}

      <section className="card acct-section acct-reveal">
        <div className="acct-card-head">
          <h2>Account activity</h2>
          <a href="/account/notifications" className="gold-link">Notifications</a>
        </div>
        {activity.length ? (
          <ul className="acct-activity">
            {activity.map((e, i) => (
              <li key={i}>
                <span className="ic" aria-hidden="true"><i className={e.icon} /></span>
                <span className="tx">
                  <b>{e.href ? <a href={e.href} style={{ color: 'inherit' }}>{e.title}</a> : e.title}</b>
                  {e.body ? <span>{e.body}</span> : null}
                </span>
                <time>{fmtDate(e.at)}</time>
              </li>
            ))}
          </ul>
        ) : <p className="acct-muted" style={{ margin: 0 }}>Your account activity will appear here.</p>}
      </section>

      <div className="acct-actions">
        {actions.map(([href, icon, title, sub]) => (
          <a key={href} href={href} className="acct-action acct-reveal">
            <i className={icon} aria-hidden="true" />
            <b>{title}</b>
            <span>{sub}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
