// Safe public bootstrap: only the Supabase project URL and browser anon/publishable key are exposed.
// Never return SUPABASE_SERVICE_ROLE_KEY or payment credentials from this endpoint.
module.exports = function publicConfig(_req, res) {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!url || !anonKey) return res.status(503).json({ error: 'Configure SUPABASE_URL e SUPABASE_ANON_KEY nas Environment Variables da Vercel (Preview e Production).' });
  return res.status(200).json({ SUPABASE_URL: url, SUPABASE_ANON_KEY: anonKey });
};
