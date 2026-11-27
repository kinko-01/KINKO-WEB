# KINKO MULTIBIZ Phase 2 review notes

## Changes in this reviewed package
- Booking now opens the WhatsApp URL directly during the submit click instead of opening a blank tab and waiting for a database request. A visible WhatsApp link is added if the browser blocks the new tab.
- Booking API validates service, service area, phone format and details type/length before writing to Supabase.
- Supabase server routes accept the current `SUPABASE_SECRET_KEY` and legacy `SUPABASE_SERVICE_ROLE_KEY` names. Admin login accepts `SUPABASE_PUBLISHABLE_KEY` and legacy `SUPABASE_ANON_KEY`.
- Admin API product input validates price, stock, text lengths and HTTPS image URLs.
- Supabase admin auth returns a controlled configuration error when the server key is missing.
- KINKO AI request has a 15-second timeout.
- `.env.example` and deployment guide use the current Supabase publishable/secret key names.

## Validation performed
- ZIP integrity check.
- JavaScript syntax checks for all browser and server JavaScript files.
- Static review of the HTML-to-JavaScript form IDs, API route names, service choices, service areas and SQL table names.

## Limitations / tests still required on the live Vercel preview
A static source review cannot prove that external credentials, Supabase project settings, OpenAI billing/model access, WhatsApp app handling, or Vercel deployment settings work in the user's account. Test these on the Preview deployment before merging to `main`:
1. Submit a booking and confirm WhatsApp opens with the prefilled message. The customer must still press Send in WhatsApp.
2. Confirm a `KM-...` reference is shown and the row appears in `service_requests` and `/admin/`.
3. Sign in to `/admin/`, update a request, and verify tracking with the same phone number.
4. Add a test product and confirm it appears in the public catalogue.
5. Ask KINKO AI a basic business question and confirm it responds.

## Production hardening still recommended
- Add rate limiting / bot protection to public booking and AI endpoints to reduce spam and unexpected API costs.
- Set a usage budget/alert for the OpenAI API project.
- Use a dedicated Supabase secret key for this website backend, keep it only in Vercel, and rotate it if it is ever exposed.
- Do not merge the preview branch into `main` until the live tests above pass.

## Fixes applied after review
- Schema: removed client-side profile update (role self-escalation); added normalised phone column + backfill.
- Tracking matches phone numbers regardless of 0 / +234 / 234 format.
- KINKO AI prompt updated: tracking form and catalogue now exist.
- Best-effort rate limits on requests, tracking, login and AI; reference codes lengthened to 12 hex chars.
- /api/products uses the publishable key and is cached briefly.
- Admin updates return 404 for unknown ids and set products.updated_at.
Re-run database/supabase-schema.sql in Supabase before deploying this version.

## Marketplace upgrade tests (add to the preview checklist)
6. In /admin/, upload 2 photos to a product, save, and confirm they show on the public site and in the product pop-up.
7. Add a product to the basket, send it, confirm WhatsApp opens and the enquiry appears in the admin Customer enquiries list.
8. Submit the Sell / Swap form and confirm the request appears in the admin with a KM- reference.
9. Publish one real testimonial and confirm the section appears.
