const { createClient } = require('@supabase/supabase-js');

function getAdminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in your hosting environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function getPublicClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in your hosting environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// Normalise Nigerian phone numbers so 0916..., +234916... and 234916... all match.
function normalizePhone(value) {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('234') && d.length >= 13) d = '0' + d.slice(3);
  return d;
}

// Best-effort per-instance rate limiter (serverless instances do not share memory).
// For strong protection also enable Vercel Firewall rate limiting.
const buckets = new Map();
function rateLimit(req, res, name, max, windowMs) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const key = name + ':' + ip;
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  if (b.count > max) {
    res.setHeader('Retry-After', String(Math.ceil((b.reset - now) / 1000)));
    return false;
  }
  return true;
}

async function requireAdmin(req) {
  let supabase;
  try { supabase = getAdminClient(); }
  catch { return { error: 'The administrator service is not configured yet.', status: 503 }; }
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return { error: 'Please sign in as an administrator.', status: 401 };
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return { error: 'Your session is invalid or expired. Please sign in again.', status: 401 };
  const { data: profile, error: profileError } = await supabase
    .from('profiles').select('role, full_name').eq('id', userData.user.id).single();
  if (profileError || profile?.role !== 'admin') return { error: 'Administrator access is required.', status: 403 };
  return { supabase, user: userData.user, profile };
}

async function requireCustomer(req) {
  let supabase;
  try { supabase = getAdminClient(); }
  catch { return { error: 'The authentication service is not configured yet.', status: 503 }; }
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return { error: 'Please sign in or create a customer account before continuing.', status: 401 };
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { error: 'Your customer session is invalid or expired. Please sign in again.', status: 401 };
  return { supabase, user: data.user };
}

function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '));
  return res.status(405).json({ error: 'Method not allowed.' });
}

module.exports = { getAdminClient, getPublicClient, normalizePhone, rateLimit, requireAdmin, requireCustomer, methodNotAllowed };
