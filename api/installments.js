const { getAdminClient, normalizePhone, rateLimit } = require('./_lib/supabase');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed.' }); }
  if (!rateLimit(req, res, 'installment-request', 5, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  try {
    const supabase = getAdminClient();
    const orderCode = String(req.body?.order_code || '').trim().toUpperCase().slice(0, 40);
    const phone = String(req.body?.phone || '').trim().slice(0, 25);
    const count = Number(req.body?.installment_count);
    const deposit = Number(req.body?.deposit_ngn || 0);
    const note = String(req.body?.terms_note || '').trim().slice(0, 500);
    if (!/^KO-[A-Z0-9]{6,20}$/.test(orderCode) || !/^[+0-9()\s.-]{7,25}$/.test(phone) || !Number.isInteger(count) || count < 2 || count > 24 || !Number.isFinite(deposit) || deposit < 0) {
      return res.status(400).json({ error: 'Enter a valid order code, phone number, instalment count and deposit.' });
    }
    const { data: order, error: orderError } = await supabase.from('orders').select('id,order_code,customer_phone,customer_phone_normalized,total_ngn').eq('order_code', orderCode).maybeSingle();
    if (orderError) throw orderError;
    if (!order || normalizePhone(order.customer_phone_normalized || order.customer_phone) !== normalizePhone(phone)) return res.status(400).json({ error: 'The order code and phone number do not match our records.' });
    const total = Number(order.total_ngn);
    if (!Number.isFinite(total) || total <= 0 || deposit > total) return res.status(400).json({ error: 'The requested deposit must not exceed the order total.' });
    const { data: existing, error: existingError } = await supabase.from('installment_plans').select('id,status').eq('order_id', order.id).in('status', ['pending_review','approved','active']).limit(1);
    if (existingError) throw existingError;
    if (existing?.length) return res.status(409).json({ error: 'An instalment request already exists for this order. Please contact KINKO for an update.' });
    const { error } = await supabase.from('installment_plans').insert({
      order_id: order.id, plan_name: `${count} monthly instalments`, total_ngn: total,
      deposit_ngn: deposit, installment_count: count, interval_days: 30,
      status: 'pending_review', terms_note: note
    });
    if (error) throw error;
    return res.status(201).json({ success: true, message: 'Your request has been submitted for KINKO admin review. It is not approved until KINKO contacts you.' });
  } catch (error) {
    return res.status(500).json({ error: 'We could not submit your request right now. Please contact KINKO on WhatsApp.' });
  }
};
