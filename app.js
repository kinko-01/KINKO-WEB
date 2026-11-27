const OWNER = "2349165630643";
const $ = (id) => document.getElementById(id);

$("year").textContent = new Date().getFullYear();

const menuToggle = $("menuToggle");
const navLinks = $("navLinks");
menuToggle.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
});
navLinks.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  navLinks.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
}));

$("bookForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  const data = Object.fromEntries(new FormData(form));
  const status = $("bookMsg");
  const message = [
    "*KINKO MULTIBIZ — SERVICE ENQUIRY*",
    "Reference: To be confirmed by KINKO",
    `Name: ${data.name}`,
    `Phone: ${data.phone}`,
    `Service: ${data.service}`,
    `Preferred service area: ${data.location}`,
    `Details: ${data.details || "Not provided"}`,
    "",
    "Please confirm the next steps. Thank you."
  ].join("\n");
  const whatsappUrl = `https://wa.me/${OWNER}?text=${encodeURIComponent(message)}`;

  // Navigate directly to WhatsApp synchronously within the submit gesture.
  // This avoids browsers blocking a popup opened only after an awaited API call.
  const whatsappWindow = window.open(whatsappUrl, "_blank");
  if (whatsappWindow) whatsappWindow.opener = null;
  const popupBlocked = !whatsappWindow;
  status.textContent = popupBlocked
    ? "Your browser blocked the WhatsApp tab. Use the link below to send your enquiry."
    : "WhatsApp opened in a new tab. Saving your request…";

  try {
    const response = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Database request could not be saved.");
    status.textContent = popupBlocked
      ? `Request recorded. Reference: ${result.reference_code}. `
      : `Request recorded successfully. Reference: ${result.reference_code}. Please send the prepared WhatsApp message.`;
  } catch (error) {
    status.textContent = "WhatsApp is ready. The request could not be saved online, so please send your enquiry directly.";
  }
  if (popupBlocked) {
    const link = document.createElement("a");
    link.href = whatsappUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open WhatsApp to send your enquiry";
    link.className = "whatsapp-fallback-link";
    status.append(link);
  }
});

document.querySelectorAll("[data-service]").forEach(link => link.addEventListener("click", () => {
  $("serviceSelect").value = link.dataset.service;
}));
document.querySelectorAll("[data-location]").forEach(link => link.addEventListener("click", () => {
  $("locationSelect").value = link.dataset.location;
}));

// KINKO AI chat interface. The API key is kept on the server, never in this file.
const panel = $("aiPanel");
const launcher = $("aiLauncher");
function setChatOpen(open) {
  panel.classList.toggle("open", open);
  panel.setAttribute("aria-hidden", String(!open));
  if (open) $("aiInput").focus();
}
launcher.addEventListener("click", () => setChatOpen(!panel.classList.contains("open")));
$("aiClose").addEventListener("click", () => setChatOpen(false));

function addBubble(text, role) {
  const bubble = document.createElement("div");
  bubble.className = `ai-bubble ${role}`;
  bubble.textContent = text;
  $("aiMessages").appendChild(bubble);
  $("aiMessages").scrollTop = $("aiMessages").scrollHeight;
  return bubble;
}
async function askAssistant(message) {
  addBubble(message, "user");
  const pending = addBubble("KINKO AI is thinking…", "assistant");
  try {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({message})
    });
    const result = await response.json().catch(() => ({}));
    pending.textContent = result.reply || "Sorry, the assistant is temporarily unavailable. Please contact KINKO on WhatsApp.";
  } catch {
    pending.textContent = "I couldn't connect just now. Please contact KINKO on WhatsApp: +234 916 563 0643.";
  }
}
$("aiForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("aiInput");
  const message = input.value.trim();
  if (!message) return;
  input.value = "";
  await askAssistant(message);
});
document.querySelectorAll(".ai-suggestions button").forEach(button => {
  button.addEventListener("click", () => askAssistant(button.textContent.trim()));
});


