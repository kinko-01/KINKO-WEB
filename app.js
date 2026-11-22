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
  const data = Object.fromEntries(new FormData(form));
  const status = $("bookMsg");
  status.textContent = "Submitting your request…";
  let reference = "";
  try {
    const response = await fetch("/api/requests", {
      method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Database request could not be saved.");
    reference = result.reference_code || "";
    status.textContent = `Request recorded. Your reference code is ${reference}. Opening WhatsApp for follow-up.`;
  } catch (error) {
    status.textContent = "Online request saving is not available yet. You can still send your enquiry through WhatsApp.";
  }
  const message = [
    "*KINKO MULTIBIZ — SERVICE ENQUIRY*",
    `Reference: ${reference || "Not generated — WhatsApp enquiry"}`,
    `Name: ${data.name}`, `Phone: ${data.phone}`, `Service: ${data.service}`,
    `Preferred service area: ${data.location}`, `Details: ${data.details || "Not provided"}`,
    "", "Please confirm the next steps. Thank you."
  ].join("\n");
  window.open(`https://wa.me/${OWNER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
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


// Public catalogue: only active products are returned by the server.
async function loadPublicProducts() {
  const host = $("publicProducts");
  if (!host) return;
  try {
    const response = await fetch("/api/products");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Catalogue unavailable");
    if (!data.products?.length) { host.innerHTML = '<p class="catalogue-note">No products have been published yet. Contact KINKO to ask about availability.</p>'; return; }
    host.innerHTML = data.products.map(product => {
      const image = product.image_url ? `<img src="${escapeAttribute(product.image_url)}" alt="${escapeAttribute(product.name)}" loading="lazy">` : '<div class="product-placeholder">KINKO MULTIBIZ</div>';
      const price = product.price_ngn == null ? 'Price on enquiry' : `₦${Number(product.price_ngn).toLocaleString('en-NG')}`;
      const msg = encodeURIComponent(`Hello KINKO MULTIBIZ, I would like to enquire about ${product.name}. Please confirm availability and price.`);
      return `<article class="product-card">${image}<div class="product-card-body"><small>${escapeHTML(product.category)}</small><h3>${escapeHTML(product.name)}</h3><p>${escapeHTML(product.description || '')}</p><div class="product-price">${price}</div><a href="https://wa.me/${OWNER}?text=${msg}" target="_blank" rel="noopener">Enquire on WhatsApp ↗</a></div></article>`;
    }).join('');
  } catch { host.innerHTML = '<p class="catalogue-note">The online catalogue will be available after database setup. Please contact KINKO for current product enquiries.</p>'; }
}
function escapeHTML(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttribute(value='') { return escapeHTML(value).replace(/`/g, '&#96;'); }
loadPublicProducts();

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
