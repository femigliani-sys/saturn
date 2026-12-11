(() => {
  const env = window.SATURN_ENV || {};
  let base = (env.SUPABASE_URL || '').replace(/\/$/, '');
  let anon = env.SUPABASE_ANON_KEY || '';
  const apiBase = (env.API_BASE_URL || '').replace(/\/$/, '');
  const SESSION_KEY = 'saturn_admin_session_v1';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  let session = null, productRecord = null, players = [], maps = [], homeContent = {}, editingPlayerAvatar = '', editingMapImage = '';

  const note = (message, ok = false) => { const el = $('#dashboard-message'); el.textContent = message; el.style.color = ok ? '#83db9d' : '#ff9b76'; setTimeout(() => { if (el.textContent === message) el.textContent = ''; }, 4500); };
  const loginNote = message => { $('#login-message').textContent = message; };
  async function loadPublicConfig() {
    if (base && anon) return true;
    try {
      const response = await fetch(`${apiBase}/api/public-config`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Configuração pública do Supabase ausente.');
      base = (data.SUPABASE_URL || '').replace(/\/$/, ''); anon = data.SUPABASE_ANON_KEY || '';
      if (!base || !anon) throw new Error('A Vercel não retornou SUPABASE_URL e SUPABASE_ANON_KEY.');
      return true;
    } catch (error) {
      loginNote(error.message || 'Configure SUPABASE_URL e SUPABASE_ANON_KEY na Vercel.');
      return false;
    }
  }
  const requireConfig = () => { if (!base || !anon) throw new Error('Configure SUPABASE_URL e SUPABASE_ANON_KEY em runtime-config.js ou nas Environment Variables da Vercel.'); };
  const headers = (extra = {}) => ({ apikey: anon, Authorization: `Bearer ${session?.access_token || anon}`, ...extra });
  const persistSession = value => { session = value; localStorage.setItem(SESSION_KEY, JSON.stringify(value)); };
  const clearSession = () => { session = null; localStorage.removeItem(SESSION_KEY); };
  const parseResponse = async response => { const raw = await response.text(); let data = null; try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; } if (!response.ok) throw new Error(data?.message || data?.msg || data?.error_description || data?.error || `Supabase respondeu ${response.status}`); return data; };
  async function refreshSession() {
    if (!session?.refresh_token) throw new Error('Sessão expirada. Entre novamente.');
    const response = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
    const data = await parseResponse(response); persistSession({ ...data, expires_at: Date.now() + (data.expires_in || 3600) * 1000 });
  }
  async function api(path, options = {}, retried = false) {
    requireConfig();
    if (session?.refresh_token && session.expires_at && session.expires_at < Date.now() + 60000 && !retried) await refreshSession();
    const response = await fetch(`${base}${path}`, { ...options, headers: headers({ ...(options.headers || {}) }) });
    if (response.status === 401 && !retried && session?.refresh_token) { await refreshSession(); return api(path, options, true); }
    return parseResponse(response);
  }
  const rest = (table, query = '') => `/rest/v1/${table}${query ? `?${query}` : ''}`;
  const queryParam = value => encodeURIComponent(value);
  async function verifyAdmin() {
    const user = await api('/auth/v1/user');
    if (user?.app_metadata?.role !== 'admin') { clearSession(); throw new Error('Esta conta não tem perfil de administrador. Peça ao responsável para habilitar o papel admin no Supabase.'); }
    session.user = user; persistSession(session); return user;
  }
  function showDashboard(user) {
    $('#login-view').hidden = true; $('#dashboard-view').hidden = false; $('#header-user').hidden = false; $('#user-email').textContent = user.email || 'Administrador';
  }
  function showLogin() { $('#login-view').hidden = false; $('#dashboard-view').hidden = true; $('#header-user').hidden = true; }
  async function login(email, password) {
    if (!(await loadPublicConfig())) throw new Error('Configuração pública do Supabase não encontrada.');
    requireConfig();
    const response = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const data = await parseResponse(response); persistSession({ ...data, expires_at: Date.now() + (data.expires_in || 3600) * 1000 });
    return verifyAdmin();
  }
  async function upload(file, directory) {
    if (!file) return '';
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WebP.');
    if (file.size > 10 * 1024 * 1024) throw new Error('A imagem precisa ter até 10 MB.');
    const clean = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    const path = `${directory}/${Date.now()}-${crypto.randomUUID()}-${clean}`;
    const response = await fetch(`${base}/storage/v1/object/saturn-assets/${path}`, { method: 'POST', headers: headers({ 'Content-Type': file.type, 'x-upsert': 'false' }), body: file });
    await parseResponse(response);
    return `${base}/storage/v1/object/public/saturn-assets/${path}`;
  }
  async function getRows(table, query = 'select=*') { return api(rest(table, query)); }
  async function upsert(table, row, conflict = 'id') {
    return api(rest(table, `on_conflict=${queryParam(conflict)}`), { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(row) });
  }
  async function removeRow(table, query) { return api(rest(table, query), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); }

  // Login and session bootstrap
  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('button[type=submit]'); button.disabled = true; loginNote('Validando credenciais…');
    try { const user = await login($('#email').value.trim(), $('#password').value); showDashboard(user); await loadAll(); }
    catch (error) { clearSession(); loginNote(error.message); }
    finally { button.disabled = false; }
  });
  $('#signout').addEventListener('click', async () => { try { if (session?.access_token) await fetch(`${base}/auth/v1/logout`, { method: 'POST', headers: headers() }); } catch {} clearSession(); showLogin(); $('#password').value = ''; });
  async function boot() {
    if (!(await loadPublicConfig())) { showLogin(); return; }
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    try { session = JSON.parse(raw); const user = await verifyAdmin(); showDashboard(user); await loadAll(); }
    catch (error) { clearSession(); showLogin(); loginNote(error.message); }
  }

  // Tabs
  $$('.tab').forEach(tab => tab.addEventListener('click', () => {
    $$('.tab').forEach(item => item.classList.toggle('active', item === tab));
    $$('.panel').forEach(panel => panel.classList.toggle('active', panel.id === `panel-${tab.dataset.panel}`));
  }));
  async function loadAll() {
    $('#dashboard-message').textContent = '';
    try { await Promise.all([loadProduct(), loadPlayers(), loadMaps(), loadContent(), loadOrders()]); }
    catch (error) { note(error.message); }
  }

  // Jersey editor
  async function loadProduct() {
    const rows = await getRows('products', 'select=*&id=eq.jersey-oficial&limit=1'); productRecord = rows?.[0] || null;
    $('#product-id').value = productRecord?.id || 'jersey-oficial';
    $('#product-name').value = productRecord?.name || 'Jersey Oficial Saturn';
    $('#product-description').value = productRecord?.description || '';
    $('#product-price').value = productRecord?.price ?? '';
    $('#product-sizes').value = (productRecord?.sizes || []).join(', ');
    $('#product-stock').value = productRecord?.stock ?? '';
    $('#product-published').checked = productRecord?.published ?? true;
    const images = productRecord?.images || [];
    preview('#jersey-front-preview', images[0]?.src || 'assets/jersey-frente.png');
    preview('#jersey-back-preview', images[1]?.src || 'assets/jersey-costas.png');
  }
  function preview(selector, src) { const image = $(selector); image.src = src; image.classList.toggle('visible', Boolean(src)); }
  $('#jersey-front-file').addEventListener('change', e => e.target.files[0] && preview('#jersey-front-preview', URL.createObjectURL(e.target.files[0])));
  $('#jersey-back-file').addEventListener('change', e => e.target.files[0] && preview('#jersey-back-preview', URL.createObjectURL(e.target.files[0])));
  $('#product-form').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true; $('#product-status').textContent = 'Salvando…';
    try {
      const images = [...(productRecord?.images || [{ src: 'assets/jersey-frente.png', alt: 'Jersey Saturn frente' }, { src: 'assets/jersey-costas.png', alt: 'Jersey Saturn costas' }])];
      const front = $('#jersey-front-file').files[0], back = $('#jersey-back-file').files[0];
      if (front) images[0] = { src: await upload(front, 'jerseys'), alt: 'Jersey Saturn frente' };
      if (back) images[1] = { src: await upload(back, 'jerseys'), alt: 'Jersey Saturn costas' };
      const priceText = $('#product-price').value.trim(), stockText = $('#product-stock').value.trim();
      const row = { id: 'jersey-oficial', name: $('#product-name').value.trim(), description: $('#product-description').value.trim(), price: priceText ? Number(priceText) : null, currency: 'BRL', sizes: $('#product-sizes').value.split(',').map(x => x.trim()).filter(Boolean), stock: stockText ? Number(stockText) : null, images, published: $('#product-published').checked, updated_at: new Date().toISOString() };
      if (row.price !== null && (!Number.isFinite(row.price) || row.price < 0)) throw new Error('Informe um preço válido.');
      const result = await upsert('products', row); productRecord = result?.[0] || row; $('#jersey-front-file').value = ''; $('#jersey-back-file').value = ''; $('#product-status').textContent = 'Salvo ✓'; note('Jersey atualizada.', true);
    } catch (error) { $('#product-status').textContent = ''; note(error.message); }
    finally { button.disabled = false; }
  });

  // Player management
  const playerForm = $('#player-form');
  async function loadPlayers() {
    players = await getRows('players', 'select=*&order=sort_order.asc,updated_at.desc');
    const list = $('#player-list'); list.replaceChildren();
    if (!players.length) { const p = document.createElement('p'); p.className = 'quiet'; p.textContent = 'Nenhum perfil cadastrado. Use o formulário para adicionar um player confirmado pela equipe.'; list.append(p); return; }
    players.forEach(player => {
      const row = document.createElement('div'); row.className = 'record';
      const img = document.createElement('img'); img.src = player.avatar_url || 'assets/logo-saturn.png'; img.alt = '';
      const info = document.createElement('div'); const title = document.createElement('b'); title.textContent = player.nickname; const sub = document.createElement('small'); sub.textContent = `${player.game} · ${player.published ? 'Publicado' : 'Rascunho'}`; info.append(title, sub);
      const actions = document.createElement('div'); actions.className = 'record-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.addEventListener('click', () => editPlayer(player));
      const del = document.createElement('button'); del.type = 'button'; del.className = 'delete'; del.textContent = 'Excluir'; del.addEventListener('click', () => deletePlayer(player)); actions.append(edit, del); row.append(img, info, actions); list.append(row);
    });
  }
  function editPlayer(p) {
    $('#player-id').value = p.id; $('#player-nickname').value = p.nickname || ''; $('#player-game').value = p.game || 'Fortnite'; $('#player-real-name').value = p.real_name || ''; $('#player-role').value = p.role || ''; $('#player-bio').value = p.bio || '';
    $('#player-social-url').value = p.socials?.social || ''; $('#player-stream-url').value = p.socials?.stream || ''; $('#player-stats').value = (Array.isArray(p.stats) ? p.stats : []).join('\n'); $('#player-published').checked = Boolean(p.published); editingPlayerAvatar = p.avatar_url || ''; preview('#player-avatar-preview', editingPlayerAvatar); window.scrollTo({ top: $('#player-form').getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
  }
  $('#player-avatar-file').addEventListener('change', e => e.target.files[0] && preview('#player-avatar-preview', URL.createObjectURL(e.target.files[0])));
  $('#new-player').addEventListener('click', () => { playerForm.reset(); $('#player-id').value = ''; editingPlayerAvatar = ''; $('#player-avatar-preview').classList.remove('visible'); });
  $('#cancel-player').addEventListener('click', () => $('#new-player').click());
  playerForm.addEventListener('submit', async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true;
    try {
      let avatar = editingPlayerAvatar; const file = $('#player-avatar-file').files[0]; if (file) avatar = await upload(file, 'players');
      const row = { game: $('#player-game').value, nickname: $('#player-nickname').value.trim(), real_name: $('#player-real-name').value.trim(), role: $('#player-role').value.trim(), bio: $('#player-bio').value.trim(), avatar_url: avatar, socials: { social: $('#player-social-url').value.trim(), stream: $('#player-stream-url').value.trim() }, stats: $('#player-stats').value.split('\n').map(x => x.trim()).filter(Boolean), published: $('#player-published').checked, updated_at: new Date().toISOString() };
      if ($('#player-id').value) row.id = $('#player-id').value;
      await upsert('players', row); playerForm.reset(); editingPlayerAvatar = ''; $('#player-avatar-preview').classList.remove('visible'); await loadPlayers(); note('Perfil salvo.', true);
    } catch (error) { note(error.message); }
    finally { button.disabled = false; }
  });
  async function deletePlayer(p) { if (!confirm(`Excluir o perfil de ${p.nickname}?`)) return; try { await removeRow('players', `id=eq.${queryParam(p.id)}`); await loadPlayers(); note('Perfil excluído.', true); } catch (error) { note(error.message); } }

  // Map management
  async function loadMaps() {
    maps = await getRows('maps', 'select=*&order=sort_order.asc,updated_at.desc'); const list = $('#map-list'); list.replaceChildren();
    if (!maps.length) { const p = document.createElement('p'); p.className = 'quiet'; p.textContent = 'Nenhum mapa cadastrado.'; list.append(p); return; }
    maps.forEach(map => { const row = document.createElement('div'); row.className = 'record'; const img = document.createElement('img'); img.src = map.image_url || 'assets/logo-saturn.png'; img.alt = ''; const info = document.createElement('div'); const title = document.createElement('b'); title.textContent = map.name; const sub = document.createElement('small'); sub.textContent = `${map.game} · ${map.published ? 'Publicado' : 'Rascunho'}`; info.append(title, sub); const actions = document.createElement('div'); actions.className = 'record-actions'; const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.addEventListener('click', () => editMap(map)); const del = document.createElement('button'); del.type = 'button'; del.className = 'delete'; del.textContent = 'Excluir'; del.addEventListener('click', () => deleteMap(map)); actions.append(edit, del); row.append(img, info, actions); list.append(row); });
  }
  function editMap(map) { $('#map-id').value = map.id; $('#map-name').value = map.name || ''; $('#map-game').value = map.game || ''; $('#map-description').value = map.description || ''; $('#map-category').value = map.category || ''; $('#map-price').value = map.price ?? ''; $('#map-purchase-url').value = map.purchase_url || ''; $('#map-delivery').value = map.digital_delivery || ''; $('#map-features').value = (map.features || []).join(', '); $('#map-video-url').value = map.video_url || ''; $('#map-published').checked = Boolean(map.published); editingMapImage = map.image_url || ''; window.scrollTo({ top: $('#map-form').getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' }); }
  $('#new-map').addEventListener('click', () => { $('#map-form').reset(); $('#map-id').value = ''; editingMapImage = ''; }); $('#cancel-map').addEventListener('click', () => $('#new-map').click());
  $('#map-form').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true;
    try {
      const id = $('#map-id').value || $('#map-name').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      let imageUrl = editingMapImage; const file = $('#map-image-file').files[0]; if (file) imageUrl = await upload(file, 'maps');
      const priceText = $('#map-price').value.trim(); const row = { id, game: $('#map-game').value.trim(), name: $('#map-name').value.trim(), description: $('#map-description').value.trim(), category: $('#map-category').value.trim(), price: priceText ? Number(priceText) : null, purchase_url: $('#map-purchase-url').value.trim(), digital_delivery: $('#map-delivery').value.trim(), features: $('#map-features').value.split(',').map(x => x.trim()).filter(Boolean), image_url: imageUrl, video_url: $('#map-video-url').value.trim(), published: $('#map-published').checked, updated_at: new Date().toISOString() };
      await upsert('maps', row); $('#map-form').reset(); $('#map-id').value = ''; editingMapImage = ''; await loadMaps(); note('Projeto salvo.', true);
    } catch (error) { note(error.message); }
    finally { button.disabled = false; }
  });
  async function deleteMap(map) { if (!confirm(`Excluir “${map.name}”?`)) return; try { await removeRow('maps', `id=eq.${queryParam(map.id)}`); await loadMaps(); note('Projeto excluído.', true); } catch (error) { note(error.message); } }

  // Website texts and official social handles
  async function loadContent() {
    const rows = await getRows('site_content', 'select=*&key=eq.home&limit=1'); homeContent = rows?.[0]?.value || {};
    $('#content-announcement').value = homeContent.announcement || ''; $('#content-hero-title').value = homeContent.heroTitle || ''; $('#content-hero-subtitle').value = homeContent.heroSubtitle || ''; $('#content-about').value = homeContent.about || '';
    const socials = homeContent.socials || {}; $('#social-discord').value = socials.discord || ''; $('#social-instagram').value = socials.instagram || ''; $('#social-tiktok').value = socials.tiktok || ''; $('#social-youtube').value = socials.youtube || '';
  }
  $('#content-form').addEventListener('submit', async event => {
    event.preventDefault(); const row = { key: 'home', value: { ...homeContent, announcement: $('#content-announcement').value.trim(), heroTitle: $('#content-hero-title').value.trim(), heroSubtitle: $('#content-hero-subtitle').value.trim(), about: $('#content-about').value.trim(), socials: { discord: $('#social-discord').value.trim(), instagram: $('#social-instagram').value.trim(), tiktok: $('#social-tiktok').value.trim(), youtube: $('#social-youtube').value.trim() } }, updated_at: new Date().toISOString() };
    try { const result = await api(rest('site_content', 'on_conflict=key'), { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(row) }); homeContent = result?.[0]?.value || row.value; note('Textos e redes salvos.', true); }
    catch (error) { note(error.message); }
  });

  // Recent payment orders (only admin can read via RLS).
  async function loadOrders() {
    const rows = await getRows('orders', 'select=id,created_at,product_name,size,total,status,provider_payment_id&order=created_at.desc&limit=50');
    const body = $('#orders-body'); body.replaceChildren();
    if (!rows.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 6; td.className = 'quiet'; td.textContent = 'Nenhum pedido registrado.'; tr.append(td); body.append(tr); return; }
    rows.forEach(order => { const tr = document.createElement('tr'); const values = [new Date(order.created_at).toLocaleString('pt-BR'), order.product_name, order.size, Number(order.total).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), order.status, order.provider_payment_id || '—']; values.forEach((value, index) => { const td = document.createElement('td'); td.textContent = value; if (index === 4) { const span = document.createElement('span'); span.className = 'status-pill'; span.textContent = value; td.replaceChildren(span); } tr.append(td); }); body.append(tr); });
  }
  $('#refresh-orders').addEventListener('click', () => loadOrders().then(() => note('Pedidos atualizados.', true)).catch(error => note(error.message)));
  boot();
})();
