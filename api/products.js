const { getAdminClient } = require('./_lib/supabase');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase.from('products').select('id,name,category,description,price_ngn,image_url,stock_quantity').eq('is_active', true).order('created_at', { ascending: false }).limit(60);
    if (error) throw error;
    return res.status(200).json({ products: data || [] });
  } catch {
    return res.status(503).json({ products: [], error: 'Product catalogue is not configured yet.' });
  }
};