// ---------- Helpers ----------
function escapeHTML(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttribute(value='') { return escapeHTML(value).replace(/`/g, '&#96;'); }
const naira = n => '₦' + Number(n).toLocaleString('en-NG');
const safeStore = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};
// Open WhatsApp synchronously inside the click/submit gesture so browsers do not block it.
function openWhatsApp(url) {
  const w = window.open(url, "_blank");
  if (w) w.opener = null;
  return !!w;
}
function fallbackLink(host, url, text) {
  const link = document.createElement("a");
  link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
  link.textContent = text; link.className = "whatsapp-fallback-link";
  host.append(" ", link);
}
async function postJSON(url, body) {
  const response = await fetch(url, { method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

// ---------- Marketplace ----------
const PAGE_SIZE = 12;
const market = { all: [], category: "", q: "", condition: "", sort: "new", shown: PAGE_SIZE };
const productImages = p => (Array.isArray(p.images) && p.images.length ? p.images : (p.image_url ? [p.image_url] : []));
const stockOf = p => Number(p.stock_quantity) || 0;
const isNewProduct = p => p.created_at && Date.now() - new Date(p.created_at).getTime() < 7 * 864e5;

function badgeFor(p) {
  if (stockOf(p) <= 0) return '<span class="badge badge-sold">Sold out</span>';
  if (stockOf(p) <= 3) return `<span class="badge badge-low">Only ${stockOf(p)} left</span>`;
  if (isNewProduct(p)) return '<span class="badge badge-new">New arrival</span>';
  return '';
}
function productCard(p) {
  const imgs = productImages(p);
  const image = imgs.length ? `<img src="${escapeAttribute(imgs[0])}" alt="${escapeAttribute(p.name)}" loading="lazy">` : '<div class="product-placeholder">KINKO MULTIBIZ</div>';
  const price = p.price_ngn == null ? '<span class="price-enquire">Price on enquiry</span>' : naira(p.price_ngn);
  const sold = stockOf(p) <= 0;
  return `<article class="product-card${sold ? ' is-sold' : ''}" data-id="${escapeAttribute(p.id)}">
    <button class="product-open" type="button" data-open="${escapeAttribute(p.id)}" aria-label="View ${escapeAttribute(p.name)}">
      <div class="product-media">${image}${badgeFor(p)}<span class="cond-tag">${escapeHTML(p.condition || 'New')}</span></div>
    </button>
    <div class="product-card-body">
      <small>${escapeHTML(p.brand ? p.brand + ' · ' : '')}${escapeHTML(p.category)}</small>
      <h3>${escapeHTML(p.name)}</h3>
      <div class="product-price">${price}</div>
      <div class="product-actions">
        <button class="mini-btn" type="button" data-open="${escapeAttribute(p.id)}">Details</button>
        <button class="mini-btn" type="button" data-wish="${escapeAttribute(p.id)}" aria-label="Save ${escapeAttribute(p.name)} to wishlist">♡ Save</button>
        <button class="mini-btn mini-primary" type="button" data-add="${escapeAttribute(p.id)}" ${sold ? 'disabled' : ''}>${sold ? 'Sold out' : 'Add to basket'}</button>
      </div>
    </div>
  </article>`;
}
function filteredProducts() {
  const q = market.q.trim().toLowerCase();
  let list = market.all.filter(p =>
    (!market.category || p.category === market.category) &&
    (!market.condition || (p.condition || 'New') === market.condition) &&
    (!q || [p.name, p.brand, p.category, p.description].some(v => String(v || '').toLowerCase().includes(q))));
  const priceKey = p => (p.price_ngn == null ? Infinity : Number(p.price_ngn));
  if (market.sort === 'low') list.sort((a, b) => priceKey(a) - priceKey(b));
  else if (market.sort === 'high') list.sort((a, b) => (b.price_ngn == null ? -1 : Number(b.price_ngn)) - (a.price_ngn == null ? -1 : Number(a.price_ngn)));
  else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return list;
}
function renderChips() {
  const host = $("categoryChips");
  const cats = [...new Set(market.all.map(p => p.category).filter(Boolean))].sort();
  if (cats.length < 2) { host.innerHTML = ''; return; }
  host.innerHTML = ['', ...cats].map(c => `<button type="button" class="chip${market.category === c ? ' active' : ''}" data-cat="${escapeAttribute(c)}" aria-pressed="${market.category === c}">${escapeHTML(c || 'All')}</button>`).join('');
}
function renderProducts() {
  const host = $("publicProducts");
  const list = filteredProducts();
  $("resultCount").textContent = market.all.length ? `${list.length} product${list.length === 1 ? '' : 's'}` : '';
  if (!list.length) {
    host.innerHTML = market.all.length
      ? '<p class="catalogue-note">No products match your search. <button class="link-button" type="button" id="resetFilters">Reset filters</button> or message us on WhatsApp for what you need.</p>'
      : '<p class="catalogue-note">No products have been published yet. Contact KINKO to ask about availability.</p>';
    $("showMore").classList.add('is-hidden'); return;
  }
  host.innerHTML = list.slice(0, market.shown).map(productCard).join('');
  $("showMore").classList.toggle('is-hidden', list.length <= market.shown);
}
async function loadPublicProducts() {
  const host = $("publicProducts");
  if (!host) return;
  try {
    const response = await fetch("/api/products");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Catalogue unavailable");
    market.all = data.products || [];
    renderChips(); renderProducts(); renderWishlist();
    const m = location.hash.match(/^#product-([0-9a-f-]{36})$/i);
    if (m) openProduct(m[1], true);
  } catch { host.innerHTML = '<p class="catalogue-note">The online catalogue will be available after database setup. Please contact KINKO for current product enquiries.</p>'; }
}
if ($("publicProducts")) {
  let searchTimer;
  $("productSearch").addEventListener("input", e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { market.q = e.target.value; market.shown = PAGE_SIZE; renderProducts(); }, 150); });
  $("conditionFilter").addEventListener("change", e => { market.condition = e.target.value; market.shown = PAGE_SIZE; renderProducts(); });
  $("sortSelect").addEventListener("change", e => { market.sort = e.target.value; renderProducts(); });
  $("categoryChips").addEventListener("click", e => { const b = e.target.closest("[data-cat]"); if (!b) return; market.category = b.dataset.cat; market.shown = PAGE_SIZE; renderChips(); renderProducts(); });
  $("showMore").addEventListener("click", () => { market.shown += PAGE_SIZE; renderProducts(); });
  $("publicProducts").addEventListener("click", e => {
    const open = e.target.closest("[data-open]"); if (open) return openProduct(open.dataset.open);
    const add = e.target.closest("[data-add]"); if (add) { addToBasket(add.dataset.add); return; }
    const wish = e.target.closest("[data-wish]"); if (wish) { toggleWishlist(wish.dataset.wish); return; }
    if (e.target.id === "resetFilters") { market.q = ""; market.category = ""; market.condition = ""; $("productSearch").value = ""; $("conditionFilter").value = ""; renderChips(); renderProducts(); }
  });
}

// ---------- Product detail ----------
const pd = $("productDialog");
function productById(id) { return market.all.find(p => p.id === id); }
function openProduct(id, fromLink) {
  const p = productById(id); if (!p || !pd) return;
  const imgs = productImages(p);
  const sold = stockOf(p) <= 0;
  const price = p.price_ngn == null ? 'Price on enquiry' : naira(p.price_ngn);
  const msg = encodeURIComponent(`Hello KINKO MULTIBIZ, I would like to enquire about ${p.name}. Please confirm availability and price.`);
  const gallery = imgs.length
    ? `<div class="pd-main"><img id="pdMain" src="${escapeAttribute(imgs[0])}" alt="${escapeAttribute(p.name)}"></div>` + (imgs.length > 1 ? `<div class="pd-thumbs">${imgs.map((u, i) => `<button type="button" class="${i === 0 ? 'active' : ''}" data-thumb="${escapeAttribute(u)}" aria-label="Photo ${i + 1}"><img src="${escapeAttribute(u)}" alt="" loading="lazy"></button>`).join('')}</div>` : '')
    : '<div class="pd-main"><div class="product-placeholder">KINKO MULTIBIZ</div></div>';
  $("pdBody").innerHTML = `<div class="pd-grid"><div class="pd-gallery">${gallery}</div>
    <div class="pd-info">
      <small>${escapeHTML(p.brand ? p.brand + ' · ' : '')}${escapeHTML(p.category)}</small>
      <h3>${escapeHTML(p.name)}</h3>
      <div class="pd-tags"><span class="cond-tag static">${escapeHTML(p.condition || 'New')}</span>${badgeFor(p)}</div>
      <div class="pd-price">${price}</div>
      <p class="pd-desc">${escapeHTML(p.description || 'Contact us for full details about this item.').replace(/\n/g, '<br>')}</p>
      <p class="pd-note">Availability and final price are confirmed by the KINKO team before any payment.</p>
      <div class="pd-actions">
        <button class="button button-primary" type="button" data-add="${escapeAttribute(p.id)}" ${sold ? 'disabled' : ''}>${sold ? 'Sold out' : 'Add to basket'}</button>
        <button class="button button-outline" type="button" data-wish="${escapeAttribute(p.id)}">♡ Save to wishlist</button>
        <a class="button button-outline" href="https://wa.me/${OWNER}?text=${msg}" target="_blank" rel="noopener">Ask on WhatsApp ↗</a>
        <button class="link-button" type="button" id="pdShare">Share this product</button>
      </div></div></div>`;
  if (!pd.open) pd.showModal();
  if (!fromLink) history.replaceState(null, "", "#product-" + p.id);
}
if (pd) {
  $("pdClose").addEventListener("click", () => pd.close());
  pd.addEventListener("click", e => {
    if (e.target === pd) return pd.close();
    const th = e.target.closest("[data-thumb]");
    if (th) { $("pdMain").src = th.dataset.thumb; pd.querySelectorAll(".pd-thumbs button").forEach(b => b.classList.toggle("active", b === th)); return; }
    const add = e.target.closest("[data-add]"); if (add) { pd.close(); addToBasket(add.dataset.add); return; }
    const wish = e.target.closest("[data-wish]"); if (wish) { toggleWishlist(wish.dataset.wish); pd.close(); return; }
    if (e.target.id === "pdShare") {
      const url = location.href;
      if (navigator.share) navigator.share({ title: document.title, url }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { e.target.textContent = "Link copied ✓"; }).catch(() => {});
    }
  });
  pd.addEventListener("close", () => { if (location.hash.startsWith("#product-")) history.replaceState(null, "", location.pathname + location.search + "#marketplace"); });
}

// ---------- Enquiry basket ----------
let basket = [];
try { basket = JSON.parse(safeStore.get("kinko_basket") || "[]").filter(i => i && typeof i.id === "string"); } catch { basket = []; }
const bk = $("basketDialog");
function saveBasket() { safeStore.set("kinko_basket", JSON.stringify(basket)); }
function basketCount() { return basket.reduce((n, i) => n + i.qty, 0); }
function updateCartBadge() {
  const n = basketCount(), el = $("cartCount");
  el.textContent = n; el.classList.toggle("is-hidden", n === 0);
  $("cartBtn").setAttribute("aria-label", `Open enquiry basket (${n} item${n === 1 ? '' : 's'})`);
}
function addToBasket(id) {
  const p = productById(id); if (!p || stockOf(p) <= 0) return;
  const line = basket.find(i => i.id === id);
  const max = Math.min(stockOf(p), 10);
  if (line) { if (line.qty >= max) { openBasket(`Only ${max} available for ${p.name}.`); return; } line.qty++; }
  else basket.push({ id, qty: 1 });
  saveBasket(); updateCartBadge(); openBasket(`${p.name} added.`);
}
function renderBasket(note = "") {
  // Re-sync lines with the latest catalogue so removed/sold-out products drop out.
  if (market.all.length) basket = basket.filter(i => { const p = productById(i.id); return p && stockOf(p) > 0; }).map(i => ({ ...i, qty: Math.min(i.qty, stockOf(productById(i.id)), 10) }));
  saveBasket(); updateCartBadge();
  const host = $("basketItems");
  if (!basket.length) { host.innerHTML = '<p class="catalogue-note">Your basket is empty. Add products from the marketplace.</p>'; $("basketTotal").textContent = naira(0); $("basketMsg").textContent = note; return; }
  let total = 0, unpriced = false;
  host.innerHTML = basket.map(i => {
    const p = productById(i.id); if (!p) return '';
    if (p.price_ngn == null) unpriced = true; else total += Number(p.price_ngn) * i.qty;
    const img = productImages(p)[0];
    return `<div class="basket-line"><div class="bl-img">${img ? `<img src="${escapeAttribute(img)}" alt="">` : ''}</div><div class="bl-info"><strong>${escapeHTML(p.name)}</strong><small>${p.price_ngn == null ? 'Price on enquiry' : naira(p.price_ngn)}</small></div><div class="qty"><button type="button" data-dec="${escapeAttribute(i.id)}" aria-label="Decrease quantity">−</button><span>${i.qty}</span><button type="button" data-inc="${escapeAttribute(i.id)}" aria-label="Increase quantity">+</button></div><button class="bl-remove" type="button" data-rm="${escapeAttribute(i.id)}" aria-label="Remove ${escapeAttribute(p.name)}">×</button></div>`;
  }).join('');
  $("basketTotal").textContent = naira(total) + (unpriced ? " + items on enquiry" : "");
  $("basketMsg").textContent = note;
}
function openBasket(note) { renderBasket(note || ""); if (!bk.open) bk.showModal(); }
if (bk) {
  $("cartBtn").addEventListener("click", () => openBasket());
  $("bkClose").addEventListener("click", () => bk.close());
  bk.addEventListener("click", e => {
    if (e.target === bk) return bk.close();
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]"), rm = e.target.closest("[data-rm]");
    if (inc) { const l = basket.find(i => i.id === inc.dataset.inc), p = productById(inc.dataset.inc); if (l && p && l.qty < Math.min(stockOf(p), 10)) l.qty++; renderBasket(); }
    if (dec) { const l = basket.find(i => i.id === dec.dataset.dec); if (l) l.qty--; basket = basket.filter(i => i.qty > 0); renderBasket(); }
    if (rm) { basket = basket.filter(i => i.id !== rm.dataset.rm); renderBasket(); }
  });
  $("clearBasket").addEventListener("click", () => { basket = []; renderBasket(); });
  $("basketForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!basket.length) { $("basketMsg").textContent = "Your basket is empty."; return; }
    const d = Object.fromEntries(new FormData(e.currentTarget));
    let total = 0, unpriced = false;
    const lines = basket.map((i, n) => { const p = productById(i.id); if (!p) return null; if (p.price_ngn == null) unpriced = true; else total += Number(p.price_ngn) * i.qty; return `${n + 1}. ${p.name} × ${i.qty}${p.price_ngn == null ? ' — price on enquiry' : ' — ' + naira(Number(p.price_ngn) * i.qty)}`; }).filter(Boolean);
    const text = ["*KINKO MULTIBIZ — PRODUCT ENQUIRY*", `Name: ${d.name}`, `Phone: ${d.phone}`, "", "Items:", ...lines, "", `Estimated total: ${naira(total)}${unpriced ? " + items on enquiry" : ""}`, "", "Please confirm availability, final price and how I can collect or receive these items. Thank you."].join("\n");
    const url = `https://wa.me/${OWNER}?text=${encodeURIComponent(text)}`;
    const blocked = !openWhatsApp(url);
    const status = $("basketMsg");
    status.textContent = blocked ? "Your browser blocked WhatsApp. Use the link to send your enquiry." : "WhatsApp opened. Please press Send in WhatsApp.";
    if (blocked) fallbackLink(status, url, "Open WhatsApp to send your enquiry");
    try { await postJSON("/api/enquiries", { name: d.name, phone: d.phone, subject: "Basket enquiry", message: text.slice(0, 2000) }); } catch {}
  });
  updateCartBadge();
}

