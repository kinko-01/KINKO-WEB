const { getPublicClient } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const supabase = getPublicClient();
    const { data, error } = await supabase.from('testimonials').select('id,customer_name,quote,service').eq('is_published', true).order('created_at', { ascending: false }).limit(12);
    if (error) throw error;
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({ testimonials: data || [] });
  } catch {
    return res.status(200).json({ testimonials: [] });
  }
};
