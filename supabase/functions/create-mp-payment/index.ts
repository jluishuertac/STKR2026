// supabase/functions/create-mp-payment/index.ts
// Secrets: MP_ACCESS_TOKEN, SITE_URL
// NUNCA exponer MP_ACCESS_TOKEN al frontend

import { withCors, okResponse, errorResponse } from '../_shared/cors.ts';
import { getAuthedUser, getAdminClient, serverRateLimit } from '../_shared/auth.ts';

const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN')!;
const SITE_URL = Deno.env.get('SITE_URL') || 'https://sktr26.pages.dev';
const PRICE_MXN = parseFloat(Deno.env.get('PRICE_MXN') || '25');

Deno.serve((req) =>
  withCors(req, async () => {
    if (!MP_ACCESS_TOKEN) {
      return errorResponse(req, 'Servicio de pago no configurado', 503);
    }

    const user = await getAuthedUser(req);
    if (!user) return errorResponse(req, 'No autorizado', 401);

    // Si ya es premium, no procesar
    if (user.premium) {
      return errorResponse(req, 'Ya tienes acceso premium', 409);
    }

    const admin = getAdminClient();

    // Rate limit: 3 intentos por 5 minutos
    const allowed = await serverRateLimit(admin, user.id, 'create_mp_payment', 3, 5);
    if (!allowed) {
      return errorResponse(req, 'Demasiados intentos — espera 5 minutos', 429);
    }

    // Idempotency key: user_id + día (evita doble cobro)
    const idempotencyKey = `${user.id}-${new Date().toISOString().split('T')[0]}`;

    // Verificar si ya existe intento del mismo día
    const { data: existing } = await admin
      .from('payment_intents')
      .select('id, provider_id')
      .eq('user_id', user.id)
      .eq('provider', 'mercadopago')
      .eq('status', 'pending')
      .eq('idempotency_key', idempotencyKey)
      .single();

    if (existing) {
      // Retornar preferencia existente en lugar de crear duplicado
      const mpRes = await fetch(`https://api.mercadopago.com/checkout/preferences/${existing.provider_id}`, {
        headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
      });
      if (mpRes.ok) {
        const pref = await mpRes.json();
        return okResponse(req, { url: pref.init_point, preference_id: pref.id });
      }
    }

    const preference = {
      items: [{
        id: 'STKR26-LIFETIME',
        title: 'STKR26 — Acceso de por vida',
        description: 'Álbum Mundial 2026 · tracker de cromos',
        category_id: 'services',
        quantity: 1,
        currency_id: 'MXN',
        unit_price: PRICE_MXN,
      }],
      payer: { email: user.email },
      back_urls: {
        success: `${SITE_URL}/payment-success?provider=mp`,
        failure: `${SITE_URL}/payment-failure?provider=mp`,
        pending: `${SITE_URL}/payment-pending?provider=mp`,
      },
      auto_return: 'approved',
      notification_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/mp-webhook`,
      external_reference: user.id,
      metadata: { user_id: user.id, email: user.email, album: 'wc2026' },
      payment_methods: { installments: 1 },
      statement_descriptor: 'STKR26',
      binary_mode: true,
    };

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(preference),
    });

    const data = await mpRes.json();
    if (!mpRes.ok) {
      console.error('[mp] preference error', data);
      return errorResponse(req, data.message || 'Error al crear preferencia de pago', 500);
    }

    const initPoint = data.init_point || data.sandbox_init_point;
    if (!initPoint) {
      return errorResponse(req, 'No se obtuvo URL de pago', 500);
    }

    // Registrar intent con idempotency key
    await admin.from('payment_intents').upsert(
      {
        user_id: user.id,
        album_id: 'wc2026',
        provider: 'mercadopago',
        provider_id: data.id,
        amount: Math.round(PRICE_MXN * 100), // centavos
        currency: 'mxn',
        status: 'pending',
        idempotency_key: idempotencyKey,
        metadata: { preference_id: data.id, email: user.email },
        created_at: new Date().toISOString(),
      },
      { onConflict: 'provider,provider_id' }
    );

    // Log audit
    await admin.from('audit_logs').insert({
      user_id: user.id,
      action: 'payment_intent_created',
      payload: { provider: 'mercadopago', preference_id: data.id, amount: PRICE_MXN },
    });

    return okResponse(req, { url: initPoint, preference_id: data.id });
  })
);