// ---------- Sell / swap valuation ----------
const sellForm = $("sellForm");
if (sellForm) sellForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!sellForm.reportValidity()) return;
  const d = Object.fromEntries(new FormData(sellForm));
  const details = [`${d.intent}: ${d.model}`, d.storage && `Storage/RAM: ${d.storage}`, `Condition: ${d.condition}`, d.notes && `Notes: ${d.notes}`].filter(Boolean).join(" | ").slice(0, 700);
  const text = ["*KINKO MULTIBIZ — SELL / SWAP VALUATION*", `Name: ${d.name}`, `Phone: ${d.phone}`, `Area: ${d.location}`, `I want to: ${d.intent}`, `Phone: ${d.model}`, `Storage/RAM: ${d.storage || "Not provided"}`, `Condition: ${d.condition}`, `Notes: ${d.notes || "None"}`, "", "I will send photos of the phone here. Please advise on the valuation. Thank you."].join("\n");
  const url = `https://wa.me/${OWNER}?text=${encodeURIComponent(text)}`;
  const blocked = !openWhatsApp(url);
  const status = $("sellMsg");
  status.textContent = blocked ? "Your browser blocked WhatsApp. Use the link below." : "WhatsApp opened. Saving your request…";
  try {
    const r = await postJSON("/api/requests", { name: d.name, phone: d.phone, service: "Phone Sales / Swap / Buying", location: d.location, details });
    status.textContent = `Request recorded. Reference: ${r.reference_code}. Please press Send in WhatsApp and attach photos of the phone.`;
  } catch { status.textContent = "WhatsApp is ready. The request could not be saved online, so please send it directly."; }
  if (blocked) fallbackLink(status, url, "Open WhatsApp to send your details");
});

