const { getAdminClient, normalizePhone, rateLimit } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'delivery', 8, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many tracking attempts. Please try again later.' });
  try {
    const { code, phone } = req.body || {};
    if (typeof code !== 'string' || typeof phone !== 'string' || !code.trim() || !phone.trim()) return res.status(400).json({ error: 'Enter your delivery code and phone number.' });
    if (!/^[+0-9()\s.-]{7,25}$/.test(phone.trim())) return res.status(400).json({ error: 'Enter a valid phone number.' });
    const supabase = getAdminClient();
    const { data, error } = await supabase.from('deliveries').select('delivery_code,order_code,carrier,status,tracking_url,delivery_note,estimated_delivery,updated_at')
      .eq('delivery_code', code.trim().toUpperCase()).eq('customer_phone_normalized', normalizePhone(phone)).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'No delivery matched those details. Check the code and phone number.' });
    return res.status(200).json({ delivery: data });
  } catch { return res.status(503).json({ error: 'Delivery tracking is not configured yet.' }); }
};
