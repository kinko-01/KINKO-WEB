const { getAdminClient } = require('./_lib/supabase');
const crypto = require('crypto');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const { name, phone, service, location, details } = req.body || {};
    if (![name, phone, service, location].every(v => typeof v === 'string' && v.trim())) return res.status(400).json({ error: 'Please complete your name, phone, service and service area.' });
    if (name.length > 80 || phone.length > 25 || service.length > 100 || location.length > 80 || (details || '').length > 1000) return res.status(400).json({ error: 'One or more fields are too long.' });
    const allowedAreas = ['Ado Ekiti', 'Iyin Ekiti', 'Akure', 'Not sure / Please advise'];
    if (!allowedAreas.includes(location)) return res.status(400).json({ error: 'Please choose a listed service area.' });
    const reference = 'KM-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const supabase = getAdminClient();
    const { error } = await supabase.from('service_requests').insert({
      reference_code: reference, customer_name: name.trim(), customer_phone: phone.trim(),
      service_type: service.trim(), service_area: location, details: (details || '').trim()
    });
    if (error) throw error;
    return res.status(201).json({ success: true, reference_code: reference, message: 'Your request has been recorded. KINKO will contact you to confirm the next steps.' });
  } catch (error) {
    return res.status(500).json({ error: 'We could not save your request. Please use WhatsApp to contact KINKO.' });
  }
};
