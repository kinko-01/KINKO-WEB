const { getPublicClient } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const supabase = getPublicClient();
    const { data, error } = await supabase.from('products').select('id,name,brand,category,condition,description,price_ngn,image_url,images,stock_quantity,created_at').eq('is_active', true).order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({ products: data || [] });
  } catch {
    return res.status(503).json({ products: [], error: 'Product catalogue is not configured yet.' });
  }
};
