# AUREVÉ WATCHES — Timeless By Design

Complete luxury watch e-commerce ecosystem: Emerald Royal storefront, Build Your Watch customizer,
cart/checkout with Cash on Delivery, customer accounts, full admin business control center,
MongoDB persistence, GSAP motion, PWA.

## Stack
Next.js (App Router, JavaScript), React, Mongoose/MongoDB Atlas, GSAP + ScrollTrigger,
custom CSS design-token architecture, Lucide + Font Awesome.

## Run
```bash
npm install
cp .env.example .env.local   # set MONGODB_URI, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run dev
```
Without `MONGODB_URI` in local development, a persistent local MongoDB is used in `.aureve-db`
and the catalogue seeds automatically. In production `MONGODB_URI` and `SESSION_SECRET` are required.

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
