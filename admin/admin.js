const $ = id => document.getElementById(id);
let token = '';
let dashboardData = null;
let formImages = [];
const statuses = {received:'Received',reviewing:'Reviewing',in_progress:'In progress',ready:'Ready',completed:'Completed',cancelled:'Cancelled'};
const orderStatuses = {pending:'Pending',confirmed:'Confirmed',processing:'Processing',ready:'Ready',completed:'Completed',cancelled:'Cancelled'};
const enquiryStatuses = {new:'New',contacted:'Contacted',closed:'Closed'};
const MAX_PHOTOS = 8;

function safe(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const options = (map, current) => Object.entries(map).map(([k,v])=>`<option value="${k}" ${current===k?'selected':''}>${v}</option>`).join('');
async function api(url, options={}){
  const response = await fetch(url,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{}),...(options.headers||{})}});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||'Request failed.');
  return data;
}
const act = (action, record) => api('/api/admin-data',{method:'POST',body:JSON.stringify({action,record})});

// ---------- auth ----------
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();$('loginMessage').textContent='Signing in…';
  const form=Object.fromEntries(new FormData(e.currentTarget));
  try{
    const data=await api('/api/auth-login',{method:'POST',body:JSON.stringify(form)});
    token=data.access_token;sessionStorage.setItem('kinko_admin_token',token);
    $('welcome').textContent=`Signed in as ${data.name}`;
    $('loginView').classList.add('hidden');$('dashboardView').classList.remove('hidden');
    await loadDashboard();
  }catch(err){$('loginMessage').textContent=err.message;}
});
$('logoutButton').addEventListener('click',logout);
function logout(){token='';sessionStorage.removeItem('kinko_admin_token');$('dashboardView').classList.add('hidden');$('loginView').classList.remove('hidden');}
$('refreshButton').addEventListener('click',loadDashboard);

async function loadDashboard(){
  try{
    dashboardData=await api('/api/admin-data');
    $('requestCount').textContent=dashboardData.requests.length;
    $('productCount').textContent=dashboardData.products.length;
    $('orderCount').textContent=dashboardData.orders.length;
    $('enquiryCount').textContent=dashboardData.enquiries.filter(x=>x.status==='new').length;
    renderProducts();renderRequests();renderOrders();renderEnquiries();renderReviews();renderDeliveries();renderCampaigns();renderInstallments();
  }catch(err){alert(err.message);if(/sign in|session|administrator/i.test(err.message))logout();}
}

