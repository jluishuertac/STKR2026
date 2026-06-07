// supabase/functions/stripe-webhook/index.ts
// Valida firma HMAC-SHA256. Secrets: STRIPE_WEBHOOK_SECRET

import { withCors, okResponse, errorResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/auth.ts';

const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')!;

async function verifyStripeSig(payload: string, header: string): Promise<boolean> {
  try {
    const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
    const timestamp = parts.t;
    const sig = parts.v1;
    if (!timestamp || !sig) return false;
    if (Math.abs(Date.now() / 1000 - parseInt(timestamp)) > 300) return false;

    const signedPayload = `${timestamp}.${payload}`;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(WEBHOOK_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const macBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload));
    const mac = Array.from(new Uint8Array(macBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return mac === sig;
  } catch (e) {
    console.error('[stripe-webhook] sig error', e);
    return false;
  }
}

Deno.serve((req) =>
  withCors(req, async () => {
    if (!WEBHOOK_SECRET) {
      return errorResponse(req, 'STRIPE_WEBHOOK_SECRET no configurado', 500);
    }

    const sig = req.headers.get('Stripe-Signature');
    if (!sig) return errorResponse(req, 'Sin firma Stripe', 401);

    const payload = await req.text();
    if (!(await verifyStripeSig(payload, sig))) {
      console.error('[stripe-webhook] firma inválida');
      return errorResponse(req, 'Firma inválida', 401);
    }

    const event = JSON.parse(payload);
    const admin = getAdminClient();

    console.log('[stripe-webhook] event:', event.type, event.id);

    // Idempotencia: verificar si ya procesamos este evento
    const { data: existingLog } = await admin
      .from('audit_logs')
      .select('id')
      .eq('action', 'stripe_webhook_processed')
      .filter('payload->event_id', 'eq', `"${event.id}"`)
      .single();

    if (existingLog) {
      console.log('[stripe-webhook] evento ya procesado:', event.id);
      return okResponse(req, { received: true, duplicate: true });
    }

    if (event.type === 'checkout.session.completed' || event.type === 'payment_intent.succeeded') {
      const obj = event.data.object;
      const userId = obj.client_reference_id || obj.metadata?.user_id;
      const sessionId = obj.id;
      const amountTotal = obj.amount_total || obj.amount || 2500;

      if (!userId) {
        console.warn('[stripe-webhook] sin user_id en evento:', event.type);
        return okResponse(req, { ignored: true, reason: 'no_user_id' });
      }

      // Activar premium
      const { error: pErr } = await admin.from('profiles').upsert(
        {
          id: userId,
          premium: true,
          payment_verified: true,
          payment_provider: 'stripe',
          payment_session_id: sessionId,
          payment_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (pErr) {
        console.error('[stripe-webhook] DB profiles error:', pErr);
        return errorResponse(req, 'Error al activar premium', 500);
      }

      // Actualizar payment_intent
      await admin.from('payment_intents').update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
        .eq('provider', 'stripe')
        .eq('provider_id', sessionId);

      // Audit log (con event_id para idempotencia)
      await admin.from('audit_logs').insert({
        user_id: userId,
        action: 'stripe_webhook_processed',
        payload: {
          event_id: event.id,
          event_type: event.type,
          session_id: sessionId,
          amount: amountTotal,
          provider: 'stripe',
        },
      });

      console.log('[stripe-webhook] premium activado para:', userId);
    }

    if (event.type === 'charge.dispute.created') {
      // Desactivar premium en caso de disputa/chargeback
      const obj = event.data.object;
      const charge = await fetch(`https://api.stripe.com/v1/charges/${obj.charge}`, {
        headers: { Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}` },
      });
      const chargeData = await charge.json();
      const userId = chargeData.metadata?.user_id;

      if (userId) {
        await admin.from('profiles').update({
          premium: false,
          payment_verified: false,
        }).eq('id', userId);

        await admin.from('audit_logs').insert({
          user_id: userId,
          action: 'premium_deactivated_dispute',
          payload: { dispute_id: obj.id, charge_id: obj.charge },
        });
      }
    }

    return okResponse(req, { received: true });
  })
);
