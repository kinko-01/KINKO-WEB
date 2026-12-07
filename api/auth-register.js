const { createClient } = require('@supabase/supabase-js');
const { rateLimit } = require('./_lib/supabase');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'customer-register', 5, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many registration attempts. Please try again later.' });
  try {
    const { full_name, email, phone = '', password, confirm_password } = req.body || {};
    const name = String(full_name || '').trim();
    const mail = String(email || '').trim().toLowerCase();
    if (!name || !mail || !password || !confirm_password) return res.status(400).json({ error: 'Complete all required fields.' });
    if (name.length > 100 || mail.length > 254) return res.status(400).json({ error: 'Please check your name and email address.' });
    if (String(password).length < 8) return res.status(400).json({ error: 'Your password must contain at least 8 characters.' });
    if (password !== confirm_password) return res.status(400).json({ error: 'Your passwords do not match.' });
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!url || !key) return res.status(503).json({ error: 'Customer registration is not configured yet.' });
    const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const siteUrl = String(process.env.SITE_URL || process.env.APP_URL || '').replace(/\/$/, '');
    const options = { data: { full_name: name, phone: String(phone || '').trim() } };
    if (siteUrl) options.emailRedirectTo = siteUrl;
    const { data, error } = await supabase.auth.signUp({ email: mail, password, options });
    if (error) return res.status(400).json({ error: error.message || 'Unable to create your account.' });
    return res.status(201).json({ message: data.session ? 'Your account has been created. You can now sign in.' : 'Registration received. Please check your email and confirm your address before signing in.' });
  } catch (error) {
    console.error('Customer registration error:', error && error.message ? error.message : error);
    return res.status(500).json({ error: 'We could not complete registration. Please try again.' });
  }
};
