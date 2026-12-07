// Public Supabase Auth configuration. Only the publishable key is exposed; the secret key stays server-side.
module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !publishableKey) return res.status(503).json({ error: 'Google sign-in is not configured yet.' });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ supabaseUrl: url, publishableKey });
};