// ---------- products ----------
const productPhotos = p => (Array.isArray(p.images)&&p.images.length?p.images:(p.image_url?[p.image_url]:[]));
function renderProducts(){
  $('productList').innerHTML=dashboardData.products.map(p=>{
    const img=productPhotos(p)[0];
    return `<article class="record">${img?`<img class="thumb" src="${safe(img)}" alt="">`:''}<div class="meta"><strong>${safe(p.name)}</strong><small>${p.is_active?'Visible':'Hidden'} · ${Number(p.stock_quantity)} in stock</small></div><small>${safe(p.brand?p.brand+' · ':'')}${safe(p.category)} · ${safe(p.condition||'New')} · ${p.price_ngn==null?'Price on enquiry':'₦'+Number(p.price_ngn).toLocaleString('en-NG')}</small><p>${safe(p.description)}</p><div class="row-actions"><button class="outline" data-edit-product="${p.id}">Edit</button><button class="outline danger" data-delete-product="${p.id}">Delete</button></div></article>`;
  }).join('')||'<p>No products added yet.</p>';
  document.querySelectorAll('[data-edit-product]').forEach(b=>b.addEventListener('click',()=>{
    const p=dashboardData.products.find(x=>x.id===b.dataset.editProduct);const f=$('productForm');
    f.reset();
    ['id','name','brand','category','condition','price_ngn','stock_quantity','description'].forEach(k=>{if(f.elements[k])f.elements[k].value=p[k]??(k==='condition'?'New':'');});
    f.elements.is_active.checked=!!p.is_active;f.elements.image_url.value='';
    formImages=productPhotos(p).slice();renderPhotos();
    f.scrollIntoView({behavior:'smooth'});
  }));
  document.querySelectorAll('[data-delete-product]').forEach(b=>b.addEventListener('click',async()=>{
    const p=dashboardData.products.find(x=>x.id===b.dataset.deleteProduct);
    if(!confirm(`Delete "${p.name}" permanently? To just hide it, edit it and untick "Visible".`))return;
    try{await act('delete_product',{id:p.id});await loadDashboard();}catch(e){alert(e.message);}
  }));
}
function renderPhotos(){
  $('photoList').innerHTML=formImages.map((u,i)=>`<div class="photo-item${i===0?' cover':''}"><img src="${safe(u)}" alt="">${i===0?'<span class="badge-cover">COVER</span>':`<button type="button" class="make-cover" data-cover="${i}">Make cover</button>`}<button type="button" data-remove-photo="${i}" aria-label="Remove photo">×</button></div>`).join('');
  $('photoList').querySelectorAll('[data-remove-photo]').forEach(b=>b.addEventListener('click',()=>{formImages.splice(Number(b.dataset.removePhoto),1);renderPhotos();}));
  $('photoList').querySelectorAll('[data-cover]').forEach(b=>b.addEventListener('click',()=>{const [x]=formImages.splice(Number(b.dataset.cover),1);formImages.unshift(x);renderPhotos();}));
}
// Resize in the browser (max 1200px, JPEG) so phone photos upload quickly and stay under the 3MB limit.
async function shrink(file){
  const bmp=await createImageBitmap(file);
  const scale=Math.min(1,1200/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*scale);c.height=Math.round(bmp.height*scale);
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
  return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('Could not process image.')),'image/jpeg',0.85));
}
async function uploadPhoto(file){
  const blob=await shrink(file);
  const info=await act('upload_url',{content_type:'image/jpeg'});
  const body=new FormData();body.append('cacheControl','31536000');body.append('',blob);
  const r=await fetch(info.signed_url,{method:'PUT',body,headers:{'x-upsert':'false'}});
  if(!r.ok)throw new Error('Upload failed. Check the Supabase storage setup.');
  return info.public_url;
}
$('photoInput').addEventListener('change',async e=>{
  const files=[...e.target.files];e.target.value='';
  const room=MAX_PHOTOS-formImages.length;
  if(files.length>room){$('photoMsg').textContent=`Only ${MAX_PHOTOS} photos allowed; adding the first ${Math.max(room,0)}.`;}
  let done=0;
  for(const file of files.slice(0,Math.max(room,0))){
    $('photoMsg').textContent=`Uploading ${done+1} of ${Math.min(files.length,room)}…`;
    try{formImages.push(await uploadPhoto(file));renderPhotos();done++;}
    catch(err){$('photoMsg').textContent=err.message;return;}
  }
  if(done)$('photoMsg').textContent=`${done} photo${done>1?'s':''} uploaded. Click “Save product” to publish.`;
});
$('productForm').addEventListener('reset',()=>{formImages=[];renderPhotos();$('photoMsg').textContent='';});
$('productForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget;
  const d=Object.fromEntries(new FormData(f));d.is_active=f.elements.is_active.checked;
  const images=formImages.slice();if(d.image_url&&!images.includes(d.image_url))images.push(d.image_url);
  d.images=images;delete d.image_url;if(!d.id)delete d.id;
  try{
    await act('save_product',d);$('productMessage').textContent='Product saved.';
    f.reset();f.elements.stock_quantity.value=0;f.elements.is_active.checked=true;
    await loadDashboard();
  }catch(err){$('productMessage').textContent=err.message;}
});

