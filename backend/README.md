# AUREVÉ® Backend — Node.js + Express + MongoDB

Standalone REST API server for **AUREVÉ WATCHES**, built with **Node.js,
Express and Mongoose**. It runs against the **same MongoDB Atlas database**
(`aureve`) and the same collections as the Next.js storefront, so both
backends share one source of truth — products, users, orders and refunds
created through either one are visible in the other.

The live storefront keeps using its built-in Next.js API routes (same-origin
cookies); this Express server is the separate backend for mobile apps,
Postman, integrations, and local development.

## Run locally

```bash
cd backend
npm install
cp .env.example .env   # fill in MONGODB_URI, SESSION_SECRET, BREVO_API_KEY
npm run dev            # http://localhost:4000  (auto-restart on change)
# or: npm start
```

With **no `MONGODB_URI`** set, the server boots an ephemeral in-memory
MongoDB seeded with the real 81-product catalogue — zero setup for exploring
the API (data does not persist; local development only).

Health check: `GET http://localhost:4000/api/health`
→ `{ ok, brand, db, dbMode: "atlas" | "ephemeral-fallback", products: 81 }`

Tests: `npm test` (ephemeral DB, captured mail, 37 checks).

## Structure

```
backend/
├── server.js              # long-running entry (local / VPS / Render)
├── api/index.js           # Vercel serverless entry
├── vercel.json            # rewrites everything to the Express app
├── .env.example           # env names only — real values never committed
├── tests/smoke.mjs
└── src/
    ├── app.js             # Express app: helmet, CORS, rate limits, routes
    ├── config/
    │   ├── env.js         # environment access
    │   └── db.js          # Mongoose connection (Atlas / ephemeral dev)
    ├── models/index.js    # Mongoose schemas (same collections as storefront)
    ├── routes/            # auth · products · catalog · commerce · admin
    ├── controllers/       # auth · product · commerce · admin
    ├── middleware/        # auth+RBAC · error · rate-limit · zod validation
    ├── services/          # verification, commerce, refunds, mailer, seed
    └── utils/             # permissions matrix, email validation, helpers
```

## Authentication & session compatibility

Deliberately compatible with the storefront: same `aureve_session` cookie,
same HS256 JWT claims `{ sub, role, email, tv }` signed with the same
`SESSION_SECRET`, same bcrypt password hashes. A session issued by either
backend is accepted by the other (cookie or `Authorization: Bearer <token>`).
Password reset/change bumps `tokenVersion`, invalidating sessions on both.

Signup uses the pending-registration workflow: the email is validated
(format → typo → disposable → DNS MX), a pending account is created, and the
verification UI state is returned **only after Brevo accepts the mail** — if
delivery fails the pending record is deleted and signup returns an honest
error. Pending accounts cannot log in or check out until the 6-digit code
(10 min, 5 attempts) or single-use link (60 min) activates them.

## API

Base path `/api`. Guest cart/wishlist: send `x-guest-id: <any stable id>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | DB mode + published product count |
| POST | `/auth/signup` (`/auth/register`) | — | Pending registration + verification email |
| POST | `/auth/verify` | — | 6-digit code or link token → activates + session |
| POST | `/auth/resend-verify` | — | Enumeration-safe resend |
| POST | `/auth/login` | — | Session cookie (pending/suspended/locked gates) |
| POST | `/auth/logout` | — | Clear session |
| GET | `/auth/me` | user | Current user |
| POST | `/auth/forgot` | — | Enumeration-safe reset email |
| POST | `/auth/reset` | — | Single-use token, invalidates all sessions |
| GET | `/products` | — | Filters: category, collection, gender, movement, material, strap, dial, min/maxPrice, availability, featured/bestseller/newArrival/limited, search, sort, page, limit |
| GET | `/products/:slug` | — | Detail + related |
| GET | `/search?q=` | — | Product search |
| GET | `/categories` · `/collections` · `/collections/:slug` | — | Catalogue taxonomy |
| GET/POST | `/cart` | user/guest | Actions: add, update, remove, saveForLater, moveToCart, coupon, clearCoupon (prices re-computed from DB) |
| GET/POST | `/wishlist` | user/guest | List / toggle by slug |
| POST | `/checkout` | user/guest | COD order, atomic stock decrement, verified-email gate |
| GET | `/orders/track?orderNumber=&email=` | — | Public tracking (no internal notes) |
| GET | `/orders/mine` | user | Own orders |
| GET/POST | `/reviews` | — / user | Approved reviews / submit (moderation, verified-purchase flag) |
| POST/GET | `/newsletter` | — | Subscribe (real-email validation) / unsubscribe |
| POST | `/contact` | — | Contact/support message |
| GET | `/admin/dashboard` | staff `dashboard` | Revenue, orders, customers, products, low stock, recents |
| GET | `/admin/users?search=&status=&verified=` | staff `users` | Customers + order/spend totals (no hashes) |
| GET | `/admin/users/:id` | staff `users` | Detail + orders + login activity |
| POST | `/admin/users/:id/actions` | staff, tiered | `suspend` (kills sessions), `reactivate`, `delete` (anonymize, orders kept), `mark_verified`, `note` |
| GET/POST | `/admin/products` | staff `products` | List (search/filter) / create |
| PATCH/DELETE | `/admin/products/:id` | staff `products` | Update / delete |
| POST | `/admin/products/:id/duplicate` | staff `products` | Duplicate as draft |
| GET/PATCH | `/admin/orders` · `/admin/orders/:id` | staff `orders` | List / status transitions (cancel restores stock) |
| GET/POST/PATCH | `/admin/refunds` · `/admin/refunds/:id` | staff `refunds` | Manual-payout refund records, balance-validated |

Staff roles: `super_admin`, `admin`, `manager`, `product_manager`,
`order_manager`, `support` — permission matrix enforced server-side on every
admin route (`src/utils/utils.js`, same as the storefront).

## Security

Helmet headers · CORS restricted to the storefront + localhost (credentials
only for those origins) · rate limiting (general/auth/write tiers) · zod
input validation · bcrypt (cost 12) · hashed verification/reset tokens ·
no secrets, codes or password hashes in responses or logs · prices, stock
and refund amounts always validated server-side.

## Environment

See `.env.example`. Required in production: `MONGODB_URI`,
`SESSION_SECRET` (must match the storefront), `BREVO_API_KEY`,
`EMAIL_FROM`, `FRONTEND_URL`. Secrets live only in `.env` locally and in
Vercel project env in production — never in Git.

## Deploy

Vercel (separate project, root directory `backend/`): the Express app runs
as one serverless function via `api/index.js` + `vercel.json`. Set the env
vars above on that project. Any Node host also works: `npm start` with
`PORT` set (Render, Railway, VPS).

## Frontend connection

The storefront currently calls its own Next.js `/api/*` (same-origin).
To point a client at this server instead, set its API base URL to this
server's origin and send credentials (`credentials: 'include'`) plus
`x-guest-id` for guest cart/wishlist — endpoint paths and response shapes
match the storefront API.
