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
      const [requests, products, orders, enquiries, testimonials, campaigns, deliveries, installments] = await Promise.all([q('service_requests'), q('products'), q('orders'), q('enquiries'), q('testimonials'), q('promo_campaigns'), q('deliveries'), q('installment_plans')]);
      const failed = [requests, products, orders, enquiries, testimonials, campaigns, deliveries, installments].find(x => x.error);
      if (failed) throw failed.error;
      return res.status(200).json({ requests: requests.data, products: products.data, orders: orders.data, enquiries: enquiries.data, testimonials: testimonials.data, campaigns: campaigns.data, deliveries: deliveries.data, installments: installments.data, admin: auth.profile.full_name });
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

    if (action === 'create_order') {
      const name = str(record?.customer_name, 80), phone = str(record?.customer_phone, 25), area = str(record?.service_area, 80);
      const total = Number(record?.total_ngn);
      const allowedAreas = ['Ado Ekiti','Iyin Ekiti','Akure','Not sure / Please advise'];
      const itemsText = str(record?.items_text, 1500);
      if (!name || !phone || !area || !allowedAreas.includes(area) || !Number.isFinite(total) || total < 0 || !itemsText || !/^[+0-9()\s.-]{7,25}$/.test(phone)) return res.status(400).json({ error: 'Enter valid customer details, service area, item summary and order total.' });
      const digits = phone.replace(/\D/g, '');
      const normalized = digits.startsWith('234') && digits.length >= 13 ? '0' + digits.slice(3) : digits;
      const orderCode = 'KO-' + crypto.randomBytes(5).toString('hex').toUpperCase();
      const { error } = await supabase.from('orders').insert({ order_code: orderCode, customer_name: name, customer_phone: phone, customer_phone_normalized: normalized, items: [{ description: itemsText }], total_ngn: total, service_area: area, status: 'pending', customer_note: str(record?.customer_note, 500), payment_status: 'unpaid', balance_due_ngn: total });
      if (error) throw error;
      return res.status(201).json({ success: true, order_code: orderCode });
    }

    if (action === 'update_order') {
      const statuses = ['pending', 'confirmed', 'processing', 'ready', 'completed', 'cancelled'];
      if (!needId() || !statuses.includes(record.status)) return res.status(400).json({ error: 'Invalid order status.' });
      const { data, error } = await supabase.from('orders').update({ status: record.status, updated_at: new Date().toISOString() }).eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Order');
      return res.status(200).json({ success: true });
    }

    if (action === 'review_installment') {
      const statuses = ['approved', 'declined'];
      if (!needId() || !statuses.includes(record.status)) return res.status(400).json({ error: 'Choose approve or decline for this instalment request.' });
      const { data, error } = await supabase.from('installment_plans').update({ status: record.status, updated_at: new Date().toISOString() }).eq('id', record.id).eq('status', 'pending_review').select('id');
      if (error) throw error;
      if (!data || !data.length) return res.status(409).json({ error: 'This request is no longer awaiting review. Refresh the dashboard.' });
      return res.status(200).json({ success: true });
    }

    if (action === 'update_enquiry') {
      if (!needId() || !['new', 'contacted', 'closed'].includes(record.status)) return res.status(400).json({ error: 'Invalid enquiry status.' });
      const { data, error } = await supabase.from('enquiries').update({ status: record.status }).eq('id', record.id).select('id');
      if (error) throw error;
      if (!data || !data.length) return notFound('Enquiry');
      return res.status(200).json({ success: true });
    }


    if (action === 'save_campaign') {
      const fields = {
        title: str(record?.title, 100), message: str(record?.message, 500), code: str(record?.code, 40),
        starts_at: record?.starts_at ? new Date(record.starts_at).toISOString() : null,
        ends_at: record?.ends_at ? new Date(record.ends_at).toISOString() : null,
        is_active: record?.is_active === true, updated_at: new Date().toISOString()
      };
      if (!fields.title || !fields.message || (fields.starts_at && fields.ends_at && new Date(fields.ends_at) <= new Date(fields.starts_at))) return res.status(400).json({ error: 'Enter a title, message and valid campaign dates.' });
      if (record.id) {
        if (!needId()) return res.status(400).json({ error: 'Invalid campaign.' });
        const { data, error } = await supabase.from('promo_campaigns').update(fields).eq('id', record.id).select('id');
        if (error) throw error; if (!data?.length) return notFound('Campaign');
      } else { const { error } = await supabase.from('promo_campaigns').insert(fields); if (error) throw error; }
      return res.status(200).json({ success: true });
    }

    if (action === 'delete_campaign') {
      if (!needId()) return res.status(400).json({ error: 'Invalid campaign.' });
      const { data, error } = await supabase.from('promo_campaigns').delete().eq('id', record.id).select('id');
      if (error) throw error; if (!data?.length) return notFound('Campaign');
      return res.status(200).json({ success: true });
    }

    if (action === 'save_delivery') {
      const code = str(record?.delivery_code, 40).toUpperCase();
      const orderCode = str(record?.order_code, 40).toUpperCase();
      const phone = str(record?.customer_phone, 25);
      const allowed = ['processing','dispatched','in_transit','out_for_delivery','delivered','delivery_issue'];
      if (!code || !orderCode || !phone || !allowed.includes(record?.status) || !/^[+0-9()\s.-]{7,25}$/.test(phone)) return res.status(400).json({ error: 'Enter a delivery code, order code, valid phone number and status.' });
      const digits = phone.replace(/\D/g, '');
      const normalized = digits.startsWith('234') && digits.length >= 13 ? '0' + digits.slice(3) : digits;
      const { data: order, error: orderError } = await supabase.from('orders').select('order_code,customer_phone,customer_phone_normalized').eq('order_code', orderCode).maybeSingle();
      if (orderError) throw orderError;
      const orderDigits = String(order?.customer_phone_normalized || order?.customer_phone || '').replace(/\D/g, '');
      const orderPhone = orderDigits.startsWith('234') && orderDigits.length >= 13 ? '0' + orderDigits.slice(3) : orderDigits;
      if (!order || orderPhone !== normalized) return res.status(400).json({ error: 'Order code and customer phone must match an existing order.' });
      const trackingUrl = str(record?.tracking_url, 500);
      if (trackingUrl && !/^https:\/\//i.test(trackingUrl)) return res.status(400).json({ error: 'Carrier tracking links must use HTTPS.' });
      const fields = { delivery_code: code, order_code: orderCode, customer_name: str(record?.customer_name, 80), customer_phone: phone, customer_phone_normalized: normalized, carrier: str(record?.carrier, 80) || 'KINKO delivery', status: record.status, tracking_url: trackingUrl, delivery_note: str(record?.delivery_note, 500), estimated_delivery: record?.estimated_delivery || null, updated_at: new Date().toISOString() };
      if (record.id) {
        if (!needId()) return res.status(400).json({ error: 'Invalid delivery.' });
        const { data, error } = await supabase.from('deliveries').update(fields).eq('id', record.id).select('id');
        if (error) throw error; if (!data?.length) return notFound('Delivery');
      } else { const { error } = await supabase.from('deliveries').insert(fields); if (error) throw error; }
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