// ---------- requests / orders / enquiries ----------
function renderRequests(){
  $('requestList').innerHTML=dashboardData.requests.map(r=>`<article class="record"><div class="meta"><strong>${safe(r.reference_code)} · ${safe(r.customer_name)}</strong><small>${new Date(r.created_at).toLocaleString()}</small></div><p>${safe(r.service_type)} · ${safe(r.service_area)}<br>${safe(r.customer_phone)}</p><small>${safe(r.details)}</small><label>Status<select data-request-status="${r.id}">${options(statuses,r.status)}</select></label><textarea data-request-note="${r.id}" rows="2" placeholder="Internal admin note">${safe(r.admin_note)}</textarea><button class="primary" data-save-request="${r.id}">Update request</button></article>`).join('')||'<p>No service requests yet.</p>';
  document.querySelectorAll('[data-save-request]').forEach(b=>b.addEventListener('click',async()=>{
    const id=b.dataset.saveRequest;
    try{await act('update_request',{id,status:document.querySelector(`[data-request-status="${id}"]`).value,admin_note:document.querySelector(`[data-request-note="${id}"]`).value});await loadDashboard();}catch(e){alert(e.message);}
  }));
}
$('createOrderForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f));
  try{const result=await act('create_order',d);$('createOrderMessage').textContent=`Order created. Reference: ${result.order_code}. Give this code and the tracking instructions to the customer.`;f.reset();await loadDashboard();}
  catch(err){$('createOrderMessage').textContent=err.message;}
});
function renderOrders(){
  $('orderList').innerHTML=dashboardData.orders.map(o=>`<article class="record"><strong>${safe(o.order_code)} · ${safe(o.customer_name)}</strong><small>${safe(o.customer_phone)} · ₦${Number(o.total_ngn).toLocaleString('en-NG')}</small><p>${safe(o.service_area)} · ${new Date(o.created_at).toLocaleString()}</p><label>Status<select data-order-status="${o.id}">${options(orderStatuses,o.status)}</select></label><button class="primary" data-save-order="${o.id}">Update order</button></article>`).join('')||'<p>No orders yet. Online checkout is not enabled in this release; basket enquiries arrive under Customer enquiries.</p>';
  document.querySelectorAll('[data-save-order]').forEach(b=>b.addEventListener('click',async()=>{
    const id=b.dataset.saveOrder;
    try{await act('update_order',{id,status:document.querySelector(`[data-order-status="${id}"]`).value});await loadDashboard();}catch(e){alert(e.message);}
  }));
}
function renderEnquiries(){
  $('enquiryList').innerHTML=dashboardData.enquiries.map(x=>`<article class="record"><strong>${safe(x.customer_name)} · ${safe(x.subject)}</strong><small>${safe(x.customer_phone)} · ${new Date(x.created_at).toLocaleString()}</small><p style="white-space:pre-wrap">${safe(x.message)}</p><label>Status<select data-enquiry-status="${x.id}">${options(enquiryStatuses,x.status)}</select></label></article>`).join('')||'<p>No enquiries yet.</p>';
  document.querySelectorAll('[data-enquiry-status]').forEach(s=>s.addEventListener('change',async()=>{
    try{await act('update_enquiry',{id:s.dataset.enquiryStatus,status:s.value});await loadDashboard();}catch(e){alert(e.message);}
  }));
}

// ---------- testimonials ----------
function renderReviews(){
  $('reviewList').innerHTML=dashboardData.testimonials.map(t=>`<article class="record"><div class="meta"><strong>${safe(t.customer_name)}</strong><small>${t.is_published?'Published':'Hidden'}</small></div><p>“${safe(t.quote)}”</p><small>${safe(t.service)}</small><div class="row-actions"><button class="outline" data-edit-review="${t.id}">Edit</button><button class="outline danger" data-delete-review="${t.id}">Delete</button></div></article>`).join('')||'<p>No testimonials yet.</p>';
  document.querySelectorAll('[data-edit-review]').forEach(b=>b.addEventListener('click',()=>{
    const t=dashboardData.testimonials.find(x=>x.id===b.dataset.editReview);const f=$('reviewForm');
    ['id','customer_name','service','quote'].forEach(k=>f.elements[k].value=t[k]??'');f.elements.is_published.checked=!!t.is_published;f.scrollIntoView({behavior:'smooth'});
  }));
  document.querySelectorAll('[data-delete-review]').forEach(b=>b.addEventListener('click',async()=>{
    if(!confirm('Delete this testimonial?'))return;
    try{await act('delete_testimonial',{id:b.dataset.deleteReview});await loadDashboard();}catch(e){alert(e.message);}
  }));
}
$('reviewForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget;const d=Object.fromEntries(new FormData(f));d.is_published=f.elements.is_published.checked;if(!d.id)delete d.id;
  try{await act('save_testimonial',d);$('reviewMessage').textContent='Testimonial saved.';f.reset();f.elements.is_published.checked=true;await loadDashboard();}
  catch(err){$('reviewMessage').textContent=err.message;}
});



