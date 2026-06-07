// ============================================================
// STKR26 — Admin Service
// Solo accesible con rol ADMIN o SUPERADMIN
// ============================================================
import { supabase, FUNCTIONS_BASE } from '../lib/supabase';
import type { AdminMetrics, Payment, Profile, AuditLog } from '../types';
import { logAudit } from './analytics.service';

// ── Métricas del dashboard admin ──────────────────────────
export async function fetchAdminMetrics(): Promise<AdminMetrics> {
  const today = new Date().toISOString().split('T')[0];
  const d7 = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const d30 = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [
    { count: totalUsers },
    { count: premiumUsers },
    { data: payments },
    { count: dau },
    { count: wau },
    { count: mau },
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('premium', true),
    supabase.from('payment_intents').select('provider, amount, status, created_at').eq('status', 'completed'),
    supabase.from('analytics').select('*', { count: 'exact', head: true }).eq('event', 'app_open').gte('created_at', today),
    supabase.from('analytics').select('*', { count: 'exact', head: true }).eq('event', 'app_open').gte('created_at', d7),
    supabase.from('analytics').select('*', { count: 'exact', head: true }).eq('event', 'app_open').gte('created_at', d30),
  ]);

  const pays = (payments || []) as Payment[];
  const totalRevenue = pays.reduce((a, p) => a + (p.amount || 2500), 0) / 100;
  const stripeRevenue = pays.filter((p) => p.provider === 'stripe').reduce((a, p) => a + (p.amount || 2500), 0) / 100;
  const mpRevenue = pays.filter((p) => p.provider === 'mercadopago').reduce((a, p) => a + (p.amount || 2500), 0) / 100;

  const todayPays = pays.filter((p) => p.created_at?.startsWith(today));
  const todayRevenue = todayPays.reduce((a, p) => a + (p.amount || 2500), 0) / 100;

  const tu = totalUsers || 0;
  const pu = premiumUsers || 0;

  return {
    totalUsers: tu,
    premiumUsers: pu,
    totalRevenue,
    todayRevenue,
    dau: dau || 0,
    wau: wau || 0,
    mau: mau || 0,
    stripeRevenue,
    mpRevenue,
    conversionRate: tu ? Math.round((pu / tu) * 100) : 0,
    retentionRate: mau && wau ? Math.round(((wau || 0) / (mau || 1)) * 100) : 0,
  };
}

// ── Listar usuarios ─────────────────────────────────────────
export async function fetchUsers(
  limit = 50,
  offset = 0,
  search?: string
): Promise<Profile[]> {
  let query = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.or(`email.ilike.%${search}%,name.ilike.%${search}%`);
  }

  const { data } = await query;
  return (data || []) as Profile[];
}

// ── Activar premium manualmente ────────────────────────────
export async function activatePremium(
  userId: string,
  email: string
): Promise<boolean> {
  const { error } = await supabase.from('profiles').update({
    premium: true,
    payment_verified: true,
    payment_provider: 'admin',
    payment_verified_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', userId);

  if (error) return false;

  await logAudit('admin_activate_premium', { userId, email });
  return true;
}

// ── Desactivar premium ──────────────────────────────────────
export async function deactivatePremium(userId: string): Promise<boolean> {
  const { error } = await supabase.from('profiles').update({
    premium: false,
    payment_verified: false,
    updated_at: new Date().toISOString(),
  }).eq('id', userId);

  if (error) return false;

  await logAudit('admin_deactivate_premium', { userId });
  return true;
}

// ── Cambiar rol de usuario ──────────────────────────────────
export async function setUserRole(
  userId: string,
  role: 'USER' | 'ADMIN' | 'SUPERADMIN'
): Promise<boolean> {
  const isAdmin = role === 'ADMIN' || role === 'SUPERADMIN';
  const { error } = await supabase.from('profiles').update({
    role,
    is_admin: isAdmin,
    updated_at: new Date().toISOString(),
  }).eq('id', userId);

  if (error) return false;
  await logAudit('admin_set_role', { userId, role });
  return true;
}

// ── Pagos recientes ─────────────────────────────────────────
export async function fetchRecentPayments(limit = 100): Promise<Payment[]> {
  const { data } = await supabase
    .from('payment_intents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  return (data || []) as Payment[];
}

// ── Audit logs recientes ────────────────────────────────────
export async function fetchAuditLogs(
  limit = 100,
  action?: string
): Promise<AuditLog[]> {
  let query = supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (action) query = query.eq('action', action);

  const { data } = await query;
  return (data || []) as AuditLog[];
}

// ── Config app (frases, settings) ──────────────────────────
export async function getAppConfig(key: string): Promise<string | null> {
  const { data } = await supabase
    .from('app_config')
    .select('value')
    .eq('key', key)
    .single();
  return data?.value || null;
}

export async function setAppConfig(key: string, value: string): Promise<boolean> {
  const { error } = await supabase.from('app_config').upsert(
    { key, value, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (!error) await logAudit('admin_config_update', { key });
  return !error;
}

// ── Stats de colección global ───────────────────────────────
export async function fetchCollectionStats(): Promise<{
  topPegadas: Array<{ code: string; count: number }>;
  topRepetidas: Array<{ code: string; count: number }>;
}> {
  const { data } = await supabase
    .from('collections')
    .select('code, estado')
    .limit(5000);

  const byCode: Record<string, { p: number; r: number }> = {};
  (data || []).forEach((row: { code: string; estado: string }) => {
    if (!byCode[row.code]) byCode[row.code] = { p: 0, r: 0 };
    if (row.estado === 'p') byCode[row.code].p++;
    else byCode[row.code].r++;
  });

  const topPegadas = Object.entries(byCode)
    .sort((a, b) => b[1].p - a[1].p)
    .slice(0, 10)
    .map(([code, d]) => ({ code, count: d.p }));

  const topRepetidas = Object.entries(byCode)
    .sort((a, b) => b[1].r - a[1].r)
    .slice(0, 10)
    .map(([code, d]) => ({ code, count: d.r }));

  return { topPegadas, topRepetidas };
}

// ── Exportar datos de usuario ───────────────────────────────
export async function exportUserData(userId: string): Promise<Record<string, unknown>> {
  const [profile, collection, payments, auditLogs] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('collections').select('*').eq('user_id', userId),
    supabase.from('payment_intents').select('*').eq('user_id', userId),
    supabase.from('audit_logs').select('*').eq('user_id', userId).limit(500),
  ]);

  return {
    profile: profile.data,
    collection: collection.data,
    payments: payments.data,
    auditLogs: auditLogs.data,
    exportedAt: new Date().toISOString(),
  };
}
