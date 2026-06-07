// supabase/functions/mp-webhook/index.ts
// Valida HMAC-SHA256. Secrets: MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET

import { withCors, okResponse, errorResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/auth.ts';

const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN')!;
const MP_WEBHOOK_SECRET = Deno.env.get('MP_WEBHOOK_SECRET')!;

async function verifyMPSignature(
  req: Request,
  rawBody: string
): Promise<boolean> {
  try {
    if (!MP_WEBHOOK_SECRET) return true; // sandbox: skip

    const xSig = req.headers.get('x-signature') || '';
    const xReqId = req.headers.get('x-request-id') || '';
    const url = new URL(req.url);
    const dataId = url.searchParams.get('data.id') || '';

    // Construir manifest
    const parts: string[] = [];
    if (dataId) parts.push(`id:${dataId};`);
    if (xReqId) parts.push(`request-id:${xReqId};`);
    const ts = xSig.match(/ts=([^,]+)/)?.[1] || '';
    if (ts) parts.push(`ts:${ts};`);

    const manifest = parts.join('');
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(MP_WEBHOOK_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const macBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest));
    const hash = Array.from(new Uint8Array(macBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const v1 = xSig.match(/v1=([^,]+)/)?.[1] || '';
    return hash === v1;
  } catch (e) {
    console.error('[mp-webhook] sig error', e);
    return false;
  }
}

async function fetchMPPayment(paymentId: string) {
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
  });
  if (!res.ok) return null;
  return res.json();
}

Deno.serve((req) =>
  withCors(req, async () => {
    const rawBody = await req.text();

    const valid = await verifyMPSignature(req, rawBody);
    if (!valid) {
      console.error('[mp-webhook] firma inválida');
      return errorResponse(req, 'Firma inválida', 401);
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return errorResponse(req, 'Body inválido', 400);
    }

    const admin = getAdminClient();
    const topic = body.topic || body.type;
    const paymentId = String(
      (body.data as Record<string, unknown>)?.id ||
      body.id ||
      new URL(req.url).searchParams.get('data.id') || ''
    );

    console.log('[mp-webhook] topic:', topic, 'paymentId:', paymentId);

    if (!['payment', 'merchant_order'].includes(String(topic)) || !paymentId) {
      return okResponse(req, { ignored: true });
    }

    // Idempotencia
    const { data: existingLog } = await admin
      .from('audit_logs')
      .select('id')
      .eq('action', 'mp_webhook_processed')
      .filter('payload->payment_id', 'eq', `"${paymentId}"`)
      .single();

    if (existingLog) {
      console.log('[mp-webhook] ya procesado:', paymentId);
      return okResponse(req, { received: true, duplicate: true });
    }

    const payment = await fetchMPPayment(paymentId);
    if (!payment) {
      return errorResponse(req, 'No se pudo obtener el pago', 502);
    }

    const status = payment.status;
    const userId = payment.external_reference || payment.metadata?.user_id;

    console.log('[mp-webhook] status:', status, 'userId:', userId);

    if (status === 'approved' && userId) {
      // Activar premium
      const { error: pErr } = await admin.from('profiles').upsert(
        {
          id: userId,
          premium: true,
          payment_verified: true,
          payment_provider: 'mercadopago',
          payment_session_id: String(paymentId),
          payment_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (pErr) {
        console.error('[mp-webhook] DB error:', pErr);
        return errorResponse(req, 'Error al activar premium', 500);
      }

      // Actualizar payment_intent
      await admin.from('payment_intents').update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        metadata: payment,
      })
        .eq('user_id', userId)
        .eq('provider', 'mercadopago')
        .eq('status', 'pending');

      await admin.from('audit_logs').insert({
        user_id: userId,
        action: 'mp_webhook_processed',
        payload: {
          payment_id: String(paymentId),
          status,
          amount: payment.transaction_amount,
          provider: 'mercadopago',
        },
      });

      console.log('[mp-webhook] premium activado para:', userId);
    }

    if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(status) && userId) {
      await admin.from('payment_intents').update({ status: 'failed' })
        .eq('user_id', userId)
        .eq('provider', 'mercadopago')
        .eq('status', 'pending');

      await admin.from('audit_logs').insert({
        user_id: userId,
        action: 'mp_payment_failed',
        payload: { payment_id: String(paymentId), status },
      });
    }

    return okResponse(req, { received: true });
  })
);
