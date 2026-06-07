// ============================================================
// STKR26 — Payments Service
// Completamente separado de UI. Sin lógica en componentes.
// ============================================================
import { supabase, FUNCTIONS_BASE } from '../lib/supabase';
import type { Payment, PaymentProvider, PaymentStatus } from '../types';
import { rateLimit } from '../utils';

const STRIPE_PK = import.meta.env.VITE_STRIPE_PK as string;
const MAX_VERIFY_RETRIES = 5;
const VERIFY_RETRY_DELAY_MS = 3000;

// ── Iniciar pago con Mercado Pago ──────────────────────────
export async function startMercadoPago(): Promise<{ url: string | null; error: string | null }> {
  if (!rateLimit('pay_mp', 3, 60_000)) {
    return { url: null, error: 'Demasiados intentos — espera 1 minuto' };
  }

  try {
    const { data: { session }, error: sessErr } = await supabase.auth.getSession();
    if (sessErr || !session) {
      return { url: null, error: 'Sesión expirada — vuelve a iniciar sesión' };
    }

    const res = await fetch(`${FUNCTIONS_BASE}/create-mp-payment`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
    });

    const data = await res.json();

    if (!res.ok || data.error) {
      return { url: null, error: data.error || `Error ${res.status}` };
    }

    if (!data.url) {
      return { url: null, error: 'No se recibió URL de pago' };
    }

    await logPaymentAttempt('mercadopago', data.preference_id);
    return { url: data.url, error: null };
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes('fetch') || msg.includes('network')) {
      return { url: null, error: 'Error de conexión — verifica tu red' };
    }
    return { url: null, error: msg };
  }
}

// ── Iniciar pago con Stripe (Payment Link) ─────────────────
export function startStripe(userId: string, email: string): void {
  if (!rateLimit('pay_stripe', 3, 60_000)) return;

  // Stripe Payment Link con pre-fill del usuario
  const stripeUrl =
    `https://buy.stripe.com/4gMaEW5ekd5z1cme6904800` +
    `?client_reference_id=${encodeURIComponent(userId)}` +
    `&prefilled_email=${encodeURIComponent(email)}`;

  window.location.href = stripeUrl;
}

// ── Verificar pago con reintentos ──────────────────────────
export async function verifyPayment(onProgress?: (attempt: number) => void): Promise<{
  premium: boolean;
  source?: string;
  error?: string;
}> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { premium: false, error: 'Sin sesión' };

  for (let i = 0; i < MAX_VERIFY_RETRIES; i++) {
    try {
      // 1. Verificar directo en DB (más rápido)
      const { data: prof } = await supabase
        .from('profiles')
        .select('premium, payment_verified')
        .eq('id', session.user.id)
        .single();

      if (prof?.premium && prof?.payment_verified) {
        return { premium: true, source: 'db' };
      }

      // 2. Llamar Edge Function para verificar con proveedores
      const res = await fetch(`${FUNCTIONS_BASE}/verify-payment`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
      });

      if (res.ok) {
        const data = await res.json();
        if (data.premium) return { premium: true, source: data.source };
      }
    } catch (e) {
      console.warn(`[Payments] verify intento ${i + 1}:`, e);
    }

    if (i < MAX_VERIFY_RETRIES - 1) {
      onProgress?.(i + 2);
      await new Promise((r) => setTimeout(r, VERIFY_RETRY_DELAY_MS));
    }
  }

  return { premium: false };
}

// ── Restaurar compra ───────────────────────────────────────
export async function restorePurchase(): Promise<boolean> {
  const result = await verifyPayment();
  return result.premium;
}

// ── Historial de pagos del usuario ─────────────────────────
export async function fetchPaymentHistory(userId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payment_intents')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) return [];
  return (data || []) as Payment[];
}

// ── Log de intento de pago ─────────────────────────────────
async function logPaymentAttempt(provider: PaymentProvider, providerId: string): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('payment_intents').upsert(
      {
        user_id: user.id,
        provider,
        provider_id: providerId || `${user.id}-${Date.now()}`,
        amount: 2500, // $25 MXN en centavos
        currency: 'mxn',
        status: 'pending' as PaymentStatus,
        created_at: new Date().toISOString(),
      },
      { onConflict: 'provider,provider_id' }
    );
  } catch {
    // non-critical
  }
}

// ── Detectar resultado de pago en URL ─────────────────────
export function detectPaymentResult(url: URL): 'success' | 'failure' | 'pending' | null {
  const path = url.pathname;
  const params = url.searchParams;

  const status = params.get('status');
  const collStatus = params.get('collection_status');
  const stripePI = params.get('payment_intent');
  const stripeStatus = params.get('redirect_status');

  if (
    path === '/payment-success' ||
    status === 'approved' ||
    collStatus === 'approved' ||
    params.get('payment') === 'success' ||
    (stripePI && stripeStatus === 'succeeded') ||
    stripeStatus === 'succeeded'
  ) return 'success';

  if (
    path === '/payment-failure' ||
    path === '/payment-cancel' ||
    status === 'rejected' ||
    status === 'cancelled' ||
    stripeStatus === 'failed'
  ) return 'failure';

  if (
    path === '/payment-pending' ||
    status === 'pending' ||
    collStatus === 'pending' ||
    stripeStatus === 'processing'
  ) return 'pending';

  return null;
}
