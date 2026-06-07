// ============================================================
// STKR26 — Supabase client singleton
// ============================================================
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('[STKR26] Faltan variables de entorno VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY');
}

// Singleton — un solo cliente en toda la app
let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'stkr26_auth',
      },
      global: {
        headers: {
          'x-app-name': 'STKR26',
          'x-app-version': '2.0.0',
        },
      },
    });
  }
  return _client;
}

export const supabase = getSupabase();
export const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`;