// ---------- Customer hub: local wishlist, delivery tracking, warranty registration, campaigns ----------
let wishlist = [];
try { wishlist = JSON.parse(safeStore.get('kinko_wishlist') || '[]').filter(x => typeof x === 'string'); } catch { wishlist = []; }
function toggleWishlist(id) {
  wishlist = wishlist.includes(id) ? wishlist.filter(x => x !== id) : [...wishlist, id].slice(-100);
  safeStore.set('kinko_wishlist', JSON.stringify(wishlist));
  renderWishlist();
}
function renderWishlist() {
  const host = $('wishlistItems'); if (!host) return;
  const products = wishlist.map(productById).filter(Boolean);
  host.innerHTML = products.length ? products.map(p => `<div class="wishlist-line"><span>${escapeHTML(p.name)}</span><div><button type="button" class="link-button" data-wish-open="${escapeAttribute(p.id)}">View</button> <button type="button" class="link-button" data-wish-remove="${escapeAttribute(p.id)}">Remove</button></div></div>`).join('') : '<p class="catalogue-note">No saved products yet. Tap ♡ Save on a product to add it here.</p>';
  host.querySelectorAll('[data-wish-open]').forEach(b => b.addEventListener('click', () => { location.hash = 'marketplace'; openProduct(b.dataset.wishOpen); }));
  host.querySelectorAll('[data-wish-remove]').forEach(b => b.addEventListener('click', () => toggleWishlist(b.dataset.wishRemove)));
}
renderWishlist();

