(() => {
  const config = window.SATURN_CONFIG || {};
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const toast = $('.toast');
  let toastTimer;
  let cart = [];
  let lastFocused = null;
  let product = config.product || {};
  let checkoutReady = false;
  let publicSocials = config.socials || {};

  const showToast = (message) => {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3100);
  };

  // Mobile menu
  const menuToggle = $('.menu-toggle');
  const nav = $('.primary-nav');
  menuToggle.addEventListener('click', () => {
    const open = menuToggle.getAttribute('aria-expanded') !== 'true';
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    nav.classList.toggle('open', open);
  });
  $$('.primary-nav a').forEach(link => link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Abrir menu');
  }));

  // Highlight current navigation section
  const navLinks = $$('.nav-link');
  const sections = navLinks.map(link => document.querySelector(link.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) navLinks.forEach(link => link.classList.toggle('active', link.hash === `#${entry.target.id}`));
    }), { rootMargin: '-30% 0px -60% 0px' });
    sections.forEach(section => observer.observe(section));
  }

  // Product details modal + image gallery
  const modal = $('#product-modal');
  const modalOpeners = $$('[data-product="jersey"]');
  const openProduct = () => {
    lastFocused = document.activeElement;
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); document.body.classList.add('no-scroll');
    $('.modal-close').focus();
  };
  const closeProduct = () => {
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.classList.remove('no-scroll');
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  };
  modalOpeners.forEach(button => button.addEventListener('click', openProduct));
  $('.modal-close').addEventListener('click', closeProduct);
  modal.addEventListener('click', e => { if (e.target === modal) closeProduct(); });
  $$('.thumb').forEach(button => button.addEventListener('click', () => {
    $$('.thumb').forEach(item => item.classList.remove('active'));
    button.classList.add('active');
    $('#gallery-image').src = button.dataset.image;
    $('#gallery-image').alt = button.dataset.alt;
  }));

  // Populate size options from the editable config.
  if (Array.isArray(product.sizes)) {
    const select = $('#size-select');
    select.innerHTML = '<option value="">Selecione um tamanho</option>' + product.sizes.map(size => `<option>${size}</option>`).join('');
  }
  if (product.name) $('#modal-title').textContent = product.name;
  if (product.description) $('.modal-product-copy > p').textContent = product.description;
  if (Array.isArray(product.images) && product.images.length >= 2) {
    $$('.thumb').forEach((button, index) => {
      const image = product.images[index];
      if (!image) return;
      button.dataset.image = image.src; button.dataset.alt = image.alt;
      $('img', button).src = image.src; $('img', button).alt = image.alt;
      if (index === 0) { $('#gallery-image').src = image.src; $('#gallery-image').alt = image.alt; }
    });
  }

  // Cart: items can be added as a preview; no payment is taken unless a real checkout is configured.
  const drawer = $('#cart-drawer');
  const scrim = $('.drawer-scrim');
  const openCart = () => { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); scrim.classList.add('open'); document.body.classList.add('no-scroll'); };
  const closeCart = () => { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); scrim.classList.remove('open'); document.body.classList.remove('no-scroll'); };
  $$('.cart-trigger').forEach(button => button.addEventListener('click', openCart));
  $('.drawer-close').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  $('#continue-shopping').addEventListener('click', () => { closeCart(); document.querySelector('#jerseys').scrollIntoView({ behavior: 'smooth' }); });

  const updateCart = () => {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    $$('.cart-count').forEach(el => el.textContent = count);
    const container = $('#cart-items');
    if (!cart.length) {
      container.innerHTML = '<div class="empty-cart"><span>＋</span><p>Seu carrinho está vazio.</p><button class="text-link" type="button" id="continue-shopping">EXPLORAR JERSEYS →</button></div>';
      $('#continue-shopping').addEventListener('click', () => { closeCart(); document.querySelector('#jerseys').scrollIntoView({ behavior: 'smooth' }); });
    } else {
      const esc = value => String(value).replace(/[&<>\"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[char]));
      const formatPrice = value => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      container.innerHTML = cart.map((item, index) => `<div class="cart-row"><img src="assets/jersey-frente.png" alt="Jersey Oficial Saturn"><div><h3>${esc(item.name)}</h3><small>Tamanho: ${esc(item.size)} · ${Number(product.price) > 0 ? formatPrice(product.price) : 'Preço: em breve'}</small><div class="cart-row-actions"><button type="button" aria-label="Diminuir quantidade" data-qty="minus" data-index="${index}">−</button><b>${item.quantity}</b><button type="button" aria-label="Aumentar quantidade" data-qty="plus" data-index="${index}">＋</button><button class="remove" type="button" data-qty="remove" data-index="${index}">Remover</button></div></div><strong>${Number(product.price) > 0 ? formatPrice(Number(product.price) * item.quantity) : 'A confirmar'}</strong></div>`).join('');
      $$('[data-qty]', container).forEach(button => button.addEventListener('click', () => {
        const index = Number(button.dataset.index), action = button.dataset.qty;
        if (action === 'plus') cart[index].quantity++;
        if (action === 'minus') cart[index].quantity--;
        if (action === 'remove' || cart[index].quantity <= 0) cart.splice(index, 1);
        updateCart();
      }));
    }
    const subtotal = Number(product.price) > 0 ? cart.reduce((sum, item) => sum + Number(product.price) * item.quantity, 0) : null;
    $('#cart-subtotal').textContent = subtotal === null ? 'A confirmar' : subtotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const checkout = $('.checkout-button'); checkout.disabled = !(checkoutReady && Number(product.price) > 0 && cart.length);
    checkout.textContent = checkout.disabled ? 'Checkout em breve' : 'Continuar para pagamento';
  };
  $('.add-cart').addEventListener('click', () => {
    const size = $('#size-select').value;
    if (product.stock !== null && product.stock !== undefined && Number(product.stock) <= 0) { showToast('Produto sem estoque disponível no momento.'); return; }
    if (!size) { showToast('Selecione um tamanho para incluir a jersey no carrinho.'); $('#size-select').focus(); return; }
    const existing = cart.find(item => item.size === size);
    if (existing) existing.quantity++;
    else cart.push({ name: product.name || 'Jersey Oficial Saturn', size, quantity: 1 });
    updateCart(); closeProduct(); openCart(); showToast('Jersey adicionada à prévia do carrinho.');
  });

  // Map cards explain that no sale/checkout has been configured.
  $$('[data-map]').forEach(button => button.addEventListener('click', () => {
    const map = (config.maps || []).find(item => item.id === button.dataset.map);
    showToast(map ? `${map.name}: ${map.status}. Detalhes e compra serão publicados em breve.` : 'Detalhes deste projeto serão publicados em breve.');
  }));
  // Roster tabs switch the prepared profile content without fabricating players.
  $$('.roster-tab').forEach(tab => tab.addEventListener('click', () => {
    $$('.roster-tab').forEach(item => { item.classList.toggle('active', item === tab); item.setAttribute('aria-selected', String(item === tab)); });
    const game = tab.dataset.roster === 'fivem' ? 'FIVEM' : 'FORTNITE';
    $('.player-details .tiny-label').textContent = `ROSTER · ${game}`;
    $('.player-details h3').innerHTML = tab.dataset.roster === 'fivem' ? 'Seu próximo<br><em>nome no servidor.</em>' : 'Seu próximo<br><em>player favorito.</em>';
    $('.player-details p').textContent = `O elenco oficial de ${game === 'FIVEM' ? 'FiveM' : 'Fortnite'} e os perfis individuais serão anunciados em breve. Acompanhe os canais da Saturn.`;
  }));

  // Social links and public CMS updates are provided by public-site.js after it loads Supabase.
  const socialKeys = { Discord: 'discord', Instagram: 'instagram', TikTok: 'tiktok', YouTube: 'youtube' };
  const applySocials = socials => {
    publicSocials = socials || {};
    $$('.contact-link').forEach(link => {
      const key = socialKeys[link.dataset.channel]; const url = key && publicSocials[key];
      if (url) { link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.dataset.connected = 'true'; }
      else { link.href = '#contato'; link.removeAttribute('target'); link.removeAttribute('rel'); link.dataset.connected = 'false'; }
    });
  };
  $$('.contact-link').forEach(link => link.addEventListener('click', event => {
    if (link.dataset.connected !== 'true') { event.preventDefault(); showToast(`Link oficial de ${link.dataset.channel} será adicionado em breve.`); }
  }));
  window.addEventListener('saturn:content', event => {
    const content = event.detail || {};
    applySocials(content.socials || {});
    if (content.announcement) $('.announcement > span:nth-child(2)').textContent = content.announcement;
    if (content.heroSubtitle) $('.hero-intro').textContent = content.heroSubtitle;
    if (content.about) $('.about-lead').textContent = content.about;
    if (content.heroTitle) {
      const target = $('.hero h1'); target.replaceChildren();
      const pieces = content.heroTitle.includes('|') ? content.heroTitle.split('|').map(x => x.trim()).filter(Boolean) : content.heroTitle.split(/(?<=\.)\s+/).map(x => x.trim()).filter(Boolean);
      pieces.forEach((piece, index) => {
        if (index) target.append(document.createElement('br'));
        const parts = piece.split(/(COMPETIR\.?|IR ALÉM\.?|ALÉM\.?)/i);
        parts.forEach(part => { if (/^(COMPETIR\.?|IR ALÉM\.?|ALÉM\.?)$/i.test(part)) { const span = document.createElement('span'); span.textContent = part; target.append(span); } else target.append(document.createTextNode(part)); });
      });
    }
  });
  window.addEventListener('saturn:product', event => {
    product = event.detail || product;
    if (product.name) { $('#modal-title').textContent = product.name; $('.product-info h3').textContent = product.name; }
    if (product.description) $('.modal-product-copy > p').textContent = product.description;
    const priceText = Number(product.price) > 0 ? Number(product.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Em breve';
    $('.product-price').textContent = priceText; $('.modal-price strong').textContent = priceText;
    const sizeSelect = $('#size-select'); const previous = sizeSelect.value;
    sizeSelect.innerHTML = '<option value="">Selecione um tamanho</option>' + (product.sizes || []).map(size => `<option>${String(size).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</option>`).join('');
    if ((product.sizes || []).includes(previous)) sizeSelect.value = previous;
    const images = product.images || [];
    images.slice(0, 2).forEach((image, index) => { const button = $$('.thumb')[index]; if (!button) return; button.dataset.image = image.src; button.dataset.alt = image.alt || product.name; $('img', button).src = image.src; if (index === 0) { $('#gallery-image').src = image.src; $('#gallery-image').alt = image.alt || product.name; } });
    updateCart();
  });
  window.addEventListener('saturn:checkout-state', event => { checkoutReady = Boolean(event.detail?.enabled); updateCart(); });
  applySocials(publicSocials);
  $('.checkout-button').addEventListener('click', async () => {
    if (!checkoutReady || !cart.length) { showToast('O checkout ainda não está liberado.'); return; }
    const button = $('.checkout-button'); button.disabled = true; button.textContent = 'Conectando ao Mercado Pago…';
    try {
      const apiBase = (window.SATURN_ENV?.API_BASE_URL || '').replace(/\/$/, '');
      const response = await fetch(`${apiBase}/api/create-preference`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cart.map(item => ({ product_id: product.id || 'jersey-oficial', size: item.size, quantity: item.quantity })) }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Não foi possível iniciar o pagamento.');
      window.location.assign(data.init_point);
    } catch (error) { showToast(error.message); updateCart(); }
  });
  $('#year').textContent = new Date().getFullYear();
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { if (modal.classList.contains('open')) closeProduct(); if (drawer.classList.contains('open')) closeCart(); }
  });
  updateCart();
})();
