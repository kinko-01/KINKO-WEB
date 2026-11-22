const { createClient } = require('@supabase/supabase-js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) return res.status(401).json({ error: 'Unable to sign in. Check your details.' });
    const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: profile } = await admin.from('profiles').select('role,full_name').eq('id', data.user.id).single();
    if (profile?.role !== 'admin') return res.status(403).json({ error: 'This account is not authorised for the admin dashboard.' });
    return res.status(200).json({ access_token: data.session.access_token, expires_at: data.session.expires_at, name: profile.full_name || data.user.email });
  } catch (error) {
    return res.status(500).json({ error: 'Sign-in service is not configured yet.' });
  }
};
