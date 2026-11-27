const { getAdminClient, normalizePhone, rateLimit } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'track', 10, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
  try {
    const { reference, phone } = req.body || {};
    if (!reference || !phone) return res.status(400).json({ error: 'Enter your reference code and phone number.' });
    const supabase = getAdminClient();
    const { data, error } = await supabase.from('service_requests').select('reference_code,service_type,service_area,status,created_at,updated_at')
      .eq('reference_code', String(reference).trim().toUpperCase()).eq('customer_phone_normalized', normalizePhone(phone)).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'No matching request was found. Check the reference code and phone number.' });
    return res.status(200).json({ request: data });
  } catch {
    return res.status(500).json({ error: 'Tracking is temporarily unavailable.' });
  }
};
