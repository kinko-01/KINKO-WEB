const crypto = require('crypto');
const { requireAdmin } = require('./_lib/supabase');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONDITIONS = ['New', 'Fairly used', 'UK used', 'Refurbished'];
const BUCKET = 'product-images';
const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed.' });
  const auth = await requireAdmin(req);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });
  const { supabase } = auth;
  try {
    if (req.method === 'GET') {
      const q = t => supabase.from(t).select('*').order('created_at', { ascending: false }).limit(100);
      const [requests, products, orders, enquiries, testimonials] = await Promise.all([q('service_requests'), q('products'), q('orders'), q('enquiries'), q('testimonials')]);
      const failed = [requests, products, orders, enquiries, testimonials].find(x => x.error);
      if (failed) throw failed.error;
      return res.status(200).json({ requests: requests.data, products: products.data, orders: orders.data, enquiries: enquiries.data, testimonials: testimonials.data, admin: auth.profile.full_name });
    }

    const { action, record } = req.body || {};
    const needId = () => (record && UUID.test(String(record.id || '')));
    const notFound = (what) => res.status(404).json({ error: what + ' not found.' });

    if (action === 'upload_url') {
      const ext = MIME_EXT[record?.content_type];
      if (!ext) return res.status(400).json({ error: 'Use a JPEG, PNG or WebP image.' });
      const path = `products/${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
      return res.status(200).json({ signed_url: data.signedUrl, path, public_url: pub.publicUrl });
    }

    if (action === 'save_product') {
      const priceInput = record?.price_ngn;
      let images = Array.isArray(record?.images) ? record.images.map(u => str(u, 500)).filter(Boolean) : [];
      if (!images.length && str(record?.image_url, 500)) images = [str(record.image_url, 500)];
      const fields = {
        name: str(record?.name, 121),
        brand: str(record?.brand, 61),
        category: str(record?.category, 61) || 'Accessories',
        condition: CONDITIONS.includes(record?.condition) ? record.condition : 'New',
        description: str(record?.description, 1501),
        price_ngn: priceInput === '' || priceInput == null ? null : Number(priceInput),
        images,
        image_url: images[0] || '',
        stock_quantity: Number(record?.stock_quantity ?? 0),
        is_active: record?.is_active !== false,
        updated_at: new Date().toISOString()
      };
      const bad = !fields.name || fields.name.length > 120 || fields.brand.length > 60 || fields.category.length > 60 || fields.description.length > 1500
        || (fields.price_ngn !== null && (!Number.isFinite(fields.price_ngn) || fields.price_ngn < 0))
        || !Number.isInteger(fields.stock_quantity) || fields.stock_quantity < 0
        || images.length > 8 || images.some(u => !/^https:\/\//i.test(u));
      if (bad) return res.status(400).json({ error: 'Enter valid product details, price, stock quantity and HTTPS image URLs (max 8 images).' });
      if (record.id) {
        if (!needId()) return res.status(400).json({ error: 'Invalid product.' });
        const { data, error } = await supabase.from('products').update(fields).eq('id', record.id).select('id');
        if (error) throw error;
        if (!data || !data.length) return notFound('Product');
      } else {
        const { error } = await supabase.from('products').insert(fields);
        if (error) throw error;
      }
      return res.status(200).json({ success: true });
    }

    if (action === 'delete_product') {
      if (!needId()) return res.status(400).json({ error: 'Invalid product.' });
      const { data, error } = await supabase.from('products').delete().eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Product');
      return res.status(200).json({ success: true });
    }

    if (action === 'update_request') {
      const statuses = ['received', 'reviewing', 'in_progress', 'ready', 'completed', 'cancelled'];
      if (!needId() || !statuses.includes(record.status)) return res.status(400).json({ error: 'Invalid request status.' });
      const { data, error } = await supabase.from('service_requests').update({ status: record.status, admin_note: String(record.admin_note || '').slice(0, 1000), updated_at: new Date().toISOString() }).eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Request');
      return res.status(200).json({ success: true });
    }

    if (action === 'update_order') {
      const statuses = ['pending', 'confirmed', 'processing', 'ready', 'completed', 'cancelled'];
      if (!needId() || !statuses.includes(record.status)) return res.status(400).json({ error: 'Invalid order status.' });
      const { data, error } = await supabase.from('orders').update({ status: record.status, updated_at: new Date().toISOString() }).eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Order');
      return res.status(200).json({ success: true });
    }

    if (action === 'update_enquiry') {
      if (!needId() || !['new', 'contacted', 'closed'].includes(record.status)) return res.status(400).json({ error: 'Invalid enquiry status.' });
      const { data, error } = await supabase.from('enquiries').update({ status: record.status }).eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Enquiry');
      return res.status(200).json({ success: true });
    }

    if (action === 'save_testimonial') {
      const fields = { customer_name: str(record?.customer_name, 81), quote: str(record?.quote, 501), service: str(record?.service, 101), is_published: record?.is_published !== false };
      if (!fields.customer_name || !fields.quote || fields.customer_name.length > 80 || fields.quote.length > 500 || fields.service.length > 100) return res.status(400).json({ error: 'Enter the customer name and their words (max 500 characters).' });
      if (record.id) {
        if (!needId()) return res.status(400).json({ error: 'Invalid testimonial.' });
        const { data, error } = await supabase.from('testimonials').update(fields).eq('id', record.id).select('id');
        if (error) throw error;
        if (!data || !data.length) return notFound('Testimonial');
      } else {
        const { error } = await supabase.from('testimonials').insert(fields);
        if (error) throw error;
      }
      return res.status(200).json({ success: true });
    }

    if (action === 'delete_testimonial') {
      if (!needId()) return res.status(400).json({ error: 'Invalid testimonial.' });
      const { data, error } = await supabase.from('testimonials').delete().eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Testimonial');
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unknown admin action.' });
  } catch (error) {
    return res.status(500).json({ error: 'The dashboard could not complete that action. Check the database setup.' });
  }
};
