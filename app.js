const OWNER = "2349165630643";
const $ = (id) => document.getElementById(id);

if ($("year")) $("year").textContent = new Date().getFullYear();

const menuToggle = $("menuToggle");
const navLinks = $("navLinks");
if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const mobileNav = $("mobileNav");
    const open = mobileNav ? mobileNav.hidden : !navLinks.classList.contains("open");
    if (mobileNav) mobileNav.hidden = !open;
    else navLinks.classList.toggle("open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  });
  document.querySelectorAll("#mobileNav a").forEach(link => link.addEventListener("click", () => {
    const mobileNav = $("mobileNav"); if (mobileNav) mobileNav.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
  }));
}
document.querySelectorAll('[data-page]').forEach(link => {
  const current = location.pathname.split('/').pop() || 'index.html';
  if (link.dataset.page === current) { link.classList.add('active'); link.setAttribute('aria-current','page'); }
});

const bookForm = $("bookForm");
if (bookForm) bookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  let session;
  try { session = await requireCustomerAccount(); } catch (error) { const status = $("bookMsg"); if (status) status.textContent = error.message; return; }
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
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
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
  const select = $("serviceSelect"); if (select) select.value = link.dataset.service;
}));
document.querySelectorAll("[data-location]").forEach(link => link.addEventListener("click", () => {
  const select = $("locationSelect"); if (select) select.value = link.dataset.location;
}));

// KINKO AI chat interface. The API key is kept on the server, never in this file.
const panel = $("aiPanel");
const launcher = $("aiLauncher");
function setChatOpen(open) {
  panel.classList.toggle("open", open);
  panel.setAttribute("aria-hidden", String(!open));
  if (open && $("aiInput")) $("aiInput").focus();
}
if (launcher && panel) launcher.addEventListener("click", () => setChatOpen(!panel.classList.contains("open")));
if ($("aiClose")) $("aiClose").addEventListener("click", () => setChatOpen(false));
try { const saved = JSON.parse(sessionStorage.getItem('kinko_ai_chat') || '[]'); const host = $("aiMessages"); if (host) saved.forEach(item => { const bubble = document.createElement('div'); bubble.className = `ai-bubble ${item.role}`; bubble.textContent = item.text; host.appendChild(bubble); }); if (host) host.scrollTop = host.scrollHeight; } catch {}

