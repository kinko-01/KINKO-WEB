const crypto = require('crypto');
const { getAdminClient, normalizePhone, rateLimit } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'warranty', 5, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many registration attempts. Please contact KINKO for help.' });
  try {
    const d = req.body || {};
    const fields = ['order_code','name','phone','product_name','purchase_date'];
    if (!fields.every(k => typeof d[k] === 'string' && d[k].trim())) return res.status(400).json({ error: 'Complete all required warranty details.' });
    if ([d.order_code,d.name,d.phone,d.product_name,d.serial_number || ''].some(x => String(x).length > 120) || !/^[+0-9()\s.-]{7,25}$/.test(d.phone.trim())) return res.status(400).json({ error: 'Please check your details and phone number.' });
    const months = Number(d.warranty_months);
    if (!Number.isInteger(months) || months < 1 || months > 36) return res.status(400).json({ error: 'Warranty duration must be between 1 and 36 months and confirmed by KINKO.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.purchase_date) || Number.isNaN(Date.parse(d.purchase_date))) return res.status(400).json({ error: 'Enter a valid purchase date.' });
    const supabase = getAdminClient();
    // A valid order reference and matching phone are required to prevent unrelated warranty claims.
    const phone = normalizePhone(d.phone);
    const { data: order, error: orderError } = await supabase.from('orders').select('order_code,customer_phone,customer_phone_normalized,status')
      .eq('order_code', d.order_code.trim().toUpperCase()).maybeSingle();
    if (orderError) throw orderError;
    if (!order || (order.customer_phone_normalized || normalizePhone(order.customer_phone)) !== phone || order.status === 'cancelled') return res.status(403).json({ error: 'We could not verify that order. Check the order code and phone number with KINKO.' });
    const expires = new Date(d.purchase_date + 'T00:00:00Z'); expires.setUTCMonth(expires.getUTCMonth() + months);
    const warrantyCode = 'KW-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const { error } = await supabase.from('warranty_registrations').insert({
      warranty_code: warrantyCode, order_code: d.order_code.trim().toUpperCase(), customer_name: d.name.trim(), customer_phone: d.phone.trim(),
      customer_phone_normalized: phone, product_name: d.product_name.trim(), serial_number: String(d.serial_number || '').trim(),
      purchase_date: d.purchase_date, warranty_months: months, expires_at: expires.toISOString().slice(0,10)
    });
    if (error) { if (error.code === '23505') return res.status(409).json({ error: 'This product appears to be registered already. Contact KINKO if you need help.' }); throw error; }
    return res.status(201).json({ success: true, warranty_code: warrantyCode, expires_at: expires.toISOString().slice(0,10) });
  } catch { return res.status(503).json({ error: 'Warranty registration is unavailable. Please contact KINKO on WhatsApp.' }); }
};
