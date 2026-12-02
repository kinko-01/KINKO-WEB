# KINKO MULTIBIZ — Staff Quick Guide

## 1. Sign in safely
- Open `https://YOUR-DOMAIN/admin/`.
- Sign in only with an account that has the Supabase `profiles.role` set to `admin`.
- Do not share the admin password, session token, Supabase secret key or OpenAI key.
- Sign out when finished, especially on a shared computer.

## 2. Manage the product catalogue
- Use **Add / update product** to enter the product name, category, brand, condition, price, stock and description.
- Upload clear product photos. The first photo is the cover.
- Untick **Visible in public catalogue** to hide an item without deleting it.
- Keep stock and prices updated. Customers are told to confirm availability before payment.

## 3. Manage enquiries and service requests
- Review new enquiries and change their status when a staff member follows up.
- Review service requests and update the service status only when the work has genuinely reached that stage.
- Do not put private customer details into public campaign messages or testimonials.

## 4. Create and track an order
- Create an order only after the customer has confirmed the items, total and service area.
- Enter the customer's correct phone number and a clear item summary.
- Give the customer the generated `KO-...` order code. They can use it with the same phone number in **Customer hub → Track an order**.
- The order record is not proof of payment. Confirm payment separately through the business's approved payment channel.

## 5. Delivery updates
- Create a delivery record after creating the matching order.
- The order code and phone number must match the existing order.
- Give the customer the generated delivery code and tell them to use the same phone number in **Track a delivery**.
- Update the delivery status and note when there is a real change. Only add a carrier tracking URL supplied by the delivery provider.

## 6. Warranty registration
- A customer needs a valid order code and the phone number recorded on that order.
- Warranty duration must match the warranty actually offered and stated on the customer's receipt. Do not promise a warranty that has not been approved.
- The customer should keep the generated `KW-...` registration reference and original receipt.

## 7. Promotions
- Create a campaign with a short title, accurate offer details and optional code.
- Set the start/end dates and tick **Publish campaign** only while the offer is valid.
- Remove or deactivate expired offers promptly. Do not publish misleading discounts or terms.

## 8. Payments and instalments
- This release does not accept online card payments or automatically collect instalments.
- Do not ask customers to submit card numbers, PINs, passwords or OTPs through the website, chat or WhatsApp.
- Buy Now, Pay Later is not offered. Instalment requests must be reviewed by an administrator in `/admin/`. Approve only after confirming the order, deposit, number of instalments and agreed terms with the customer. Approval does not collect money or activate automatic payments.

## 9. Customer privacy
- Use customer information only to fulfil their request or order.
- Never post customer phone numbers, order records, warranty details or admin screenshots publicly.
- Escalate suspicious activity or unexpected payment messages to the business owner.