// ---------- administrator approval of instalment requests ----------
function renderInstallments(){
  const host=$('installmentList'); if(!host)return;
  const orderById=new Map((dashboardData.orders||[]).map(o=>[o.id,o]));
  host.innerHTML=(dashboardData.installments||[]).map(plan=>{
    const order=orderById.get(plan.order_id);
    const state=plan.status==='pending_review'?'Awaiting approval':plan.status.replaceAll('_',' ');
    return `<article class="record"><strong>${safe(order?.order_code||'Order record')} · ${safe(order?.customer_name||'Customer')}</strong><small>${safe(order?.customer_phone||'')} · ${state}</small><p>Order total: ₦${Number(plan.total_ngn).toLocaleString('en-NG')}<br>Proposed deposit: ₦${Number(plan.deposit_ngn).toLocaleString('en-NG')}<br>${Number(plan.installment_count)} monthly instalments<br>${safe(plan.terms_note||'No additional details supplied')}</p>${plan.status==='pending_review'?`<div class="row-actions"><button class="primary" data-installment-review="approved" data-installment-id="${plan.id}">Approve request</button><button class="outline danger" data-installment-review="declined" data-installment-id="${plan.id}">Decline</button></div>`:''}</article>`;
  }).join('')||'<p>No instalment requests yet.</p>';
  host.querySelectorAll('[data-installment-review]').forEach(button=>button.addEventListener('click',async()=>{
    const decision=button.dataset.installmentReview;
    const label=decision==='approved'?'approve':'decline';
    if(!confirm(`Are you sure you want to ${label} this instalment request?`))return;
    try{await act('review_installment',{id:button.dataset.installmentId,status:decision});await loadDashboard();}
    catch(error){alert(error.message);}
  }));
}

// ---------- deliveries and promotional campaigns ----------
function renderDeliveries(){
  const host=$('deliveryAdminList'); if(!host)return;
  host.innerHTML=(dashboardData.deliveries||[]).map(d=>`<article class="record"><strong>${safe(d.delivery_code)} · ${safe(d.customer_name)}</strong><small>${safe(d.order_code)} · ${safe(d.customer_phone)}</small><p>${safe(d.carrier)} · ${safe(d.status)}${d.estimated_delivery?' · ETA '+safe(d.estimated_delivery):''}</p><p>${safe(d.delivery_note||'')}</p><button class="outline" data-delivery-edit="${d.id}">Edit delivery update</button></article>`).join('')||'<p>No deliveries recorded yet.</p>';
  host.querySelectorAll('[data-delivery-edit]').forEach(b=>b.addEventListener('click',()=>{const d=dashboardData.deliveries.find(x=>x.id===b.dataset.deliveryEdit),f=$('deliveryAdminForm');['id','delivery_code','order_code','customer_name','customer_phone','carrier','status','tracking_url','delivery_note','estimated_delivery'].forEach(k=>f.elements[k].value=d[k]||'');f.scrollIntoView({behavior:'smooth'});}));
}
$('deliveryAdminForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget;const d=Object.fromEntries(new FormData(f));if(!d.id)delete d.id;
  try{await act('save_delivery',d);$('deliveryAdminMessage').textContent='Delivery record saved. Share the delivery code and registered phone number with the customer.';f.reset();f.elements.carrier.value='KINKO delivery';await loadDashboard();}
  catch(err){$('deliveryAdminMessage').textContent=err.message;}
});
function renderCampaigns(){
  const host=$('campaignList');if(!host)return;
  host.innerHTML=(dashboardData.campaigns||[]).map(c=>`<article class="record"><strong>${safe(c.title)}</strong><small>${c.is_active?'Published':'Hidden'}${c.code?' · Code: '+safe(c.code):''}</small><p>${safe(c.message)}</p><div class="row-actions"><button class="outline" data-campaign-edit="${c.id}">Edit</button><button class="outline danger" data-campaign-delete="${c.id}">Delete</button></div></article>`).join('')||'<p>No campaigns created yet.</p>';
  host.querySelectorAll('[data-campaign-edit]').forEach(b=>b.addEventListener('click',()=>{const c=dashboardData.campaigns.find(x=>x.id===b.dataset.campaignEdit),f=$('campaignForm');['id','title','message','code'].forEach(k=>f.elements[k].value=c[k]||'');f.elements.is_active.checked=!!c.is_active;f.elements.starts_at.value=c.starts_at?new Date(c.starts_at).toISOString().slice(0,16):'';f.elements.ends_at.value=c.ends_at?new Date(c.ends_at).toISOString().slice(0,16):'';f.scrollIntoView({behavior:'smooth'});}));
  host.querySelectorAll('[data-campaign-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('Delete this campaign?'))return;try{await act('delete_campaign',{id:b.dataset.campaignDelete});await loadDashboard();}catch(err){alert(err.message);}}));
}
$('campaignForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f));d.is_active=f.elements.is_active.checked;if(!d.id)delete d.id;
  try{await act('save_campaign',d);$('campaignMessage').textContent='Campaign saved.';f.reset();await loadDashboard();}
  catch(err){$('campaignMessage').textContent=err.message;}
});

(async()=>{token=sessionStorage.getItem('kinko_admin_token')||'';if(token){$('loginView').classList.add('hidden');$('dashboardView').classList.remove('hidden');await loadDashboard();}})();