function addBubble(text, role) {
  const bubble = document.createElement("div");
  bubble.className = `ai-bubble ${role}`;
  bubble.textContent = text;
  const messages = $("aiMessages");
  if (messages) { messages.appendChild(bubble); messages.scrollTop = messages.scrollHeight; }
  try { const history = JSON.parse(sessionStorage.getItem('kinko_ai_chat') || '[]'); history.push({text,role}); sessionStorage.setItem('kinko_ai_chat', JSON.stringify(history.slice(-30))); } catch {}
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
  try { const history = JSON.parse(sessionStorage.getItem('kinko_ai_chat') || '[]'); if (history.length) { history[history.length - 1].text = pending.textContent; sessionStorage.setItem('kinko_ai_chat', JSON.stringify(history.slice(-30))); } } catch {}
}
if ($("aiForm")) $("aiForm").addEventListener("submit", async (event) => {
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
let customerAuthClient = null;
async function getCustomerAuthClient() {
  if (customerAuthClient) return customerAuthClient;
  if (!window.supabase?.createClient) throw new Error('Authentication is unavailable. Please refresh the page.');
  const response = await fetch('/api/auth-config', { cache: 'no-store' });
  const config = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(config.error || 'Authentication is not configured.');
  customerAuthClient = window.supabase.createClient(config.supabaseUrl, config.publishableKey);
  return customerAuthClient;
}
async function requireCustomerAccount() {
  const client = await getCustomerAuthClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    const next = encodeURIComponent(location.pathname + location.search + location.hash);
    location.href = `/account.html?next=${next}&required=1`;
    throw new Error('Please sign in or create an account to continue.');
  }
  return data.session;
}
async function postJSON(url, body) {
  const session = await requireCustomerAccount();
  const response = await fetch(url, { method: "POST", headers: {"Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`}, body: JSON.stringify(body) });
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
    renderChips(); renderProducts();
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
  if (el) { el.textContent = n; el.classList.toggle("is-hidden", n === 0); }
  if ($("cartBtn")) $("cartBtn").setAttribute("aria-label", `Open enquiry basket (${n} item${n === 1 ? '' : 's'})`);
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
    try { await requireCustomerAccount(); } catch (error) { $("basketMsg").textContent = error.message; return; }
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
if ($("cartBtn") && !bk) $("cartBtn").addEventListener("click", () => { location.href = "/shop.html"; });
updateCartBadge();

// ---------- Sell / swap valuation ----------
const sellForm = $("sellForm");
if (sellForm) sellForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!sellForm.reportValidity()) return;
  try { await requireCustomerAccount(); } catch (error) { const status = $("sellMsg"); if (status) status.textContent = error.message; return; }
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
(async function loadHomeFeatured(){
  const host = $("homeFeaturedProducts"); if (!host) return;
  try {
    const r = await fetch('/api/products'); const d = await r.json(); if (!r.ok) throw new Error();
    const items = (d.products || []).slice(0, 4);
    host.innerHTML = items.length ? items.map(p => {
      const img = Array.isArray(p.images) && p.images[0] ? p.images[0] : p.image_url;
      return `<article class="product-card"><div class="product-media">${img ? `<img src="${escapeAttribute(img)}" alt="${escapeAttribute(p.name)}" loading="lazy">` : '<div class="product-placeholder">KINKO MULTIBIZ</div>'}</div><div class="product-card-body"><small>${escapeHTML(p.category || 'Product')}</small><h3>${escapeHTML(p.name)}</h3><div class="product-price">${p.price_ngn == null ? 'Price on enquiry' : naira(p.price_ngn)}</div><a class="mini-btn mini-primary" href="/shop.html">View in shop</a></div></article>`;
    }).join('') : '<p class="catalogue-note">New products will appear here when published by the KINKO team.</p>';
  } catch { host.innerHTML = '<p class="catalogue-note">Featured products are temporarily unavailable. Visit the shop or contact KINKO.</p>'; }
})();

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


// Customer Google sign-in uses Supabase OAuth. The browser receives only the publishable key.
const googleLoginButton = document.getElementById('googleLoginButton');
if (googleLoginButton) {
  googleLoginButton.addEventListener('click', async () => {
    const status = document.getElementById('googleLoginMessage');
    googleLoginButton.disabled = true;
    if (status) status.textContent = 'Connecting to Google…';
    try {
      if (!window.supabase || !window.supabase.createClient) throw new Error('Google sign-in could not load. Please refresh and try again.');
      const response = await fetch('/api/auth-config', { cache: 'no-store' });
      const config = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(config.error || 'Google sign-in is not configured yet.');
      const client = await getCustomerAuthClient();
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth-callback.html` }
      });
      if (error) throw error;
    } catch (error) {
      if (status) status.textContent = error.message || 'Unable to start Google sign-in. Please try again.';
      googleLoginButton.disabled = false;
    }
  });
}

const accountUrl = new URL(window.location.href);
if (accountUrl.searchParams.get('google') === 'success') {
  const googleStatus = document.getElementById('googleLoginMessage');
  if (googleStatus) googleStatus.textContent = 'Google sign-in completed successfully.';
  accountUrl.searchParams.delete('google');
  window.history.replaceState({}, '', accountUrl.pathname + accountUrl.hash);
}

// Existing customer email/password sign-in.
const customerLoginForm = document.getElementById('customerLoginForm');
if (customerLoginForm) customerLoginForm.addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const status = document.getElementById('customerLoginMessage');
  const values = Object.fromEntries(new FormData(form)); const button = form.querySelector('button[type="submit"]');
  button.disabled = true; status.textContent = 'Signing in…';
  try { const client = await getCustomerAuthClient(); const { error } = await client.auth.signInWithPassword({ email: values.email, password: values.password }); if (error) throw error;
    status.textContent = 'Signed in successfully.'; const next = new URLSearchParams(location.search).get('next'); location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/account.html?welcome=1';
  } catch (error) { status.textContent = error.message || 'Sign-in failed. Please try again.'; } finally { button.disabled = false; }
});
const accountParams = new URLSearchParams(location.search);
if (accountParams.get('required') === '1') { const el = document.getElementById('customerLoginMessage'); if (el) el.textContent = 'Please sign in or create a customer account before placing an order or submitting a service request.'; }

// Customer registration: email confirmation is enforced by Supabase Auth settings.
const customerSignupForm = document.getElementById('customerSignupForm');
if (customerSignupForm) {
  customerSignupForm.addEventListener('submit', async event => {
    event.preventDefault();
    const status = document.getElementById('signupMessage');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.password !== values.confirm_password) {
      status.textContent = 'Your passwords do not match. Please check both fields.';
      document.getElementById('customerConfirmPassword').focus();
      return;
    }
    if (values.password.length < 8) {
      status.textContent = 'Your password must contain at least 8 characters.';
      document.getElementById('customerPassword').focus();
      return;
    }
    status.textContent = 'Creating your account…';
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const response = await fetch('/api/auth-register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Registration failed. Please try again.');
      status.textContent = data.message || 'Please check your email to verify your account.';
      form.reset();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}

// Accessible show/hide controls for password fields on the public website.
document.querySelectorAll('[data-password-toggle]').forEach(button => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.passwordToggle);
    if (!input) return;
    const showing = input.type === 'password';
    input.type = showing ? 'text' : 'password';
    button.textContent = showing ? 'Hide' : 'Show';
    button.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
    button.setAttribute('aria-pressed', String(showing));
  });
});


// General contact form uses the existing enquiries API.
const contactForm = $("contactForm");
if (contactForm) contactForm.addEventListener("submit", async event => {
  event.preventDefault(); const form = event.currentTarget; const status = $("contactMessage");
  const values = Object.fromEntries(new FormData(form)); status.textContent = "Sending your enquiry…";
  const submit = form.querySelector('button[type="submit"]'); if (submit) submit.disabled = true;
  try { const result = await postJSON('/api/enquiries', values); status.textContent = result.message || 'Your enquiry has been sent. KINKO will follow up.'; form.reset(); }
  catch (error) { status.textContent = error.message || 'We could not send your enquiry. Please contact KINKO on WhatsApp.'; }
  finally { if (submit) submit.disabled = false; }
});
