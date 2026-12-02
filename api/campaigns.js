const { getPublicClient } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const supabase = getPublicClient();
    const { data, error } = await supabase.from('promo_campaigns').select('id,title,message,code,starts_at,ends_at').eq('is_active', true).order('created_at', { ascending: false }).limit(5);
    if (error) throw error;
    const now = Date.now();
    return res.status(200).json({ campaigns: (data || []).filter(c => !c.ends_at || new Date(c.ends_at).getTime() >= now) });
  } catch { return res.status(200).json({ campaigns: [] }); }
};