const orderTrackForm = $('orderTrackForm');
if (orderTrackForm) orderTrackForm.addEventListener('submit', async e => {
  e.preventDefault(); const host = $('orderTrackResult'); host.textContent = 'Checking order…';
  try {
    const data = await postJSON('/api/order-track', Object.fromEntries(new FormData(orderTrackForm)));
    const o = data.order;
    const labels = {pending:'Pending confirmation',confirmed:'Confirmed',processing:'Processing',ready:'Ready',completed:'Completed',cancelled:'Cancelled'};
    host.innerHTML = `<div class="track-result-card"><strong>${escapeHTML(o.order_code)}</strong><p>Status: <b>${escapeHTML(labels[o.status] || o.status)}</b><br>Service area: ${escapeHTML(o.service_area)}<br>Payment status: ${escapeHTML(o.payment_status || 'unpaid')}</p><small>Order total: ${naira(o.total_ngn)} · Updated: ${new Date(o.updated_at).toLocaleString()}</small></div>`;
  } catch (err) { host.textContent = err.message; }
});

const deliveryForm = $('deliveryForm');
if (deliveryForm) deliveryForm.addEventListener('submit', async e => {
  e.preventDefault(); const host = $('deliveryResult'); host.textContent = 'Checking delivery…';
  try {
    const data = await postJSON('/api/delivery', Object.fromEntries(new FormData(deliveryForm)));
    const d = data.delivery;
    const labels = {processing:'Processing',dispatched:'Dispatched',in_transit:'In transit',out_for_delivery:'Out for delivery',delivered:'Delivered',delivery_issue:'Delivery issue — contact KINKO'};
    host.innerHTML = `<div class="track-result-card"><strong>${escapeHTML(d.delivery_code)}</strong><p>Order: ${escapeHTML(d.order_code)}<br>Carrier: ${escapeHTML(d.carrier)}<br>Status: <b>${escapeHTML(labels[d.status] || d.status)}</b></p>${d.estimated_delivery ? `<small>Estimated delivery: ${escapeHTML(d.estimated_delivery)}</small>` : ''}${d.delivery_note ? `<p>${escapeHTML(d.delivery_note)}</p>` : ''}${d.tracking_url ? `<a href="${escapeAttribute(d.tracking_url)}" target="_blank" rel="noopener">Open carrier tracking ↗</a>` : ''}<small>Updated: ${new Date(d.updated_at).toLocaleString()}</small></div>`;
  } catch (err) { host.textContent = err.message; }
});

