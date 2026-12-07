const { getAdminClient, normalizePhone, rateLimit, requireCustomer } = require('./_lib/supabase');
const crypto = require('crypto');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'requests', 5, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Please wait a few minutes or use WhatsApp.' });
  try {
    const auth = await requireCustomer(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    const { name, phone, service, location, details } = req.body || {};
    if (![name, phone, service, location].every(v => typeof v === 'string' && v.trim())) return res.status(400).json({ error: 'Please complete your name, phone, service and service area.' });
    if (name.length > 80 || phone.length > 25 || service.length > 100 || location.length > 80 || (details != null && (typeof details !== 'string' || details.length > 700))) return res.status(400).json({ error: 'One or more fields are too long or invalid.' });
    if (!/^[+0-9()\s.-]{7,25}$/.test(phone.trim())) return res.status(400).json({ error: 'Please enter a valid phone number.' });
    const allowedServices = ['Mobile Phone Repair', 'Phone Sales / Swap / Buying', 'Decluttering', 'Programming / Web Development', 'Graphic Design', 'Accessories / Other'];
    if (!allowedServices.includes(service.trim())) return res.status(400).json({ error: 'Please choose a valid service.' });
    const allowedAreas = ['Ekiti State', 'FUTA Community, Akure, Ondo State'];
    if (!allowedAreas.includes(location)) return res.status(400).json({ error: 'Please choose a listed service area.' });
    if (normalizePhone(phone).length < 7) return res.status(400).json({ error: 'Please enter a valid phone number.' });
    const reference = 'KM-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    const supabase = getAdminClient();
    const { error } = await supabase.from('service_requests').insert({
      reference_code: reference, customer_id: auth.user.id, customer_name: name.trim(), customer_phone: phone.trim(), customer_phone_normalized: normalizePhone(phone),
      service_type: service.trim(), service_area: location, details: (typeof details === 'string' ? details : '').trim()
    });
    if (error) throw error;
    return res.status(201).json({ success: true, reference_code: reference, message: 'Your request has been recorded. KINKO will contact you to confirm the next steps.' });
  } catch (error) {
    return res.status(500).json({ error: 'We could not save your request. Please use WhatsApp to contact KINKO.' });
  }
};
