// ============================================================
// STKR26 — Auth Service
// ============================================================
import { supabase } from '../lib/supabase';
import type { Profile, UserRole } from '../types';

// ── Obtener perfil del usuario ─────────────────────────────
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    console.warn('[Auth] fetchProfile error:', error.message);
    return null;
  }
  return data as Profile;
}

// ── Crear perfil si no existe ──────────────────────────────
export async function ensureProfile(
  userId: string,
  email: string,
  name: string
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        email,
        name: name || email.split('@')[0],
        role: 'USER' as UserRole,
        premium: false,
        payment_verified: false,
        trial_started_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
    .select()
    .single();

  if (error) {
    console.warn('[Auth] ensureProfile error:', error.message);
    return fetchProfile(userId);
  }
  return data as Profile;
}

// ── Sign Up ────────────────────────────────────────────────
export async function signUp(
  email: string,
  password: string,
  name: string
): Promise<{ user: Profile | null; needsConfirmation: boolean; error: string | null }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: window.location.origin,
    },
  });

  if (error) {
    if (
      error.status === 400 ||
      error.message?.includes('already registered')
    ) {
      // Intentar login si ya existe
      const loginResult = await signIn(email, password);
      return { ...loginResult, needsConfirmation: false };
    }
    return { user: null, needsConfirmation: false, error: error.message };
  }

  // Supabase requiere confirmación de email
  if (!data.user && data.session === null) {
    return { user: null, needsConfirmation: true, error: null };
  }

  if (data.user) {
    const profile = await ensureProfile(data.user.id, email, name);
    return { user: profile, needsConfirmation: false, error: null };
  }

  return { user: null, needsConfirmation: false, error: 'Error al registrarse' };
}

// ── Sign In ────────────────────────────────────────────────
export async function signIn(
  email: string,
  password: string
): Promise<{ user: Profile | null; needsConfirmation: boolean; error: string | null }> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    if (error.message?.includes('Invalid')) {
      return { user: null, needsConfirmation: false, error: 'Correo o contraseña incorrectos' };
    }
    return { user: null, needsConfirmation: false, error: error.message };
  }

  if (!data.user) {
    return { user: null, needsConfirmation: false, error: 'Error al iniciar sesión' };
  }

  const profile = await fetchProfile(data.user.id);
  return { user: profile, needsConfirmation: false, error: null };
}

// ── Sign Out ───────────────────────────────────────────────
export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

// ── Reenviar email de confirmación ─────────────────────────
export async function resendConfirmation(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  return error?.message || null;
}

// ── Recuperar contraseña ────────────────────────────────────
export async function resetPassword(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  return error?.message || null;
}

// ── Validar sesión contra servidor ─────────────────────────
export async function validateSession(): Promise<boolean> {
  const { data, error } = await supabase.auth.getUser();
  return !error && !!data.user;
}

// ── Verificar si es trial activo ────────────────────────────
export function getTrialInfo(
  userId: string,
  trialDays: number
): { active: boolean; daysLeft: number } {
  const key = `stkr_trial_${userId}`;
  let start = localStorage.getItem(key);
  if (!start) {
    start = Date.now().toString();
    localStorage.setItem(key, start);
  }
  const elapsed = Date.now() - parseInt(start);
  const daysElapsed = Math.floor(elapsed / 86_400_000);
  const daysLeft = Math.max(0, trialDays - daysElapsed);
  return { active: daysLeft > 0, daysLeft };
}

// ── Actualizar nombre del perfil ────────────────────────────
export async function updateProfileName(
  userId: string,
  name: string
): Promise<string | null> {
  const { error } = await supabase
    .from('profiles')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', userId);
  return error?.message || null;
}