const warrantyForm = $('warrantyForm');
if (warrantyForm) warrantyForm.addEventListener('submit', async e => {
  e.preventDefault(); const host = $('warrantyResult'); host.textContent = 'Registering warranty…';
  try {
    const result = await postJSON('/api/warranty', Object.fromEntries(new FormData(warrantyForm)));
    host.textContent = `Warranty registered. Your reference is ${result.warranty_code}. Coverage expiry: ${result.expires_at}. Keep this reference with your receipt.`;
    warrantyForm.reset();
  } catch (err) { host.textContent = err.message; }
});

async function loadCampaigns() {
  const host = $('campaignGrid'); if (!host) return;
  try {
    const data = await (await fetch('/api/campaigns')).json();
    host.innerHTML = (data.campaigns || []).map(c => `<article class="campaign-card"><span class="eyebrow">LIMITED OFFER</span><h3>${escapeHTML(c.title)}</h3><p>${escapeHTML(c.message)}</p>${c.code ? `<strong class="promo-code">Code: ${escapeHTML(c.code)}</strong>` : ''}</article>`).join('') || '<p class="catalogue-note">There are no active promotions right now. Check back soon or contact us for current offers.</p>';
  } catch { host.innerHTML = '<p class="catalogue-note">Promotions are temporarily unavailable.</p>'; }
}
loadCampaigns();

