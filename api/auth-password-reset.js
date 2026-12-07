const { createClient } = require('@supabase/supabase-js');
const { getAdminClient, rateLimit } = require('./_lib/supabase');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!rateLimit(req, res, 'password-reset', 5, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  try {
    const { action, email, password, confirm_password } = req.body || {};
    if (action === 'request') {
      const mail = String(email || '').trim().toLowerCase();
      if (!mail) return res.status(400).json({ error: 'Enter your account email address.' });
      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
      const siteUrl = String(process.env.SITE_URL || process.env.APP_URL || '').replace(/\/$/, '');
      if (!url || !key || !siteUrl) return res.status(503).json({ error: 'Password reset is not configured. Check SUPABASE settings and SITE_URL.' });
      const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${siteUrl}/reset-password.html` });
      if (error) return res.status(400).json({ error: error.message });
      return res.status(200).json({ message: 'If an account exists for that email, a password reset link has been sent. Check your inbox.' });
    }
    if (action === 'update') {
      if (!password || !confirm_password) return res.status(400).json({ error: 'Enter and confirm your new password.' });
      if (String(password).length < 8) return res.status(400).json({ error: 'Your password must contain at least 8 characters.' });
      if (password !== confirm_password) return res.status(400).json({ error: 'Your passwords do not match.' });
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!token) return res.status(401).json({ error: 'Your reset link is missing or expired. Request a new one.' });
      const admin = getAdminClient();
      const { data, error: verifyError } = await admin.auth.getUser(token);
      if (verifyError || !data.user) return res.status(401).json({ error: 'Your reset link is invalid or expired. Request a new one.' });
      const { error } = await admin.auth.admin.updateUserById(data.user.id, { password });
      if (error) return res.status(400).json({ error: error.message || 'Unable to update your password.' });
      return res.status(200).json({ message: 'Your password has been updated. You can now sign in with your new password.' });
    }
    return res.status(400).json({ error: 'Unsupported password action.' });
  } catch (error) {
    console.error('Password reset error:', error && error.message ? error.message : error);
    return res.status(500).json({ error: 'Password reset could not be completed. Please try again.' });
  }
};
