// supabase/functions/admin-action/index.ts
// Acciones admin protegidas por rol — nunca exponer service_role al frontend

import { withCors, okResponse, errorResponse } from '../_shared/cors.ts';
import { getAuthedUser, getAdminClient, isAdmin } from '../_shared/auth.ts';

Deno.serve((req) =>
  withCors(req, async () => {
    const user = await getAuthedUser(req);
    if (!user) return errorResponse(req, 'No autorizado', 401);
    if (!isAdmin(user)) return errorResponse(req, 'Acceso denegado', 403);

    const body = await req.json().catch(() => ({}));
    const { action, userId, role, value } = body as Record<string, string>;
    const admin = getAdminClient();

    switch (action) {
      case 'activate_premium': {
        if (!userId) return errorResponse(req, 'userId requerido', 400);
        const { error } = await admin.from('profiles').update({
          premium: true,
          payment_verified: true,
          payment_provider: 'admin',
          payment_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq('id', userId);
        if (error) return errorResponse(req, error.message, 500);
        await admin.from('audit_logs').insert({
          user_id: user.id,
          action: 'admin_activate_premium',
          payload: { target_user: userId, by: user.email },
        });
        return okResponse(req, { activated: true });
      }

      case 'deactivate_premium': {
        if (!userId) return errorResponse(req, 'userId requerido', 400);
        const { error } = await admin.from('profiles').update({
          premium: false,
          payment_verified: false,
          updated_at: new Date().toISOString(),
        }).eq('id', userId);
        if (error) return errorResponse(req, error.message, 500);
        await admin.from('audit_logs').insert({
          user_id: user.id,
          action: 'admin_deactivate_premium',
          payload: { target_user: userId, by: user.email },
        });
        return okResponse(req, { deactivated: true });
      }

      case 'set_role': {
        if (!userId || !role) return errorResponse(req, 'userId y role requeridos', 400);
        if (!['USER', 'ADMIN', 'SUPERADMIN'].includes(role)) {
          return errorResponse(req, 'Rol inválido', 400);
        }
        // Solo SUPERADMIN puede crear SUPERADMIN
        if (role === 'SUPERADMIN' && user.role !== 'SUPERADMIN') {
          return errorResponse(req, 'Solo SUPERADMIN puede asignar SUPERADMIN', 403);
        }
        const { error } = await admin.from('profiles').update({
          role,
          is_admin: role !== 'USER',
          updated_at: new Date().toISOString(),
        }).eq('id', userId);
        if (error) return errorResponse(req, error.message, 500);
        await admin.from('audit_logs').insert({
          user_id: user.id,
          action: 'admin_set_role',
          payload: { target_user: userId, role, by: user.email },
        });
        return okResponse(req, { role_updated: true });
      }

      case 'set_config': {
        if (!value) return errorResponse(req, 'key y value requeridos', 400);
        const key = body.key as string;
        const { error } = await admin.from('app_config').upsert(
          { key, value, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
        if (error) return errorResponse(req, error.message, 500);
        await admin.from('audit_logs').insert({
          user_id: user.id,
          action: 'admin_config_update',
          payload: { key, by: user.email },
        });
        return okResponse(req, { config_updated: true });
      }

      default:
        return errorResponse(req, `Acción desconocida: ${action}`, 400);
    }
  })
);