// ---------- Testimonials ----------
async function loadTestimonials() {
  const host = $("reviewGrid"); if (!host) return;
  try {
    const r = await fetch("/api/testimonials"); const data = await r.json();
    if (!data.testimonials?.length) return;
    host.innerHTML = data.testimonials.map(t => `<figure class="review-card"><blockquote>“${escapeHTML(t.quote)}”</blockquote><figcaption><strong>${escapeHTML(t.customer_name)}</strong>${t.service ? `<span>${escapeHTML(t.service)}</span>` : ''}</figcaption></figure>`).join('');
    $("reviews").classList.remove("is-hidden");
  } catch {}
}

loadPublicProducts();
loadTestimonials();

const trackForm = $("trackForm");
if (trackForm) trackForm.addEventListener("submit", async event => {
  event.preventDefault();
  const resultHost = $("trackResult");
  resultHost.textContent = "Checking your request…";
  const payload = Object.fromEntries(new FormData(trackForm));
  try {
    const response = await fetch('/api/track', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not find this request.');
    const item = data.request;
    const labels = {received:'Received',reviewing:'Reviewing',in_progress:'In progress',ready:'Ready',completed:'Completed',cancelled:'Cancelled'};
    resultHost.innerHTML = `<div class="track-result-card"><strong>${escapeHTML(item.reference_code)}</strong><p>Service: ${escapeHTML(item.service_type)}<br>Area: ${escapeHTML(item.service_area)}<br>Status: <b>${escapeHTML(labels[item.status] || item.status)}</b></p><small>Last updated: ${new Date(item.updated_at).toLocaleString()}</small></div>`;
  } catch (error) { resultHost.textContent = error.message; }
});


// Instalment requests are proposals only and remain pending until an administrator approves them.
const installmentForm = document.getElementById('installmentForm');
installmentForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const result = document.getElementById('installmentResult');
  const button = form.querySelector('button[type="submit"]');
  const payload = Object.fromEntries(new FormData(form));
  payload.installment_count = Number(payload.installment_count);
  payload.deposit_ngn = Number(payload.deposit_ngn);
  button.disabled = true;
  result.textContent = 'Submitting your request for administrator review…';
  try {
    const response = await fetch('/api/installments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not submit your request.');
    result.textContent = data.message || 'Request submitted for admin review.';
    form.reset();
  } catch (error) {
    result.textContent = error.message;
  } finally { button.disabled = false; }
});
