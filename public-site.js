(() => {
  const env = window.SATURN_ENV || {};
  let base = (env.SUPABASE_URL || '').replace(/\/$/, '');
  let key = env.SUPABASE_ANON_KEY || '';
  const apiBase = (env.API_BASE_URL || '').replace(/\/$/, '');
  async function loadPublicConfig() {
    if (base && key) return true;
    try {
      const response = await fetch(`${apiBase}/api/public-config`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Supabase sem configuração pública.');
      base = (data.SUPABASE_URL || '').replace(/\/$/, ''); key = data.SUPABASE_ANON_KEY || '';
      return Boolean(base && key);
    } catch (error) { console.info('CMS Saturn não conectado:', error.message); return false; }
  }
  const $ = selector => document.querySelector(selector);
  const node = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
  const supabaseGet = async (table, query) => {
    const response = await fetch(`${base}/rest/v1/${table}?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`Falha ao carregar ${table}`);
    return response.json();
  };
  let publishedPlayers = [];
  const activeGame = () => $('.roster-tab.active')?.dataset.roster === 'fivem' ? 'FiveM' : 'Fortnite';
  function renderPlayers() {
    const panel = $('.roster-panel'); if (!panel) return;
    const game = activeGame(); const people = publishedPlayers.filter(player => player.game.toLowerCase() === game.toLowerCase());
    if (!people.length) return; // Preserve the prepared, non-fabricated empty state.
    const grid = node('div', 'live-roster-grid');
    people.forEach(player => {
      const card = node('article', 'live-player-card');
      const visual = node('div', 'live-player-image');
      if (player.avatar_url) { const image = node('img'); image.src = player.avatar_url; image.alt = `Foto de ${player.nickname}`; visual.append(image); }
      else { const placeholder = node('div', 'live-avatar-placeholder'); const logo = node('img'); logo.src = 'assets/logo-saturn.png'; logo.alt = ''; placeholder.append(logo); visual.append(placeholder); }
      visual.append(node('span', 'live-game-tag', player.game.toUpperCase()));
      const copy = node('div', 'live-player-copy'); copy.append(node('span', 'tiny-label', player.role || `ROSTER · ${player.game.toUpperCase()}`));
      copy.append(node('h3', '', player.nickname));
      if (player.real_name) copy.append(node('div', 'live-real-name', player.real_name));
      if (player.bio) copy.append(node('p', '', player.bio));
      if (Array.isArray(player.stats) && player.stats.length) { const stats = node('ul', 'live-stats'); player.stats.forEach(value => stats.append(node('li', '', value))); copy.append(stats); }
      const links = node('div', 'live-player-links');
      Object.entries(player.socials || {}).filter(([, url]) => /^https:\/\//i.test(url || '')).forEach(([label, url]) => { const link = node('a', '', label === 'stream' ? 'Assistir ↗' : 'Rede social ↗'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; links.append(link); });
      if (links.childElementCount) copy.append(links);
      card.append(visual, copy); grid.append(card);
    });
    panel.replaceChildren(grid);
  }
  function renderMaps(maps) {
    if (!maps.length) return;
    const grid = $('.maps-grid'); grid.replaceChildren();
    maps.forEach((map, index) => {
      const card = node('article', 'map-card map-card-large'); const art = node('div', `map-art ${map.game.toLowerCase().includes('five') ? 'map-art-fivem' : 'map-art-fortnite'}`);
      if (map.image_url) { const image = node('img', 'map-background-image'); image.src = map.image_url; image.alt = `Apresentação: ${map.name}`; art.append(image); }
      if (map.video_url && /^https:\/\//i.test(map.video_url)) { const video = node('a', 'map-video-link', '▶ VER VÍDEO'); video.href = map.video_url; video.target = '_blank'; video.rel = 'noopener noreferrer'; art.append(video); }
      art.append(node('span', 'map-code', `PROJECT / ${String(index + 1).padStart(3, '0')}`)); art.append(node('span', 'map-game', map.game.toUpperCase())); art.append(node('div', 'map-symbol', 'S'));
      const state = node('div', 'map-soon'); state.append(document.createTextNode(map.category || 'SATURN MAPS')); const title = node('b', '', map.price != null ? Number(map.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : (map.published ? 'DETALHES' : 'EM BREVE')); state.append(node('br')); state.append(title); art.append(state);
      const info = node('div', 'map-info'); const details = node('div'); details.append(node('span', 'tiny-label', `${map.game.toUpperCase()} · ${map.category || 'SATURN MAPS'}`)); details.append(node('h3', '', map.name)); details.append(node('p', '', map.description));
      if (Array.isArray(map.features) && map.features.length) { const features = node('div', 'map-feature-tags'); map.features.forEach(feature => features.append(node('span', '', feature))); details.append(features); }
      if (map.digital_delivery) details.append(node('p', 'map-delivery', `Entrega digital: ${map.digital_delivery}`));
      const action = map.purchase_url && /^https:\/\//i.test(map.purchase_url) ? node('a', 'map-action', '↗') : node('button', 'map-action', '↗');
      action.setAttribute('aria-label', map.purchase_url ? 'Abrir link de compra do mapa' : 'Detalhes do mapa');
      if (action.tagName === 'A') { action.href = map.purchase_url; action.target = '_blank'; action.rel = 'noopener noreferrer'; }
      else action.addEventListener('click', () => window.dispatchEvent(new CustomEvent('saturn:map-info', { detail: map })));
      info.append(details, action); card.append(art, info); grid.append(card);
    });
  }
  async function loadPublicData() {
    try {
      const [contentRows, products, maps, players] = await Promise.all([
        supabaseGet('site_content', 'select=value&key=eq.home&limit=1'),
        supabaseGet('products', 'select=*&id=eq.jersey-oficial&published=eq.true&limit=1'),
        supabaseGet('maps', 'select=*&published=eq.true&order=sort_order.asc'),
        supabaseGet('players', 'select=*&published=eq.true&order=sort_order.asc')
      ]);
      const content = contentRows?.[0]?.value || {};
      if (Object.keys(content).length) window.dispatchEvent(new CustomEvent('saturn:content', { detail: content }));
      const product = products?.[0];
      if (product) {
        window.dispatchEvent(new CustomEvent('saturn:product', { detail: product }));
        const images = product.images || [];
        if (images[0]?.src) {
          const front = images[0].src;
          const hero = $('.art-frame img'); if (hero) { hero.src = front; hero.alt = images[0].alt || product.name; }
          const card = $('.product-visual img'); if (card) { card.src = front; card.alt = images[0].alt || product.name; }
        }
        if (images[1]?.src) { const back = $('.aside-image img'); if (back) { back.src = images[1].src; back.alt = images[1].alt || product.name; } }
        const available = product.stock === null || product.stock === undefined ? 'Disponibilidade: consultar equipe' : (product.stock > 0 ? `Disponível: ${product.stock} unidade(s)` : 'Indisponível');
        const availability = $('.availability'); if (availability) availability.lastChild.textContent = ` ${available}`;
      }
      renderMaps(maps || []);
      publishedPlayers = players || []; renderPlayers();
    } catch (error) { console.info('Saturn CMS ficará com o conteúdo estático até a conexão ser configurada.', error.message); }
  }
  async function initialize() {
    if (!(await loadPublicConfig())) {
      window.dispatchEvent(new CustomEvent('saturn:checkout-state', { detail: { enabled: false } }));
      return; // Conteúdo estático continua visível quando Supabase ainda não foi configurado.
    }
    document.querySelectorAll('.roster-tab').forEach(tab => tab.addEventListener('click', () => setTimeout(renderPlayers, 0)));
    window.addEventListener('saturn:map-info', event => {
      const map = event.detail || {};
      const toast = document.querySelector('.toast'); if (!toast) return;
      toast.textContent = `${map.name}: ${map.description}${map.digital_delivery ? ` Entrega: ${map.digital_delivery}` : ''}`;
      toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 3500);
    });
    loadPublicData();
    fetch(`${apiBase}/api/health`).then(response => response.ok ? response.json() : null).then(data => {
      window.dispatchEvent(new CustomEvent('saturn:checkout-state', { detail: { enabled: Boolean(data?.checkoutEnabled && data?.mercadoPagoConfigured && data?.supabaseConfigured) } }));
    }).catch(() => window.dispatchEvent(new CustomEvent('saturn:checkout-state', { detail: { enabled: false } })));
  }
  initialize();
})();
