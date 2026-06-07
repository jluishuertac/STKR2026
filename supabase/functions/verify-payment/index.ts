// supabase/functions/verify-payment/index.ts
// Verifica si el usuario ya pagó consultando DB + proveedores

import { withCors, okResponse, errorResponse } from '../_shared/cors.ts';
import { getAuthedUser, getAdminClient } from '../_shared/auth.ts';

const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN')!;

Deno.serve((req) =>
  withCors(req, async () => {
    const user = await getAuthedUser(req);
    if (!user) return errorResponse(req, 'No autorizado', 401);

    const admin = getAdminClient();

    // 1. Verificar en DB primero (fuente de verdad)
    const { data: profile } = await admin
      .from('profiles')
      .select('premium, payment_verified, payment_provider, payment_session_id')
      .eq('id', user.id)
      .single();

    if (profile?.premium && profile?.payment_verified) {
      return okResponse(req, {
        premium: true,
        source: 'database',
        provider: profile.payment_provider,
      });
    }

    // 2. Buscar en payment_intents pendientes
    const { data: intents } = await admin
      .from('payment_intents')
      .select('provider, provider_id, status')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5);

    for (const intent of intents || []) {
      if (intent.status === 'completed') {
        // Activar premium (pudo haberse perdido el webhook)
        await admin.from('profiles').update({
          premium: true,
          payment_verified: true,
          payment_provider: intent.provider,
          payment_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq('id', user.id);

        return okResponse(req, { premium: true, source: 'intent_recovery', provider: intent.provider });
      }

      // Verificar con Mercado Pago
      if (intent.provider === 'mercadopago' && MP_ACCESS_TOKEN) {
        try {
          const res = await fetch(`https://api.mercadopago.com/v1/payments/${intent.provider_id}`, {
            headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
          });
          if (res.ok) {
            const pay = await res.json();
            if (pay.status === 'approved') {
              await admin.from('profiles').update({
                premium: true,
                payment_verified: true,
                payment_provider: 'mercadopago',
                payment_session_id: intent.provider_id,
                payment_verified_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              }).eq('id', user.id);

              await admin.from('payment_intents').update({
                status: 'completed',
                completed_at: new Date().toISOString(),
              }).eq('provider', 'mercadopago').eq('provider_id', intent.provider_id);

              return okResponse(req, { premium: true, source: 'mp_verify', provider: 'mercadopago' });
            }
          }
        } catch { /* continuar */ }
      }
    }

    // 3. Buscar por external_reference en MP (por si no registró el intent)
    if (MP_ACCESS_TOKEN) {
      try {
        const res = await fetch(
          `https://api.mercadopago.com/v1/payments/search?external_reference=${user.id}&status=approved&limit=1`,
          { headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` } }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.results?.length) {
            await admin.from('profiles').update({
              premium: true,
              payment_verified: true,
              payment_provider: 'mercadopago',
              payment_verified_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }).eq('id', user.id);

            return okResponse(req, { premium: true, source: 'mp_search', provider: 'mercadopago' });
          }
        }
      } catch { /* ignore */ }
    }

    return okResponse(req, { premium: false });
  })
);
