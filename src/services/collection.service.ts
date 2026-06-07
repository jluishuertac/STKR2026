// ============================================================
// STKR26 — Collection Service
// Abstrae acceso a Supabase + localStorage (fallback offline)
// ============================================================
import { supabase } from '../lib/supabase';
import type { CollectionMap, SobresData, StickerEntry, StickerState } from '../types';

const LOCAL_KEY_COL = (uid: string) => `stkr26_col_${uid}`;
const LOCAL_KEY_SOB = (uid: string) => `stkr26_sob_${uid}`;
const DEBOUNCE_MS = 1500;
let _syncTimer: ReturnType<typeof setTimeout> | null = null;

// ── Leer colección ─────────────────────────────────────────
export async function loadCollection(
  userId: string,
  isPremium: boolean
): Promise<CollectionMap> {
  if (isPremium) {
    try {
      const { data, error } = await supabase
        .from('collections')
        .select('code, estado, cantidad, updated_at')
        .eq('user_id', userId);

      if (!error && data) {
        const map: CollectionMap = {};
        data.forEach((row: StickerEntry) => {
          map[row.code] = { code: row.code, estado: row.estado, cantidad: row.cantidad };
        });
        // Sincronizar también al localStorage (cache offline)
        localStorage.setItem(LOCAL_KEY_COL(userId), JSON.stringify(map));
        return map;
      }
    } catch (e) {
      console.warn('[Collection] loadCollection remote error, usando local:', e);
    }
  }
  // Fallback: localStorage
  const raw = localStorage.getItem(LOCAL_KEY_COL(userId));
  return raw ? JSON.parse(raw) : {};
}

// ── Leer sobres ─────────────────────────────────────────────
export async function loadSobres(
  userId: string,
  isPremium: boolean
): Promise<SobresData> {
  if (isPremium) {
    try {
      const { data, error } = await supabase
        .from('sobres')
        .select('sueltos, cajas')
        .eq('user_id', userId)
        .single();

      if (!error && data) {
        const sob: SobresData = { sueltos: data.sueltos, cajas: data.cajas };
        localStorage.setItem(LOCAL_KEY_SOB(userId), JSON.stringify(sob));
        return sob;
      }
    } catch (e) {
      console.warn('[Collection] loadSobres remote error, usando local:', e);
    }
  }
  const raw = localStorage.getItem(LOCAL_KEY_SOB(userId));
  return raw ? JSON.parse(raw) : { sueltos: 0, cajas: 0 };
}

// ── Guardar colección (debounced) ───────────────────────────
export function saveCollection(
  userId: string,
  col: CollectionMap,
  sob: SobresData,
  isPremium: boolean
): void {
  // Siempre guardar en localStorage inmediatamente
  localStorage.setItem(LOCAL_KEY_COL(userId), JSON.stringify(col));
  localStorage.setItem(LOCAL_KEY_SOB(userId), JSON.stringify(sob));

  if (!isPremium) return;

  // Debounce el sync remoto
  if (_syncTimer) clearTimeout(_syncTimer);
  _syncTimer = setTimeout(() => syncToRemote(userId, col, sob), DEBOUNCE_MS);
}

// ── Sync remoto ─────────────────────────────────────────────
async function syncToRemote(
  userId: string,
  col: CollectionMap,
  sob: SobresData
): Promise<void> {
  try {
    const rows = Object.values(col).map((entry) => ({
      user_id: userId,
      code: entry.code,
      estado: entry.estado,
      cantidad: entry.cantidad,
      updated_at: new Date().toISOString(),
    }));

    if (rows.length) {
      const { error } = await supabase
        .from('collections')
        .upsert(rows, { onConflict: 'user_id,code' });
      if (error) throw error;
    }

    await supabase.from('sobres').upsert(
      {
        user_id: userId,
        sueltos: sob.sueltos,
        cajas: sob.cajas,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  } catch (e) {
    console.warn('[Collection] syncToRemote error:', e);
  }
}

// ── Actualizar estampa individual ──────────────────────────
export function updateSticker(
  col: CollectionMap,
  code: string,
  estado: StickerState,
  cantidad: number
): CollectionMap {
  const next = { ...col };
  next[code] = { code, estado, cantidad };
  return next;
}

// ── Quitar estampa ─────────────────────────────────────────
export function removeSticker(col: CollectionMap, code: string): CollectionMap {
  const next = { ...col };
  delete next[code];
  return next;
}

// ── Estadísticas rápidas ────────────────────────────────────
export function calcStats(col: CollectionMap, totalStickers: number) {
  let pegadas = 0;
  let repetidas = 0;
  let repetidas_total = 0;

  Object.values(col).forEach((entry) => {
    if (entry.estado === 'p') pegadas++;
    else { repetidas++; repetidas_total += entry.cantidad; }
  });

  const faltantes = Math.max(0, totalStickers - pegadas);
  const porcentaje = Math.round((pegadas / totalStickers) * 100);

  return { pegadas, repetidas, repetidas_total, faltantes, porcentaje };
}

// ── Estimar sobres abiertos automáticamente ─────────────────
export function estimarSobresAbiertos(col: CollectionMap, stickersPerPack: number): number {
  const total = Object.values(col).reduce(
    (acc, e) => acc + (e.estado === 'p' ? 1 : e.cantidad),
    0
  );
  return Math.ceil(total / stickersPerPack);
}

// ── Eliminar colección del servidor (para cuentas borradas) ─
export async function deleteRemoteCollection(userId: string): Promise<void> {
  await Promise.all([
    supabase.from('collections').delete().eq('user_id', userId),
    supabase.from('sobres').delete().eq('user_id', userId),
  ]);
}

// ── Limpiar cache local ─────────────────────────────────────
export function clearLocalCache(userId: string): void {
  localStorage.removeItem(LOCAL_KEY_COL(userId));
  localStorage.removeItem(LOCAL_KEY_SOB(userId));
}
