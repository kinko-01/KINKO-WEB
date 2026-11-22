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
2. The Supabase Project URL, anon/public key and service-role key.
3. An OpenAI API key if you want the KINKO AI assistant to answer with AI. API usage may incur charges.
4. Access to the existing GitHub repository and Vercel project.
5. Product information: product names, categories, accurate prices, stock counts, descriptions and image URLs or photos.
6. Confirmed business contact details and the WhatsApp number that should receive customer enquiries.
7. A dedicated admin email address and a strong unique password. Do not send passwords or API keys in chat.

## Setup steps

### 1. Create the Supabase project

- Sign in to Supabase and create a project.
- Save the database password somewhere secure; it is not the same as the website admin password.
- Open Project Settings → API and copy the Project URL, anon/public key and service_role key.
- Keep the service_role key private. It must only be a Vercel server environment variable.

### 2. Create the database tables

- In Supabase, open SQL Editor → New query.
- Open `database/supabase-schema.sql` from this package, copy its full contents and run it.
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
- `SUPABASE_ANON_KEY` = Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` = Supabase service_role key (server only)
- `OPENAI_API_KEY` = OpenAI API key (optional, for AI chat)
- `OPENAI_MODEL` = `gpt-4o-mini` (optional; choose a model available to your API account)

Add the variables to Production and Preview environments as needed, then redeploy. Never add these values to `app.js`, `index.html`, GitHub source files or public screenshots.

### 5. Deploy the website

- Extract this ZIP.
- Upload/commit the package contents to the root of your existing `KINKO-WEB` GitHub repository, keeping the `api`, `admin` and `database` folders at the root.
- Commit and push to the branch connected to Vercel (usually `main`).
- Wait for the Vercel deployment to finish, then test the live website.

### 6. Test before announcing

- Submit a test service request and confirm a `KM-XXXXXXXX` reference appears.
- Open `/admin/`, sign in and confirm the request appears.
- Change its status and use the website tracking form with the same phone number.
- Add a test product and confirm it appears in the Marketplace section.
- Test the AI assistant only after setting `OPENAI_API_KEY`.
- Remove test records/products before launch if they are not real.

## API routes in this package

- `POST /api/requests` — save a new service request
- `POST /api/track` — look up a request using reference code + phone number
- `GET /api/products` — list active products
- `POST /api/auth-login` — administrator sign-in
- `GET /api/admin-data` — protected admin data
- `POST /api/admin-data` — protected product and status updates
- `POST /api/assistant` — KINKO AI assistant

## Security notes

- Never publish `SUPABASE_SERVICE_ROLE_KEY` or `OPENAI_API_KEY` in frontend code or GitHub.
- Use a unique admin password and enable Supabase email confirmation / MFA where available.
- Do not collect payment card details or payment PINs through website forms or WhatsApp.
- Keep customer phone numbers and request details private; do not export or share admin screenshots publicly.
- This package does not process online payments. Confirm payment arrangements directly through trusted business channels.
