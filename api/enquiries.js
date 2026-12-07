const { getAdminClient, normalizePhone, rateLimit, requireCustomer } = require('./_lib/supabase');
// Saves a customer enquiry (e.g. a basket of products) so the team can follow up from the admin dashboard.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'enquiries', 6, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many enquiries. Please wait a few minutes or use WhatsApp.' });
  try {
    const auth = await requireCustomer(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    const { name, phone, subject, message } = req.body || {};
    if (![name, phone, message].every(v => typeof v === 'string' && v.trim())) return res.status(400).json({ error: 'Please enter your name, phone number and message.' });
    if (name.length > 80 || phone.length > 25 || message.length > 2000 || (subject != null && (typeof subject !== 'string' || subject.length > 120))) return res.status(400).json({ error: 'One or more fields are too long.' });
    if (!/^[+0-9()\s.-]{7,25}$/.test(phone.trim()) || normalizePhone(phone).length < 7) return res.status(400).json({ error: 'Please enter a valid phone number.' });
    const supabase = getAdminClient();
    const { error } = await supabase.from('enquiries').insert({ customer_id: auth.user.id, customer_name: name.trim(), customer_phone: phone.trim(), subject: (subject || 'Product enquiry').trim(), message: message.trim() });
    if (error) throw error;
    return res.status(201).json({ success: true });
  } catch {
    return res.status(500).json({ error: 'We could not save your enquiry. Please use WhatsApp.' });
  }
};
