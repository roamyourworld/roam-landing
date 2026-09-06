import { createClient } from '@supabase/supabase-js';

/* global process */

function readSupabaseUrl() {
  return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}

function bearerToken(req) {
  const raw = Array.isArray(req.headers?.authorization)
    ? req.headers.authorization[0]
    : req.headers?.authorization;
  const match = typeof raw === 'string' ? raw.match(/^Bearer\s+(\S+)$/i) : null;
  return match?.[1] ?? null;
}

function authClient() {
  const url = readSupabaseUrl();
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !key) throw new Error('Provider authentication is not configured');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function serviceClient() {
  const url = readSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) throw new Error('Provider budget authority is not configured');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${key}` } },
  });
}

export function requireGet(req, res) {
  if ((req.method ?? 'GET').toUpperCase() === 'GET') return true;
  res.setHeader('Allow', 'GET');
  res.status(405).json({ error: 'Method not allowed' });
  return false;
}

export async function authenticateProviderCaller(req, res) {
  const token = bearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  try {
    const { data, error } = await authClient().auth.getUser(token);
    if (error || !data.user?.id) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    return { userId: data.user.id };
  } catch {
    res.status(503).json({ error: 'Authentication temporarily unavailable' });
    return null;
  }
}

export async function consumeProviderBudget(res, userId, routeClass, cost) {
  try {
    const { data, error } = await serviceClient().rpc('consume_provider_budget', {
      p_user_id: userId,
      p_route_class: routeClass,
      p_cost: cost,
    });
    if (error || !data || typeof data.allowed !== 'boolean') {
      res.status(503).json({ error: 'Provider access temporarily unavailable' });
      return false;
    }
    if (!data.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, Number(data.retry_after_seconds) || 1)));
      res.status(429).json({ error: 'Too many place requests. Please try again shortly.' });
      return false;
    }
    return true;
  } catch {
    res.status(503).json({ error: 'Provider access temporarily unavailable' });
    return false;
  }
}
