# KINKO MULTIBIZ — Phase 1 + Phase 2 foundation

This package extends the supplied KINKO MULTIBIZ static website with a Supabase-backed service-request workflow, product catalogue foundation, repair-request lookup and a protected admin dashboard.

## Included

- Responsive yellow / black website and existing brand assets
- Services and service coverage areas: Ado Ekiti, Iyin Ekiti and Akure
- Service request form that attempts to save a request and then opens WhatsApp
- Generated service reference codes and customer tracking lookup (reference + matching phone number)
- Public product catalogue endpoint
- Admin sign-in endpoint and protected dashboard
- Admin tools to publish/update products, update repair/service request status and update order status
- KINKO AI serverless endpoint; requires an OpenAI API key
- Supabase database schema in `database/supabase-schema.sql`

## Important: what is and is not live

This is an integration-ready code package, not a live connected production database. Supabase and OpenAI credentials must be configured before the database-backed features can work.

- The public product catalogue will be empty until products are added in the admin dashboard.
- The admin dashboard is at `/admin/`.
- Admin login requires a Supabase Auth user whose `profiles.role` is set to `admin`.
- Repair tracking only works for requests saved after the database is connected.
- Orders have a database table and admin status controls, but customer checkout/payment is not enabled in this release.
- Customer self-service registration, payment gateway, automated email/SMS/WhatsApp notifications, image uploads and multi-staff roles are later tasks.
- The service areas are not verified street addresses or confirmed walk-in branches.

## What you need

1. A Supabase account and a new project.
2. The Supabase Project URL, publishable key and secret key (server-side).
3. An OpenAI API key if you want the KINKO AI assistant to answer with AI. API usage may incur charges.
4. Access to the existing GitHub repository and Vercel project.
5. Product information: product names, categories, accurate prices, stock counts, descriptions and image URLs or photos.
6. Confirmed business contact details and the WhatsApp number that should receive customer enquiries.
7. A dedicated admin email address and a strong unique password. Do not send passwords or API keys in chat.

## Setup steps

### 1. Create the Supabase project

- Sign in to Supabase and create a project.
- Save the database password somewhere secure; it is not the same as the website admin password.
- In the project dashboard, open Settings → API Keys (or use the Connect dialog) and copy the Project URL and publishable key. Create/copy a secret key for server-side API routes. The secret key must never be exposed in browser code or GitHub.

### 2. Create the database tables

- In Supabase, open SQL Editor → New query.
- Open `database/supabase-schema.sql` from this package, copy its full contents and run it.
- If you already ran an older version of this file, running this one again is safe: it adds the new phone column, backfills it and removes the unsafe profile-update policy.
- Confirm that `profiles`, `products`, `service_requests`, `orders` and `enquiries` tables exist.

### 3. Create the admin login

- In Supabase, open Authentication → Users → Add user.
- Create the administrator using an email you control and a strong, unique password.
- Confirm the user has a row in `public.profiles` (the SQL trigger normally creates it).
- In SQL Editor, run this query after replacing the email with your actual admin email:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR-ADMIN-EMAIL@example.com');
```

- Check the row now has `role = admin`.
- Visit `https://YOUR-DOMAIN/admin/` and sign in.

### 4. Add Vercel environment variables

Open Vercel → your KINKO project → Settings → Environment Variables. Add:

- `SUPABASE_URL` = Supabase Project URL
- `SUPABASE_PUBLISHABLE_KEY` = Supabase publishable key
- `SUPABASE_SECRET_KEY` = Supabase secret key (server only)
- `OPENAI_API_KEY` = OpenAI API key (optional, for AI chat)
- `OPENAI_MODEL` = `gpt-4o-mini` (optional; choose a model available to your API account)

Add the variables to Production and Preview environments as needed, then redeploy. Never add these values to `app.js`, `index.html`, GitHub source files or public screenshots. The publishable key is designed for public clients, but this project currently uses it only on the server for admin sign-in; the secret key stays server-side.

### 5. Deploy the website

- Extract this ZIP.
- Upload/commit the package contents to the root of your existing `KINKO-WEB` GitHub repository, keeping the `api`, `admin` and `database` folders at the root.
- Commit and push to the branch connected to Vercel (usually `main`).
- Wait for the Vercel deployment to finish, then test the live website.

