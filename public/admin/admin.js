// Rydo admin panel — plain JS, no build step.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const ago = (iso) => {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
const ICON = { bike: '🏍️', scooter: '🛵', car: '🚗' };
const DOC_NAME = { license: 'Driving licence', aadhaar: 'Aadhaar card' };

let token = localStorage.getItem('rydoAdminToken');
// Who is logged in: { role: 'super' | 'company', company, plans, graceDays } from /api/admin/me
let me = null;
const isSuper = () => me?.role === 'super';
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—');

// Where the Rydo server is (web/admin/config.js). Empty = same address as this page.
const API = (window.RYDO_API || '').replace(/\/$/, '');

async function api(method, url, body) {
  // The free host sleeps when unused; tell the admin why the first request is slow.
  const slow = setTimeout(() => toast('Starting the Rydo server. This can take about a minute…', false, 60000), 4000);
  const res = await fetch(API + url, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('Can’t reach the Rydo server. Check your internet and try again.'); })
    .finally(() => { clearTimeout(slow); if (toast.sticky) hideToast(); });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.endsWith('/login')) { logout(); throw new Error('Session expired'); }
  if (!res.ok) throw new Error(data.error?.message || 'Request failed');
  return data;
}

function hideToast() { toast.sticky = false; $('#toast').className = 'toast'; }
function toast(msg, bad = false, ms = 2600) {
  toast.sticky = ms > 10000;
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast show${bad ? ' bad' : ''}`;
  clearTimeout(toast.t);
  toast.t = setTimeout(hideToast, ms);
}

// ---------- auth ----------
function showApp(on) {
  $('#login').classList.toggle('hidden', on);
  $('#app').classList.toggle('hidden', !on);
}
function logout() {
  token = null; me = null;
  localStorage.removeItem('rydoAdminToken');
  clearInterval(start.timer); clearInterval(start.notifTimer);
  showApp(false);
}

// Shows what this login may see: the super admin gets Companies; a company admin gets its plan banner.
function applyRole() {
  const c = me.company;
  $$('.super-only').forEach((el) => el.classList.toggle('hidden', !isSuper()));
  $('#whoami').innerHTML = isSuper()
    ? '<b>Rydo owner</b>Your branch and partner companies'
    : `<b>${esc(c.name)}</b>${esc(c.planName || '')} plan · ends ${fmtDate(c.planEndsAt)}`;
  $('#settingsTitle').textContent = isSuper() ? 'Branch settings' : 'Company settings';
  $('#phoneLabel').textContent = isSuper() ? 'Support phone (Call button)' : 'Phone (riders call this)';
  const banner = $('#planBanner');
  let text = ''; let kind = '';
  if (!isSuper()) {
    const graceLeft = c.daysLeft + me.graceDays;
    if (!c.live) { text = `Your plan ended on ${fmtDate(c.planEndsAt)}. Your vehicles are hidden from the Rydo app. Call Rydo to renew.`; kind = 'bad'; }
    else if (c.daysLeft < 0) { text = `Your plan ended on ${fmtDate(c.planEndsAt)}. Your vehicles will be hidden from the app in ${graceLeft} day${graceLeft === 1 ? '' : 's'}. Call Rydo to renew.`; kind = 'bad'; }
    else if (c.daysLeft <= 7) text = `Your ${c.planName} plan ends on ${fmtDate(c.planEndsAt)} (${c.daysLeft} day${c.daysLeft === 1 ? '' : 's'} left). Call Rydo to renew so riders keep seeing your vehicles.`;
  }
  banner.textContent = text;
  banner.className = `plan-banner ${kind}`;
  banner.classList.toggle('hidden', !text);
}
async function loadMe() { me = await api('GET', '/api/admin/me'); applyRole(); }
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const r = await api('POST', '/api/admin/login', { username: f.get('username'), password: f.get('password') });
    token = r.token;
    localStorage.setItem('rydoAdminToken', token);
    $('#loginError').textContent = '';
    start();
  } catch (err) { $('#loginError').textContent = err.message; }
});
$('#logout').addEventListener('click', logout);

// ---------- routing ----------
const pages = { dashboard: loadDashboard, bookings: loadBookings, customers: loadCustomers, vehicles: loadVehicles, settings: loadSettings, companies: loadCompanies };
function route() {
  if (!token || !me) return; // logged out: nothing to load
  let page = location.hash.slice(1) || 'dashboard';
  if (page === 'companies' && !isSuper()) page = 'dashboard';
  $$('.page').forEach((p) => p.classList.toggle('hidden', p.id !== `page-${page}`));
  $$('nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
  (pages[page] || loadDashboard)();
}
window.addEventListener('hashchange', route);

// ---------- dashboard & live map ----------
let liveMap; let liveLayer;
async function loadDashboard() {
  const [s, live] = await Promise.all([api('GET', '/api/admin/stats'), api('GET', '/api/admin/live')]);
  const tiles = [
    ['Active bookings', s.activeBookings, true], ['Waiting for approval', s.pendingBookings], ['Booked today', s.todayBookings],
    ['Customers', s.customers], ...(s.pendingDocuments ? [['Documents to verify', s.pendingDocuments]] : []), ['Vehicles shown in app', `${s.visibleVehicles}/${s.vehicles}`],
    ['Revenue (completed)', rupee(s.revenueCompleted)],
    ...(isSuper() ? [['Partner companies live', s.companies], ...(s.companiesEndingSoon ? [['Plans ending this week', s.companiesEndingSoon]] : [])] : []),
  ];
  $('#stats').innerHTML = tiles.map(([l, v, hot], i) => `<div class="stat${hot ? ' hot' : ''}" style="animation-delay:${i * 40}ms"><div class="label">${l}</div><div class="value">${v}</div></div>`).join('');
  setBadge(s.pendingBookings);
  drawLive(live);
}
function setBadge(n) { const b = $('#pendingBadge'); b.textContent = n; b.classList.toggle('hidden', !n); }

function drawLive({ branch, riders }) {
  if (!window.L) { $('#liveMap').innerHTML = '<p class="empty">Map could not load (no internet?).</p>'; return; }
  if (!liveMap) {
    liveMap = L.map('liveMap').setView([branch.lat, branch.lng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(liveMap);
    liveLayer = L.layerGroup().addTo(liveMap);
  }
  setTimeout(() => liveMap.invalidateSize(), 50);
  liveLayer.clearLayers();
  L.circle([branch.lat, branch.lng], { radius: branch.radiusKm * 1000, color: '#ff2e6e', fillColor: '#ff2e6e', fillOpacity: 0.06, weight: 2, dashArray: '6 6' }).addTo(liveLayer);
  L.marker([branch.lat, branch.lng], { icon: L.divIcon({ className: 'branch-marker', html: '🏪', iconSize: [34, 34] }) }).bindPopup(`<b>${esc(branch.name)}</b>`).addTo(liveLayer);
  riders.forEach((r) => {
    if (!r.location) return;
    L.marker([r.location.lat, r.location.lng], { icon: L.divIcon({ className: 'rider-marker', html: ICON[r.vehicle?.type] || '📍', iconSize: [36, 36] }) })
      .bindPopup(`<b>${esc(r.customer?.name || 'Customer')}</b><br>${esc(r.customer?.phone)}<br>${esc(r.vehicle?.brand)} ${esc(r.vehicle?.name)} · ${esc(r.code)}<br><span class="pill ${esc(r.status)}">${esc(r.status)}</span><br><small>Updated ${ago(r.location.at)}</small><br><a href="https://maps.google.com/?q=${r.location.lat},${r.location.lng}" target="_blank" rel="noopener">Open in Google Maps</a>`)
      .addTo(liveLayer);
  });
}

// ---------- bookings ----------
let bookingStatus = 'active';
$('#bookingFilter').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  bookingStatus = b.dataset.status;
  $$('#bookingFilter .chip').forEach((c) => c.classList.toggle('on', c === b));
  loadBookings();
});
const NEXT = {
  pending: [['confirmed', 'Approve', 'green'], ['rejected', 'Reject', 'red']],
  confirmed: [['ongoing', 'Handed over', 'blue'], ['cancelled', 'Cancel', 'red']],
  ongoing: [['completed', 'Returned', 'green']],
};
async function loadBookings() {
  const { bookings } = await api('GET', `/api/admin/bookings?status=${bookingStatus}`);
  setBadge(bookings.filter((b) => b.status === 'pending').length || undefined);
  $('#bookingTable').innerHTML = `<thead><tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th>Plan</th><th>Pickup</th><th>Amount</th><th>Status</th><th>Location</th><th></th></tr></thead><tbody>${
    bookings.length ? bookings.map((b, i) => {
      const loc = b.customer?.lastLocation || b.pickup;
      return `<tr style="animation-delay:${i * 25}ms">
        <td><div class="who">${esc(b.code)}</div><div class="muted">${when(b.createdAt)}</div></td>
        <td><a href="#" class="who" data-customer="${esc(b.userId)}">${esc(b.customer?.name || 'Customer')}</a><div><a href="tel:+91${esc(b.customer?.phone)}">📞 ${esc(b.customer?.phone)}</a></div></td>
        <td>${ICON[b.vehicle?.type] || ''} ${esc(b.vehicle?.brand)} ${esc(b.vehicle?.name)}</td>
        <td>${b.quantity} ${b.plan === 'hourly' ? 'hr' : 'day'}${b.quantity > 1 ? 's' : ''}</td>
        <td>${when(b.startAt)}<div class="muted">till ${when(b.endAt)}</div></td>
        <td>${rupee(b.amount)}<div class="muted">+ ${rupee(b.deposit)} deposit</div></td>
        <td><span class="pill ${b.status}">${b.status}</span></td>
        <td>${loc ? `<a target="_blank" rel="noopener" href="https://maps.google.com/?q=${loc.lat},${loc.lng}">📍 Map</a><div class="muted">${b.pickup?.distanceKm ?? '?'} km · ${ago(loc.at || b.createdAt)}</div>` : '—'}</td>
        <td><div class="row-actions">${(NEXT[b.status] || []).map(([s, label, c]) => `<button class="btn small ${c}" data-booking="${b.id}" data-status="${s}">${label}</button>`).join('')}</div></td>
      </tr>`;
    }).join('') : '<tr><td colspan="9" class="empty">No bookings here yet</td></tr>'
  }</tbody>`;
}
$('#bookingTable').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-customer]');
  if (c) { e.preventDefault(); return openCustomer(c.dataset.customer); }
  const b = e.target.closest('[data-booking]'); if (!b) return;
  if (['rejected', 'cancelled'].includes(b.dataset.status) && !confirm(`Mark this booking as ${b.dataset.status}?`)) return;
  try { await api('PATCH', `/api/admin/bookings/${b.dataset.booking}`, { status: b.dataset.status }); toast(`Booking ${b.dataset.status}`); loadBookings(); } catch (err) { toast(err.message, true); }
});

// ---------- customers ----------
let customers = [];
async function loadCustomers() {
  ({ customers } = await api('GET', '/api/admin/customers'));
  renderCustomers();
}
const docPill = (d) => (d ? `<span class="pill ${d.status}">${d.status}</span>` : '<span class="pill missing">missing</span>');
const hasDocs = (c) => Boolean(c.documents.license || c.documents.aadhaar);
function renderCustomers() {
  const q = $('#customerSearch').value.trim().toLowerCase();
  const docs = customers.some(hasDocs); // ID columns only appear if someone uploaded ID photos
  const list = customers.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  $('#customerTable').innerHTML = `<thead><tr><th>Customer</th>${docs ? '<th>Licence</th><th>Aadhaar</th>' : ''}<th>Bookings</th><th>Last location</th><th>Joined</th><th></th></tr></thead><tbody>${
    list.length ? list.map((c, i) => `<tr style="animation-delay:${i * 25}ms">
      <td><div class="who">${esc(c.name || 'Customer')} ${c.activeBookingId ? '<span class="pill ongoing">riding</span>' : ''}</div><div class="muted">${esc(c.phone)}</div></td>
      ${docs ? `<td>${docPill(c.documents.license)}</td><td>${docPill(c.documents.aadhaar)}</td>` : ''}
      <td>${c.totalBookings}</td>
      <td>${c.lastLocation ? `<a target="_blank" rel="noopener" href="https://maps.google.com/?q=${c.lastLocation.lat},${c.lastLocation.lng}">📍 Map</a> <span class="muted">${ago(c.lastLocation.at)}</span>` : '—'}</td>
      <td class="muted">${when(c.createdAt)}</td>
      <td><button class="btn small ghost" data-customer="${c.id}">${docs ? 'View documents' : 'Details'}</button></td>
    </tr>`).join('') : '<tr><td colspan="7" class="empty">No customers yet</td></tr>'
  }</tbody>`;
}
$('#customerSearch').addEventListener('input', renderCustomers);
$('#customerTable').addEventListener('click', (e) => { const b = e.target.closest('[data-customer]'); if (b) openCustomer(b.dataset.customer); });

async function openCustomer(id) {
  if (!customers.length || !customers.find((c) => c.id === id)) ({ customers } = await api('GET', '/api/admin/customers'));
  const c = customers.find((x) => x.id === id); if (!c) return;
  const dlg = $('#customerDialog');
  $('#customerDetail').innerHTML = `
    <div class="card-head"><h3>${esc(c.name || 'Customer')}</h3><button class="btn small ghost" data-close>Close</button></div>
    <div class="kv"><span>Phone</span><span><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></span>
      <span>Joined</span><span>${when(c.createdAt)}</span>
      <span>Bookings</span><span>${c.totalBookings}</span>
      <span>Last location</span><span>${c.lastLocation ? `<a target="_blank" rel="noopener" href="https://maps.google.com/?q=${c.lastLocation.lat},${c.lastLocation.lng}">${c.lastLocation.lat.toFixed(5)}, ${c.lastLocation.lng.toFixed(5)}</a> (${ago(c.lastLocation.at)})` : '—'}</span></div>
    ${hasDocs(c) ? `<div class="docs">${['license', 'aadhaar'].map((t) => `
      <div class="doc"><b>${DOC_NAME[t]}</b> ${docPill(c.documents[t])}
        ${c.documents[t] ? `<img data-doc="${t}" alt="${DOC_NAME[t]}" />
          <div class="row-actions"><button class="btn small green" data-verify="${t}" data-s="verified">Verify</button><button class="btn small red" data-verify="${t}" data-s="rejected">Reject</button></div>`
        : '<div class="none">Not uploaded</div>'}
      </div>`).join('')}</div>` : ''}`;
  dlg.showModal();
  // Documents are private: fetch with the admin token, then show as a blob URL.
  for (const img of $$('img[data-doc]', dlg)) {
    const res = await fetch(`${API}/api/admin/customers/${c.id}/documents/${img.dataset.doc}`, { headers: { authorization: `Bearer ${token}` } });
    if (res.ok) { img.src = URL.createObjectURL(await res.blob()); img.onclick = () => window.open(img.src); }
  }
  dlg.onclick = async (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
    const v = e.target.closest('[data-verify]'); if (!v) return;
    try {
      await api('PATCH', `/api/admin/customers/${c.id}/documents/${v.dataset.verify}`, { status: v.dataset.s });
      toast(`${DOC_NAME[v.dataset.verify]} ${v.dataset.s}`);
      ({ customers } = await api('GET', '/api/admin/customers'));
      dlg.close(); renderCustomers(); openCustomer(c.id);
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- vehicles ----------
let vehicles = [];
async function loadVehicles() {
  ({ vehicles } = await api('GET', '/api/admin/vehicles'));
  // A partner's plan caps the fleet size; show how much is used.
  const max = me?.company?.maxUnits;
  let quota = $('#vehicleQuota');
  if (!quota) { quota = document.createElement('span'); quota.id = 'vehicleQuota'; quota.className = 'muted'; $('#addVehicle').before(quota); }
  const used = vehicles.reduce((n, v) => n + (v.units || 0), 0);
  quota.textContent = max ? `${used} of ${max} vehicles on your ${me.company.planName} plan` : '';
  $('#vehicleGrid').innerHTML = vehicles.map((v, i) => `
    <div class="vcard${v.visible ? '' : ' off'}" style="animation-delay:${i * 35}ms">
      <div class="vimg">${v.image ? `<img src="${esc(API + v.image)}" alt="" />` : ICON[v.type]}</div>
      <div class="vbody">
        <div class="muted">${esc(v.brand)} · ${esc(v.type)}</div>
        <div class="title">${esc(v.name)}</div>
        <div class="price">${rupee(v.pricePerHour)}/hr · ${rupee(v.pricePerDay)}/day</div>
        <div class="muted">${v.availableUnits} of ${v.units} available</div>
      </div>
      <div class="vfoot">
        <label class="switch"><input type="checkbox" data-toggle="${v.id}" ${v.visible ? 'checked' : ''} /> <span>${v.visible ? 'Shown' : 'Hidden'}</span></label>
        <div class="row-actions"><button class="btn small ghost" data-edit="${v.id}">Edit</button><button class="btn small red" data-del="${v.id}">Delete</button></div>
      </div>
    </div>`).join('') || '<p class="empty">No vehicles yet. Add your first one.</p>';
}
$('#vehicleGrid').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]'); if (ed) return openVehicle(vehicles.find((v) => v.id === ed.dataset.edit));
  const del = e.target.closest('[data-del]');
  if (del) {
    const v = vehicles.find((x) => x.id === del.dataset.del);
    if (!confirm(`Delete ${v.brand} ${v.name}? This cannot be undone. (Tip: use the switch to just hide it.)`)) return;
    try { await api('DELETE', `/api/admin/vehicles/${v.id}`); toast('Vehicle deleted'); loadVehicles(); } catch (err) { toast(err.message, true); }
  }
});
$('#vehicleGrid').addEventListener('change', async (e) => {
  const t = e.target.closest('[data-toggle]'); if (!t) return;
  try { await api('PATCH', `/api/admin/vehicles/${t.dataset.toggle}`, { visible: t.checked }); toast(t.checked ? 'Now shown in app' : 'Hidden from app'); loadVehicles(); } catch (err) { toast(err.message, true); t.checked = !t.checked; }
});

let editing = null; let pendingImage = null;
function openVehicle(v) {
  editing = v || null; pendingImage = null;
  const f = $('#vehicleForm'); f.reset();
  $('#vehicleDialogTitle').textContent = v ? `Edit ${v.brand} ${v.name}` : 'Add vehicle';
  $('#vehicleError').textContent = '';
  if (v) {
    for (const k of ['type', 'brand', 'name', 'pricePerHour', 'pricePerDay', 'deposit', 'units', 'fuel', 'transmission', 'seats', 'cc']) if (f.elements[k]) f.elements[k].value = v[k] ?? '';
    f.elements.features.value = (v.features || []).join(', ');
    f.elements.visible.checked = v.visible;
  }
  const p = $('#vehiclePreview');
  p.classList.toggle('hidden', !v?.image); if (v?.image) p.src = API + v.image;
  $('#vehicleDialog').showModal();
}
$('#addVehicle').addEventListener('click', () => openVehicle(null));
$('#vehicleCancel').addEventListener('click', () => $('#vehicleDialog').close());
// Photos are stored in the database, so shrink them first (a phone photo becomes roughly 100-300 KB).
async function shrinkPhoto(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // JPEG has no transparency
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
$('#vehicleForm').elements.image.addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    pendingImage = await shrinkPhoto(file);
    $('#vehicleError').textContent = '';
    const p = $('#vehiclePreview'); p.src = pendingImage; p.classList.remove('hidden');
  } catch { $('#vehicleError').textContent = 'This photo can’t be opened. Please use a JPG or PNG.'; }
});
$('#vehicleForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const body = {};
  for (const k of ['type', 'brand', 'name', 'pricePerHour', 'pricePerDay', 'deposit', 'units', 'fuel', 'transmission', 'seats', 'cc', 'features']) body[k] = f.elements[k].value;
  body.visible = f.elements.visible.checked;
  if (pendingImage) body.imageBase64 = pendingImage;
  try {
    if (editing) await api('PATCH', `/api/admin/vehicles/${editing.id}`, body); else await api('POST', '/api/admin/vehicles', body);
    $('#vehicleDialog').close(); toast(editing ? 'Vehicle updated' : 'Vehicle added'); loadVehicles();
  } catch (err) { $('#vehicleError').textContent = err.message; }
});

// ---------- settings ----------
let settingsMap; let branchMarker; let radiusCircle;
async function loadSettings() {
  const { settings } = await api('GET', '/api/admin/settings');
  const f = $('#settingsForm');
  for (const [k, v] of Object.entries(settings)) if (f.elements[k]) f.elements[k].value = v;
  if (!window.L) return;
  if (!settingsMap) {
    settingsMap = L.map('settingsMap');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(settingsMap);
    settingsMap.on('click', (e) => { f.elements.branchLat.value = e.latlng.lat.toFixed(6); f.elements.branchLng.value = e.latlng.lng.toFixed(6); drawBranch(); });
    f.addEventListener('input', drawBranch);
  }
  syncRadius(settings.serviceRadiusKm);
  savedRadius = settings.serviceRadiusKm;
  setTimeout(() => { settingsMap.invalidateSize(); fitRadius(); }, 50);
}

let savedRadius = null;
function syncRadius(km) {
  const f = $('#settingsForm');
  km = Number(km);
  if (!Number.isFinite(km)) return;
  f.elements.serviceRadiusKm.value = km;
  $('#radiusSlider').value = Math.min(30, km);
  $('#radiusLabel').textContent = km;
  $$('#radiusPresets .chip').forEach((c) => c.classList.toggle('on', Number(c.dataset.km) === km));
  if (settingsMap) drawBranch();
}
function fitRadius() { if (radiusCircle) settingsMap.fitBounds(radiusCircle.getBounds(), { padding: [20, 20] }); }
$('#radiusSlider').addEventListener('input', (e) => syncRadius(e.target.value));
$('#radiusSlider').addEventListener('change', fitRadius);
$('#radiusPresets').addEventListener('click', (e) => { const c = e.target.closest('[data-km]'); if (c) { syncRadius(c.dataset.km); fitRadius(); } });
$('#settingsForm').elements.serviceRadiusKm.addEventListener('change', (e) => { syncRadius(e.target.value); fitRadius(); });
function drawBranch() {
  const f = $('#settingsForm');
  const ll = [Number(f.elements.branchLat.value), Number(f.elements.branchLng.value)];
  if (!ll.every(Number.isFinite)) return;
  branchMarker?.remove(); radiusCircle?.remove();
  branchMarker = L.marker(ll).addTo(settingsMap);
  radiusCircle = L.circle(ll, { radius: Number(f.elements.serviceRadiusKm.value || 0) * 1000, color: '#ff2e6e', fillOpacity: 0.08 }).addTo(settingsMap);
}
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target));
  try {
    const { settings } = await api('PUT', '/api/admin/settings', body);
    const changed = savedRadius !== null && savedRadius !== settings.serviceRadiusKm;
    savedRadius = settings.serviceRadiusKm;
    toast(changed ? `Service area is now ${settings.serviceRadiusKm} km — live in the app` : 'Settings saved');
  } catch (err) { toast(err.message, true); }
});

// ---------- partner companies (super admin) ----------
let companies = []; let plans = {}; let editingCompany = null;
let companyMap; let companyMarker; let companyCircle;
const PERIOD_NAME = { '1m': '1 month', '3m': '3 months', '1y': '1 year' };
const PERIOD_MONTHS = { '1m': 1, '3m': 3, '1y': 12 };
const istDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
const addMonths = (iso, n) => { const d = new Date(iso); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString(); };

function companyState(c) {
  if (c.status === 'suspended') return ['suspended', 'Paused'];
  if (!c.live) return ['expired', 'Plan ended · hidden'];
  if (c.daysLeft < 0) return ['ending', `Ended · hides in ${c.daysLeft + (me?.graceDays ?? 3)} d`];
  if (c.daysLeft <= 7) return ['ending', `Ends in ${c.daysLeft} d`];
  return ['active', 'Active'];
}
const needsRenewal = (c) => c.status === 'active' && c.daysLeft <= 7;

async function loadCompanies() {
  const r = await api('GET', '/api/admin/companies');
  companies = r.companies.filter((c) => !c.isMain); plans = r.plans;
  $('#graceDays').textContent = me?.graceDays ?? 3;
  const soon = companies.filter(needsRenewal);
  const badge = $('#endingBadge'); badge.textContent = soon.length; badge.classList.toggle('hidden', !soon.length);
  $('#endingSoon').classList.toggle('hidden', !soon.length);
  $('#endingSoon').innerHTML = soon.length ? `⏰ Plans to renew: ${soon.map((c) => `${esc(c.name)} (${c.daysLeft < 0 ? `ended ${fmtDate(c.planEndsAt)}` : `ends ${fmtDate(c.planEndsAt)}`}, 📞 <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>)`).join(' · ')}` : '';
  $('#companyTable').innerHTML = `<thead><tr><th>Company</th><th>Contact</th><th>Login ID</th><th>Plan</th><th>Plan ends</th><th>Active rides</th><th></th></tr></thead><tbody>${
    companies.length ? companies.map((c, i) => {
      const [cls, label] = companyState(c);
      return `<tr style="animation-delay:${i * 25}ms">
        <td><div class="who">${esc(c.name)}</div><div class="muted">${esc(c.address || '—')} · ${c.radiusKm} km area</div></td>
        <td>${esc(c.ownerName || '—')}<div><a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a></div></td>
        <td><code>${esc(c.username)}</code></td>
        <td>${esc(c.planName || '—')}<div class="muted">${c.units} of ${c.maxUnits ?? '∞'} vehicles</div></td>
        <td>${fmtDate(c.planEndsAt)}<div><span class="pill ${cls}">${label}</span></div></td>
        <td>${c.activeBookings}</td>
        <td><div class="row-actions">
          <button class="btn small green" data-pay="${c.id}">Payment</button>
          <button class="btn small ghost" data-editc="${c.id}">Edit</button>
          <button class="btn small ${c.status === 'suspended' ? 'blue' : 'red'}" data-pause="${c.id}">${c.status === 'suspended' ? 'Resume' : 'Pause'}</button>
        </div></td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">No partner companies yet. Add the first one.</td></tr>'
  }</tbody>`;
  $('#planTable').innerHTML = `<thead><tr><th>Plan</th><th>Vehicles</th><th>1 month</th><th>3 months</th><th>1 year</th></tr></thead><tbody>${
    Object.values(plans).map((p) => `<tr><td><b>${esc(p.name)}</b></td><td>${p.maxUnits ? `Up to ${p.maxUnits}` : 'No limit'}</td><td>${rupee(p.prices['1m'])}</td><td>${rupee(p.prices['3m'])}</td><td>${rupee(p.prices['1y'])}</td></tr>`).join('')
  }</tbody>`;
}

$('#companyTable').addEventListener('click', async (e) => {
  const find = (id) => companies.find((c) => c.id === id);
  const ed = e.target.closest('[data-editc]'); if (ed) return openCompany(find(ed.dataset.editc));
  const pay = e.target.closest('[data-pay]'); if (pay) return openPayment(find(pay.dataset.pay));
  const pause = e.target.closest('[data-pause]');
  if (pause) {
    const c = find(pause.dataset.pause);
    const to = c.status === 'suspended' ? 'active' : 'suspended';
    if (to === 'suspended' && !confirm(`Pause ${c.name}? Their vehicles disappear from the app and their admin login stops working until you resume them.`)) return;
    try { await api('PATCH', `/api/admin/companies/${c.id}`, { status: to }); toast(to === 'active' ? `${c.name} resumed` : `${c.name} paused`); loadCompanies(); } catch (err) { toast(err.message, true); }
  }
});

function fillPlanOptions(select, chosen) {
  select.innerHTML = Object.entries(plans).map(([k, p]) => `<option value="${k}">${esc(p.name)} · ${p.maxUnits ? `up to ${p.maxUnits} vehicles` : 'no limit'}</option>`).join('');
  select.value = chosen || 'starter';
}

function openCompany(c) {
  editingCompany = c || null;
  const f = $('#companyForm'); f.reset();
  $('#companyDialogTitle').textContent = c ? `Edit ${c.name}` : 'Add company';
  $('#companyError').textContent = '';
  fillPlanOptions($('#companyPlan'), c?.plan);
  f.elements.password.required = !c;
  $('#companyPasswordLabel').textContent = c ? 'New password (leave empty to keep it)' : 'Password (at least 8 characters)';
  $('#companyPlanHint').textContent = c ? 'To extend a paid plan, use the Payment button instead of changing the date.' : 'New companies start with 2 free months. Record payments with the Payment button.';
  if (c) {
    const map = { branchName: c.name, ownerName: c.ownerName, supportPhone: c.phone, licenceNumber: c.licenceNumber, branchAddress: c.address, openingHours: c.openingHours, serviceRadiusKm: c.radiusKm, branchLat: c.lat, branchLng: c.lng, username: c.username };
    for (const [k, v] of Object.entries(map)) f.elements[k].value = v ?? '';
    f.elements.planEndsAt.value = istDay(c.planEndsAt);
  } else {
    f.elements.planEndsAt.value = istDay(addMonths(new Date().toISOString(), 2));
  }
  $('#companyDialog').showModal();
  if (!window.L) return;
  if (!companyMap) {
    companyMap = L.map('companyMap');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(companyMap);
    companyMap.on('click', (ev) => { f.elements.branchLat.value = ev.latlng.lat.toFixed(6); f.elements.branchLng.value = ev.latlng.lng.toFixed(6); drawCompany(); });
    ['branchLat', 'branchLng', 'serviceRadiusKm'].forEach((k) => f.elements[k].addEventListener('input', drawCompany));
  }
  companyMarker?.remove(); companyCircle?.remove(); companyMarker = null; companyCircle = null;
  setTimeout(() => {
    companyMap.invalidateSize();
    if (c) { drawCompany(); companyMap.fitBounds(companyCircle.getBounds(), { padding: [20, 20] }); } else companyMap.setView([26.9124, 75.7873], 11); // Jaipur
  }, 60);
}
function drawCompany() {
  const f = $('#companyForm');
  const ll = [Number(f.elements.branchLat.value), Number(f.elements.branchLng.value)];
  if (!ll.every(Number.isFinite) || !f.elements.branchLat.value) return;
  companyMarker?.remove(); companyCircle?.remove();
  companyMarker = L.marker(ll).addTo(companyMap);
  companyCircle = L.circle(ll, { radius: Number(f.elements.serviceRadiusKm.value || 0) * 1000, color: '#3b6cf6', fillOpacity: 0.08 }).addTo(companyMap);
}
$('#addCompany').addEventListener('click', () => openCompany(null));
$('#companyCancel').addEventListener('click', () => $('#companyDialog').close());
$('#companyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = {};
  for (const k of ['branchName', 'ownerName', 'supportPhone', 'licenceNumber', 'branchAddress', 'openingHours', 'serviceRadiusKm', 'branchLat', 'branchLng', 'username', 'plan']) body[k] = f.elements[k].value;
  if (f.elements.password.value) body.password = f.elements.password.value;
  // The plan runs to the end of the chosen day in India; only sent when changed.
  if (!editingCompany || f.elements.planEndsAt.value !== istDay(editingCompany.planEndsAt)) body.planEndsAt = `${f.elements.planEndsAt.value}T23:59:59+05:30`;
  try {
    if (editingCompany) await api('PATCH', `/api/admin/companies/${editingCompany.id}`, body); else await api('POST', '/api/admin/companies', body);
    $('#companyDialog').close();
    toast(editingCompany ? 'Company updated' : `Company added. Give them the login ID "${body.username.toLowerCase()}" and the password.`, false, editingCompany ? 2600 : 6000);
    loadCompanies();
  } catch (err) { $('#companyError').textContent = err.message; }
});

// Payments: extends the plan from its current end date (or today, if it has ended).
let payingCompany = null; let amountTyped = false;
async function openPayment(c) {
  payingCompany = c; amountTyped = false;
  const f = $('#paymentForm'); f.reset();
  $('#paymentTitle').textContent = `Record payment · ${c.name}`;
  $('#paymentError').textContent = '';
  fillPlanOptions($('#paymentPlan'), c.plan);
  updatePaymentHint();
  $('#paymentDialog').showModal();
  $('#paymentHistory').textContent = 'Loading…';
  try {
    const { payments } = await api('GET', `/api/admin/companies/${c.id}/payments`);
    $('#paymentHistory').innerHTML = payments.length ? `<ul class="payments">${payments.map((p) => `<li>${fmtDate(p.at)}: ${rupee(p.amount)} by ${esc(p.method)} · ${esc(plans[p.plan]?.name || p.plan)}, ${PERIOD_NAME[p.period]} (to ${fmtDate(p.to)})${p.note ? ` · ${esc(p.note)}` : ''}</li>`).join('')}</ul>` : 'No payments yet.';
  } catch (err) { $('#paymentHistory').textContent = err.message; }
}
function updatePaymentHint() {
  const f = $('#paymentForm'); const c = payingCompany;
  const plan = plans[f.elements.plan.value]; const period = f.elements.period.value;
  if (!amountTyped) f.elements.amount.value = f.elements.method.value === 'Free offer' ? 0 : plan.prices[period];
  const from = c.planEndsAt && new Date(c.planEndsAt) > new Date() ? c.planEndsAt : new Date().toISOString();
  $('#paymentHint').textContent = `${plan.name} plan will run until ${fmtDate(addMonths(from, PERIOD_MONTHS[period]))}. List price ${rupee(plan.prices[period])} for ${PERIOD_NAME[period]}.`;
}
$('#paymentForm').addEventListener('change', (e) => { if (e.target.name !== 'amount' && e.target.name !== 'note') updatePaymentHint(); });
$('#paymentForm').elements.amount.addEventListener('input', () => { amountTyped = true; });
$('#paymentCancel').addEventListener('click', () => $('#paymentDialog').close());
$('#paymentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target));
  try {
    const r = await api('POST', `/api/admin/companies/${payingCompany.id}/payments`, body);
    $('#paymentDialog').close();
    toast(`Payment saved. ${payingCompany.name}'s plan now ends ${fmtDate(r.company.planEndsAt)}.`, false, 5000);
    loadCompanies();
  } catch (err) { $('#paymentError').textContent = err.message; }
});

// ---------- notifications ----------
// Polls the API; a new booking or a customer cancellation pops an alert card, plays a chime,
// rings the bell and (if allowed) shows a desktop notification.
let seenIds = null; // null until the first load, so old alerts don't pop on page open
let notifications = [];
const NOTIF_ICON = { booking_created: '🛵', booking_cancelled: '❌', phone_updated: '📱' };
const needsCall = (n) => n.type === 'booking_created' || n.type === 'phone_updated';

async function pollNotifications() {
  if (!token) return;
  const r = await api('GET', '/api/admin/notifications');
  notifications = r.notifications;
  const count = $('#bellCount');
  count.textContent = r.unread > 99 ? '99+' : r.unread;
  count.classList.toggle('hidden', !r.unread);
  if (seenIds) {
    const fresh = notifications.filter((n) => !seenIds.has(n.id)).reverse();
    if (fresh.length) {
      fresh.forEach(popAlert);
      chime();
      $('#bell').classList.remove('ring'); void $('#bell').offsetWidth; $('#bell').classList.add('ring');
      const page = location.hash.slice(1) || 'dashboard';
      if (pages[page] && !['settings', 'companies'].includes(page)) pages[page]().catch(() => {});
    }
  }
  seenIds = new Set(notifications.map((n) => n.id));
  renderNotifications();
}

function renderNotifications() {
  $('#enableDesktop').classList.toggle('hidden', !('Notification' in window) || Notification.permission !== 'default');
  $('#notifList').innerHTML = notifications.length ? notifications.map((n) => `
    <div class="notif${n.read ? '' : ' unread'}" data-n="${n.id}">
      <div class="ic ${n.type}">${NOTIF_ICON[n.type] || '🔔'}</div>
      <div><div class="t">${esc(n.title)} · ${esc(n.code)}</div><div class="d">${esc(n.text)}</div><div class="muted">${ago(n.at)}</div></div>
    </div>`).join('') : '<p class="empty">No notifications yet</p>';
}

function popAlert(n) {
  // The old card would still dial the old number
  if (n.type === 'phone_updated') $$('#alerts .alert').filter((x) => x.dataset.booking === n.bookingId).forEach((x) => x.remove());
  const el = document.createElement('div');
  el.dataset.booking = n.bookingId;
  el.className = `alert ${n.type}`;
  el.innerHTML = `<div class="t">${NOTIF_ICON[n.type] || '🔔'} ${esc(n.title)} · ${esc(n.code)}</div><button class="x" title="Close">×</button>
    <div class="d">${esc(n.text)}</div>
    <div class="acts">${needsCall(n) ? `<a class="btn small green" href="tel:+91${esc(n.customerPhone)}">📞 Call customer</a>` : ''}<button class="btn small ghost" data-open>View bookings</button></div>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.querySelector('.x').onclick = close;
  el.querySelector('[data-open]').onclick = () => { openBookingsFor(n); close(); };
  $('#alerts').prepend(el);
  // New bookings and changed numbers stay until closed (someone has to call the customer); cancellations fade after 15 s.
  if (!needsCall(n)) setTimeout(close, 15000);
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    const dn = new Notification(`Rydo · ${n.title}`, { body: n.text, icon: 'logo.svg', tag: n.id });
    dn.onclick = () => { window.focus(); openBookingsFor(n); };
  }
}

function openBookingsFor(n) {
  bookingStatus = { booking_cancelled: 'cancelled', phone_updated: 'active' }[n.type] || 'pending';
  $$('#bookingFilter .chip').forEach((c) => c.classList.toggle('on', c.dataset.status === bookingStatus));
  if (location.hash === '#bookings') loadBookings(); else location.hash = '#bookings';
}

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.4);
    });
  } catch { /* browsers block sound until the page has been clicked once */ }
}

$('#bell').addEventListener('click', (e) => { e.stopPropagation(); $('#notifPanel').classList.toggle('hidden'); renderNotifications(); });
document.addEventListener('click', (e) => { if (!e.target.closest('#notifPanel')) $('#notifPanel').classList.add('hidden'); });
$('#markRead').addEventListener('click', async () => { await api('POST', '/api/admin/notifications/read', {}); pollNotifications(); });
$('#enableDesktop').addEventListener('click', async () => { await Notification.requestPermission(); renderNotifications(); });
$('#notifList').addEventListener('click', async (e) => {
  const row = e.target.closest('[data-n]'); if (!row) return;
  const n = notifications.find((x) => x.id === row.dataset.n);
  await api('POST', '/api/admin/notifications/read', { ids: [n.id] }).catch(() => {});
  $('#notifPanel').classList.add('hidden');
  openBookingsFor(n); pollNotifications();
});

// ---------- start ----------
async function start() {
  showApp(true);
  try { await loadMe(); } catch (err) { if (token) toast(err.message, true); return; } // a 401 already logged out
  clearInterval(start.timer);
  clearInterval(start.notifTimer);
  seenIds = null;
  pollNotifications().catch(() => {});
  start.notifTimer = setInterval(() => pollNotifications().catch(() => {}), 5000);
  route();
  start.timer = setInterval(() => {
    if (!token || document.hidden) return;
    start.ticks = (start.ticks || 0) + 1;
    if (start.ticks % 6 === 0) loadMe().catch(() => {}); // plan banner stays current
    const page = location.hash.slice(1) || 'dashboard';
    if (page === 'dashboard') loadDashboard().catch(() => {});
    if (page === 'bookings') loadBookings().catch(() => {});
  }, 10000);
}
if (token) start(); else showApp(false);
