// ============================================================
// STKR26 — Analytics & Audit Service
// ============================================================
import { supabase } from '../lib/supabase';

// ── Audit log ───────────────────────────────────────────────
export async function logAudit(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action,
      ip: 'client',
      payload,
      created_at: new Date().toISOString(),
    });
  } catch {
    // non-critical — no bloquear flujo principal
  }
}

// ── Track evento de analytics ──────────────────────────────
export async function trackEvent(
  event: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('analytics').insert({
      user_id: user.id,
      event,
      payload,
      created_at: new Date().toISOString(),
    });
  } catch {
    // non-critical
  }
}

// ── Batch track (para eventos de alta frecuencia) ──────────
const _batchQueue: Array<{ event: string; payload: Record<string, unknown> }> = [];
let _batchTimer: ReturnType<typeof setTimeout> | null = null;

export function trackEventBatch(
  event: string,
  payload: Record<string, unknown> = {}
): void {
  _batchQueue.push({ event, payload });
  if (_batchTimer) return;
  _batchTimer = setTimeout(async () => {
    _batchTimer = null;
    if (!_batchQueue.length) return;
    const items = _batchQueue.splice(0, _batchQueue.length);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const rows = items.map((i) => ({
        user_id: user.id,
        event: i.event,
        payload: i.payload,
        created_at: new Date().toISOString(),
      }));
      await supabase.from('analytics').insert(rows);
    } catch {
      // non-critical
    }
  }, 5000);
}

// ── Registrar actividad diaria (racha) ─────────────────────
export function updateDailyStreak(userId: string): void {
  const key = `stkr_racha_${userId}`;
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().split('T')[0];

  const raw = localStorage.getItem(key);
  const data = raw ? JSON.parse(raw) : { last: '', streak: 0, best: 0 };

  if (data.last === today) return; // ya contó hoy

  if (data.last === yesterday) {
    data.streak += 1;
  } else {
    data.streak = 1;
  }

  data.best = Math.max(data.best, data.streak);
  data.last = today;

  localStorage.setItem(key, JSON.stringify(data));
}

export function getRachaData(userId: string): { streak: number; best: number; last: string } {
  const key = `stkr_racha_${userId}`;
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : { last: '', streak: 0, best: 0 };
}