### 6. Test before announcing

- Submit a test service request and confirm a `KM-XXXXXXXXXXXX` reference appears.
- Open `/admin/`, sign in and confirm the request appears.
- Change its status and use the website tracking form with the same phone number.
- Add a test product and confirm it appears in the Marketplace section.
- Test the AI assistant only after setting `OPENAI_API_KEY`.
- Remove test records/products before launch if they are not real.

## Marketplace upgrade (new)

Re-run `database/supabase-schema.sql` once. It adds product brand/condition/photos, a testimonials table and a public `product-images` storage bucket (JPEG/PNG/WebP, 3 MB max).

- **Marketplace:** search, category chips, condition filter, sorting, product detail pop-ups with photo galleries, stock badges and shareable product links.
- **Enquiry basket:** customers add products and send one WhatsApp message; it is also saved under *Customer enquiries* in the admin dashboard. It is an enquiry, not a payment.
- **Sell / swap form:** saves a service request and opens WhatsApp with the phone details.
- **Admin:** upload product photos straight from a phone (resized in the browser), set brand and condition, delete products, update enquiry status, manage testimonials.
- **Testimonials:** only add real customer words, with permission. The section stays hidden until you publish at least one.
- **Extras:** floating chat button, installable app (manifest + service worker), SEO tags, `robots.txt`.
- After deploying on your real domain, edit `og:image` and the `logo`/`image` fields in the JSON-LD block of `index.html` to full URLs (e.g. `https://yourdomain.com/logo.png`) so link previews and search engines pick the logo up.
- Not included yet (need outside accounts): online payment (Paystack/Flutterwave), automatic WhatsApp/SMS notifications, customer accounts.

## API routes in this package

- `POST /api/requests` — save a new service request
- `POST /api/track` — look up a request using reference code + phone number
- `GET /api/products` — list active products
- `POST /api/auth-login` — administrator sign-in
- `GET /api/admin-data` — protected admin data
- `POST /api/admin-data` — protected product and status updates
- `POST /api/assistant` — KINKO AI assistant
- `POST /api/enquiries` — save a basket / product enquiry
- `GET /api/testimonials` — published testimonials

## Security notes

- In Supabase, turn off public sign-ups (Authentication → Sign In / Providers) unless you plan customer accounts.
- The code has a best-effort in-memory rate limiter; also enable Vercel Firewall rate limiting and set an OpenAI spend cap.

- Never publish `SUPABASE_SECRET_KEY`, legacy `SUPABASE_SERVICE_ROLE_KEY`, or `OPENAI_API_KEY` in frontend code or GitHub.
- Use a unique admin password and enable Supabase email confirmation / MFA where available.
- Do not collect payment card details or payment PINs through website forms or WhatsApp.
- Keep customer phone numbers and request details private; do not export or share admin screenshots publicly.
- This package does not process online payments. Confirm payment arrangements directly through trusted business channels.


## Render deployment (Web Service)

This package includes `server.js`, an Express entry point that serves the website and routes the existing `/api/*` endpoints. Deploy it as a **Web Service**, not a Static Site.

1. Push the contents of this package to your GitHub `phase2-upgrade` branch. Keep `server.js`, `package.json`, `api/`, `admin/`, and `database/` at the repository root.
2. In Render, create a **New + → Web Service** and connect the `kinko-01/KINKO-WEB` repository. Select `phase2-upgrade` for the first test deployment.
3. Set **Root Directory** to blank (repository root).
4. Set **Runtime** to Node.
5. Set **Build Command** to `npm install`.
6. Set **Start Command** to `npm start`.
7. Add environment variables in Render → your service → Environment: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `OPENAI_API_KEY` (AI key optional). `OPENAI_MODEL` is optional. Use the values from your own provider dashboards; never commit secret keys to GitHub.
8. Deploy, then test `/health`, the home page, booking, admin login, products, repair tracking, and AI chat.

The `SUPABASE_SECRET_KEY` must remain server-side. Do not put it in browser JavaScript or public environment variables. A successful Render deploy does not by itself prove that Supabase tables, RLS policies, admin user, or OpenAI billing are configured correctly; test those features individually.
