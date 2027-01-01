# AUREVÉ WATCHES — Timeless By Design

Complete luxury watch e-commerce ecosystem: Emerald Royal storefront, Build Your Watch customizer,
cart/checkout with Cash on Delivery, customer accounts, full admin business control center,
MongoDB persistence, GSAP motion, PWA.

## Architecture
Two deployables, one MongoDB Atlas database (`aureve`):

- **Frontend — this folder (Next.js App Router, JavaScript, React):**
  storefront + customer account + admin UI, GSAP + ScrollTrigger motion,
  custom CSS design-token architecture, Lucide + Font Awesome. It holds
  no database credentials: browser calls go to
  `NEXT_PUBLIC_API_URL + /api/...` with `credentials: 'include'` and an
  `x-guest-id` header (stable localStorage guest id, `lib/api.js`);
  server components read the public catalogue through `lib/data.js`
  (`GET /api/public/*`) and the signed-in user through
  `lib/serverApi.js` (session cookie forwarded to `/api/auth/me`).
  CSV/JSON exports download through the same credentialed API client.
- **Backend — [`backend/`](backend/README.md) (Node.js + Express +
  Mongoose):** the REST API (`/api/*`, incl. `/api/public/*` for SSR),
  auth/session cookie, RBAC, email, payments and all MongoDB access.
  Deployed as its own Vercel project (root directory `backend/`).

## Run
```bash
# 1) API (terminal 1)
cd backend && npm install && cp .env.example .env   # MONGODB_URI, SESSION_SECRET, …
npm run dev                                          # http://localhost:4000

# 2) Frontend (terminal 2)
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:4000 for local dev
npm run dev                                          # http://localhost:3000
```
Production frontend env: `NEXT_PUBLIC_API_URL=https://aureve-api.vercel.app`
(default when unset; server components may override with `API_URL`).
The API must allow the storefront origin in CORS with credentials and
issue its session cookie for cross-domain use (handled backend-side).
Without `MONGODB_URI`, the backend boots a seeded ephemeral MongoDB for
local development; in production `MONGODB_URI` and `SESSION_SECRET` are
required on the backend project.

## Integrations (honest states)
- **Payments:** Cash on Delivery works end-to-end. Online payment activates only when
  `PAYMENT_PROVIDER_KEY`/`PAYMENT_WEBHOOK_SECRET` are configured; webhook signatures are verified
  and orders are never marked paid from the frontend.
- **Email:** Brevo HTTP API via `BREVO_API_KEY` (preferred) or Resend via `RESEND_API_KEY`,
  sender `EMAIL_FROM` (default `AUREVÉ <muhammadibsam63@gmail.com>`; the sender must be a
  verified sender/domain in the provider). Signup sends a 6-digit verification code
  (10-minute expiry, 5 attempts, 60-second resend cooldown) plus a secure link (60 minutes);
  unverified customers can browse/cart but checkout is blocked until verified. Password reset
  uses the same mailer. Without a provider key, codes/tokens are persisted and the UI honestly
  states email is not configured (nothing is fake-sent, codes are never exposed via API).
- **Images:** Cloudinary via `CLOUDINARY_*`; without it, admin media works by URL and upload
  returns a clear not-configured message.
- **Google login:** only rendered when configured.

## Admin
Sign in at `/admin/login` with the `ADMIN_EMAIL`/`ADMIN_PASSWORD` provisioned at first seed
(super admin). Staff roles: Admin, Product Manager, Order Manager, Customer Support —
permissions enforced server-side on every API route.

## Catalogue (81 references)
Original 18 references preserved exactly (slugs/SKUs/prices); 63 expansion
references (AUR-019–AUR-081) added 2026-12-30 across 7 collections (incl. new
**Nocturne Collection** and **Sovereign Series**) and 16 categories (incl. new
Dress Watches, Leather Strap, Stainless Steel, Gold-Tone; existing `sport` is
the Sports category). `ensureSeed()` inserts expansion records with
insert-only `$setOnInsert` upserts keyed by slug, so production Atlas gains
them on first boot after deploy with no manual step, re-runs never duplicate,
and admin edits are never overwritten (archive, don't delete, to retire a
reference permanently). Verify anytime with `node scripts/test-catalogue.mjs`.
Note: the Product schema has no tags/badges/spec-object field, so badges and
search tags are carried in `seoDescription` and specifications in the spec
fields + description. Expansion photography: one distinct unbranded Pexels
stock photo per product (free licence), cropped 800×920 in `public/images/`,
dial/case/strap colours matched to each record. Pexels photo IDs:
heritage-ivory-petite-34=32096486, argent-hunter-pocket-watch=34514709, aurore-mesh-blanc-36=1374128, open-heart-atelier-42=4484226, rosee-floral-34=9979886, gilded-roman-pocket-watch=11397574, verdant-sovereign-40=15266871, nocturne-matte-40=545066, skeleton-pocket-royale=325845, ivory-rosewood-38=5058216, noir-sovereign-chronograph=18047315, azure-mesh-atelier-40=3766112, teal-velocity-chronograph=8854209, obsidian-skeleton-chronograph=76880, eclipse-minimalist-38=28673901, argent-chain-pocket-watch=34514281, rose-aurore-bracelet-32=16840947, heritage-silver-bracelet-38=14509619, summit-diver-steel-42=30372909, cognac-heritage-39=4827742, emerald-nocturne-40=34341284, sapphire-sovereign-41=30509139, ivory-field-minimalist-39=9381693, angular-skeleton-steel-43=12915491, antique-arabic-pocket-watch=18506914, charcoal-minimalist-chronograph=13212338, sovereign-noir-chronograph-42=5350692, graphite-blazer-chronograph=8250133, classic-ivory-dress-40=7095762, ivory-cognac-minimalist-38=14525782, gilt-abyss-diver-42=28135838, slate-mesh-explorer-40=6166166, atelier-tan-39=4062533, rose-ivory-dress-37=13200266, bronze-nocturne-chronograph=13009437, midnight-mesh-minimalist-39=8421804, royal-sapphire-automatic-41=35164843, deep-teal-diver-42=25474485, peacock-guilloche-38=2962588, ivory-burgundy-heritage-38=34837833, regatta-diver-42=30508185, coastal-field-automatic-40=4484237, solar-orange-diver-43=15649360, blush-chronograph-36=14410757, rose-open-heart-mesh-35=20139605, octagonal-noir-rose-34=1453009, verdigris-skeleton-pocket-watch=4043640, engraved-argent-pocket-watch=316910, emerald-sovereign-41=17023270, onyx-chronograph-42=13570494, ivory-sovereign-chronograph-41=18370895, two-tone-sovereign-dress-40=31867039, regatta-sovereign-diver-42=27691956, roman-ivory-dress-39=5421271, gilt-skeleton-chronograph-43=9980869, petite-rectangular-gold-28=10557834, blush-ivory-minimalist-36=1228517, graphite-gold-chronograph-43=190819, rose-noir-chronograph-42=19810831, eclipse-chronograph-leather-41=3829442, bordeaux-noir-chronograph-40=14587329, triangular-argent-mesh-30=9979140, verdant-atelier-40=32612247.
