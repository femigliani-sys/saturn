const crypto = require('crypto');

const rateBuckets = new Map();
function env() {
  return {
    supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    mpToken: process.env.MERCADOPAGO_ACCESS_TOKEN || '',
    webhookSecret: process.env.MERCADOPAGO_WEBHOOK_SECRET || '',
    siteUrl: (process.env.PUBLIC_SITE_URL || '').replace(/\/$/, ''),
    checkoutEnabled: process.env.MP_CHECKOUT_ENABLED === 'true'
  };
}
function sendJson(res, status, payload) { return res.status(status).json(payload); }
function header(req, name) { return req.get ? req.get(name) : req.headers?.[name.toLowerCase()]; }
function queryValue(req, key) {
  if (req.query && req.query[key] !== undefined) return req.query[key];
  try { return new URL(req.url, 'https://local.invalid').searchParams.get(key); } catch { return null; }
}
async function supabase(pathname, options = {}) {
  const c = env();
  if (!c.supabaseUrl || !c.serviceKey) throw new Error('Supabase do servidor ainda não configurado.');
  const response = await fetch(`${c.supabaseUrl}${pathname}`, {
    ...options,
    headers: { apikey: c.serviceKey, Authorization: `Bearer ${c.serviceKey}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.text(); let data = null;
  try { data = body ? JSON.parse(body) : null; } catch { data = body; }
  if (!response.ok) throw new Error(data?.message || data?.details || data?.hint || `Supabase respondeu ${response.status}`);
  return data;
}
function rateLimit(req) {
  const now = Date.now(), key = req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
  const current = rateBuckets.get(key) || { start: now, count: 0 };
  if (now - current.start > 60_000) { current.start = now; current.count = 0; }
  current.count++; rateBuckets.set(key, current);
  return current.count <= 20;
}
async function health(_req, res) {
  const c = env();
  return sendJson(res, 200, { ok: true, supabaseConfigured: Boolean(c.supabaseUrl && c.serviceKey), mercadoPagoConfigured: Boolean(c.mpToken), checkoutEnabled: c.checkoutEnabled });
}
async function createPreference(req, res) {
  const c = env(); let orderIds = [];
  try {
    if (!rateLimit(req)) return sendJson(res, 429, { error: 'Muitas tentativas. Aguarde um minuto e tente novamente.' });
    if (!c.checkoutEnabled) return sendJson(res, 503, { error: 'Checkout ainda não foi liberado pela equipe.' });
    if (!c.supabaseUrl || !c.serviceKey || !c.mpToken || !c.siteUrl) return sendJson(res, 503, { error: 'Checkout pendente de configuração do servidor.' });
    let items = Array.isArray(req.body?.items) ? req.body.items : [{ product_id: req.body?.product_id, size: req.body?.size, quantity: req.body?.quantity || 1 }];
    if (!items.length || items.length > 10) return sendJson(res, 400, { error: 'O carrinho precisa ter de 1 a 10 linhas.' });
    items = items.map(item => ({ product_id: item.product_id, size: typeof item.size === 'string' ? item.size.trim() : '', quantity: Number(item.quantity) }));
    if (items.some(item => item.product_id !== 'jersey-oficial' || !item.size || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10)) return sendJson(res, 400, { error: 'Produto, tamanho ou quantidade inválidos.' });
    const combined = new Map();
    for (const item of items) combined.set(item.size, (combined.get(item.size) || 0) + item.quantity);
    items = [...combined.entries()].map(([size, quantity]) => ({ product_id: 'jersey-oficial', size, quantity }));
    if (items.some(item => item.quantity > 10)) return sendJson(res, 400, { error: 'Quantidade por tamanho acima do limite.' });

    const products = await supabase('/rest/v1/products?select=*&id=eq.jersey-oficial&published=eq.true&limit=1');
    const product = products?.[0];
    if (!product) return sendJson(res, 404, { error: 'Produto indisponível.' });
    if (!Number.isFinite(Number(product.price)) || Number(product.price) <= 0) return sendJson(res, 409, { error: 'Preço ainda não foi confirmado.' });
    if (!Array.isArray(product.sizes) || items.some(item => !product.sizes.includes(item.size))) return sendJson(res, 400, { error: 'Tamanho indisponível. Atualize a página e escolha um tamanho válido.' });
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
    if (product.stock !== null && product.stock !== undefined && Number(product.stock) < totalQuantity) return sendJson(res, 409, { error: 'Estoque insuficiente para a quantidade selecionada.' });

    const unitPrice = Number(product.price);
    const orderRows = items.map(item => ({ product_id: product.id, product_name: product.name, size: item.size, quantity: item.quantity, unit_price: unitPrice, total: Math.round(unitPrice * item.quantity * 100) / 100, currency: 'BRL', status: 'pending' }));
    const inserted = await supabase('/rest/v1/orders', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(orderRows) });
    orderIds = (inserted || []).map(row => row.id);
    if (!orderIds.length || orderIds.length !== orderRows.length) throw new Error('Não foi possível registrar o pedido pendente.');

    const preference = {
      items: items.map(item => ({ id: product.id, title: `${product.name} — tamanho ${item.size}`, quantity: item.quantity, currency_id: 'BRL', unit_price: unitPrice, description: `Tamanho ${item.size}` })),
      external_reference: orderIds[0], metadata: { order_id: orderIds[0], order_ids: orderIds.join(','), product_id: product.id },
      statement_descriptor: 'SATURN ESP',
      back_urls: { success: `${c.siteUrl}/checkout-result.html?status=success`, pending: `${c.siteUrl}/checkout-result.html?status=pending`, failure: `${c.siteUrl}/checkout-result.html?status=failure` },
      auto_return: 'approved', notification_url: `${c.siteUrl}/api/mercadopago/webhook`
    };
    const mpResponse = await fetch('https://api.mercadopago.com/checkout/preferences', { method: 'POST', headers: { Authorization: `Bearer ${c.mpToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(preference) });
    const mpData = await mpResponse.json().catch(() => ({}));
    if (!mpResponse.ok || !mpData.id) throw new Error(mpData.message || 'O Mercado Pago não aceitou a preferência.');
    await supabase(`/rest/v1/orders?id=in.(${orderIds.map(encodeURIComponent).join(',')})`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ provider_preference_id: mpData.id, updated_at: new Date().toISOString() }) });
    const checkoutUrl = /^TEST-/i.test(c.mpToken) ? (mpData.sandbox_init_point || mpData.init_point) : mpData.init_point;
    if (!checkoutUrl) throw new Error('O Mercado Pago não retornou um link de checkout.');
    return sendJson(res, 200, { init_point: checkoutUrl, order_id: orderIds[0] });
  } catch (error) {
    if (orderIds.length && env().supabaseUrl && env().serviceKey) {
      try { await supabase(`/rest/v1/orders?id=in.(${orderIds.map(encodeURIComponent).join(',')})`, { method: 'DELETE' }); } catch {}
    }
    console.error('[checkout]', error.message);
    return sendJson(res, 500, { error: error.message || 'Não foi possível iniciar o checkout.' });
  }
}
function validMpSignature(req) {
  const c = env(); if (!c.webhookSecret) return false;
  const signature = header(req, 'x-signature') || '', requestId = header(req, 'x-request-id') || '';
  const ts = signature.match(/(?:^|,)\s*ts=([^,]+)/)?.[1], v1 = signature.match(/(?:^|,)\s*v1=([^,]+)/)?.[1];
  const paymentId = String(queryValue(req, 'data.id') || req.body?.data?.id || '').toLowerCase();
  if (!ts || !v1 || !paymentId || !requestId) return false;
  const expected = crypto.createHmac('sha256', c.webhookSecret).update(`id:${paymentId};request-id:${requestId};ts:${ts};`).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(v1, 'hex'), Buffer.from(expected, 'hex')); } catch { return false; }
}
async function mercadoPagoWebhook(req, res) {
  try {
    if (!validMpSignature(req)) return res.status(401).send('invalid signature');
    const c = env(), paymentId = String(queryValue(req, 'data.id') || req.body?.data?.id || '');
    if (!c.mpToken || !paymentId) return res.status(400).send('missing payment');
    const response = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: `Bearer ${c.mpToken}` } });
    const payment = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error('Falha ao consultar pagamento no Mercado Pago.');
    const orderId = payment.external_reference || payment.metadata?.order_id;
    const metadataIds = String(payment.metadata?.order_ids || '').split(',').filter(id => /^[0-9a-f-]{36}$/i.test(id));
    const ids = metadataIds.length ? metadataIds : (orderId ? [orderId] : []);
    if (!ids.length) return res.status(200).send('no order reference');
    const allowed = new Set(['approved','rejected','cancelled','refunded','in_process','pending']);
    const status = allowed.has(payment.status) ? payment.status : 'pending';
    await supabase(`/rest/v1/orders?id=in.(${ids.map(encodeURIComponent).join(',')})`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status, provider_payment_id: String(payment.id), customer_email: payment.payer?.email || null, updated_at: new Date().toISOString() }) });
    return res.status(200).send('ok');
  } catch (error) { console.error('[mercadopago webhook]', error.message); return res.status(500).send('webhook error'); }
}
module.exports = { health, createPreference, mercadoPagoWebhook };
