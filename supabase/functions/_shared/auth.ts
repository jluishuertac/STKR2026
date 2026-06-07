// supabase/functions/_shared/auth.ts
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

export interface AuthedUser {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN' | 'SUPERADMIN';
  premium: boolean;
  client: SupabaseClient;
}

export async function getAuthedUser(req: Request): Promise<AuthedUser | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return null;

  const token = authHeader.replace('Bearer ', '');
  const supaUrl = Deno.env.get('SUPABASE_URL')!;
  const supaAnon = Deno.env.get('SUPABASE_ANON_KEY')!;

  const client = createClient(supaUrl, supaAnon, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return null;

  // Leer rol y premium desde profiles
  const { data: profile } = await client
    .from('profiles')
    .select('role, premium, payment_verified')
    .eq('id', user.id)
    .single();

  return {
    id: user.id,
    email: user.email!,
    role: (profile?.role as AuthedUser['role']) || 'USER',
    premium: profile?.premium === true && profile?.payment_verified === true,
    client,
  };
}

export function getAdminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export function isAdmin(user: AuthedUser): boolean {
  return user.role === 'ADMIN' || user.role === 'SUPERADMIN';
}

export function isSuperAdmin(user: AuthedUser): boolean {
  return user.role === 'SUPERADMIN';
}

export function getClientIP(req: Request): string | null {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0] ||
    null
  );
}

// Rate limiting server-side usando audit_logs
export async function serverRateLimit(
  admin: SupabaseClient,
  userId: string,
  action: string,
  maxAttempts: number,
  windowMinutes: number
): Promise<boolean> {
  const { data } = await admin.rpc('check_rate_limit', {
    p_user_id: userId,
    p_action: action,
    p_max_attempts: maxAttempts,
    p_window_minutes: windowMinutes,
  });
  return data === true;
}
