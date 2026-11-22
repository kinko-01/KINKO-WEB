const { requireAdmin } = require('./_lib/supabase');
module.exports = async (req, res) => {
  const auth = await requireAdmin(req);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });
  const { supabase } = auth;
  try {
    if (req.method === 'GET') {
      const [requests, products, orders, enquiries] = await Promise.all([
        supabase.from('service_requests').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('products').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(100)
      ]);
      const failed = [requests, products, orders, enquiries].find(x => x.error);
      if (failed) throw failed.error;
      return res.status(200).json({ requests: requests.data, products: products.data, orders: orders.data, enquiries: enquiries.data, admin: auth.profile.full_name });
    }
    if (req.method === 'POST') {
      const { action, record } = req.body || {};
      if (action === 'save_product') {
        const fields = { name: record?.name, category: record?.category || 'Accessories', description: record?.description || '', price_ngn: record?.price_ngn ? Number(record.price_ngn) : null, image_url: record?.image_url || '', stock_quantity: Math.max(0, Number(record?.stock_quantity || 0)), is_active: record?.is_active !== false };
        if (!fields.name || fields.name.length > 120 || (fields.price_ngn !== null && (!Number.isFinite(fields.price_ngn) || fields.price_ngn < 0))) return res.status(400).json({ error: 'Enter a valid product name and price.' });
        const query = record.id ? supabase.from('products').update(fields).eq('id', record.id) : supabase.from('products').insert(fields);
        const { error } = await query;
        if (error) throw error;
        return res.status(200).json({ success: true });
      }
      if (action === 'update_request') {
        const statuses = ['received','reviewing','in_progress','ready','completed','cancelled'];
        if (!record?.id || !statuses.includes(record.status)) return res.status(400).json({ error: 'Invalid request status.' });
        const { error } = await supabase.from('service_requests').update({ status: record.status, admin_note: String(record.admin_note || '').slice(0,1000), updated_at: new Date().toISOString() }).eq('id', record.id);
        if (error) throw error;
        return res.status(200).json({ success: true });
      }
      if (action === 'update_order') {
        const statuses = ['pending','confirmed','processing','ready','completed','cancelled'];
        if (!record?.id || !statuses.includes(record.status)) return res.status(400).json({ error: 'Invalid order status.' });
        const { error } = await supabase.from('orders').update({ status: record.status, updated_at: new Date().toISOString() }).eq('id', record.id);
        if (error) throw error;
        return res.status(200).json({ success: true });
      }
      return res.status(400).json({ error: 'Unknown admin action.' });
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    return res.status(500).json({ error: 'The dashboard could not complete that action. Check the database setup.' });
  }
};
