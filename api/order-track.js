const { getAdminClient, normalizePhone, rateLimit } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'order-track', 8, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  try {
    const { code, phone } = req.body || {};
    if (typeof code !== 'string' || typeof phone !== 'string' || !code.trim() || !phone.trim()) return res.status(400).json({ error: 'Enter your order code and phone number.' });
    const supabase = getAdminClient();
    const { data, error } = await supabase.from('orders').select('order_code,items,total_ngn,service_area,status,payment_status,created_at,updated_at')
      .eq('order_code', code.trim().toUpperCase()).eq('customer_phone_normalized', normalizePhone(phone)).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'No order matched those details. Check your order code and phone number.' });
    return res.status(200).json({ order: data });
  } catch { return res.status(503).json({ error: 'Order tracking is temporarily unavailable.' }); }
};
