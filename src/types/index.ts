// ============================================================
// STKR26 — Types centrales
// ============================================================

// ── Roles ──────────────────────────────────────────────────
export type UserRole = 'USER' | 'ADMIN' | 'SUPERADMIN';

// ── Profile ────────────────────────────────────────────────
export interface Profile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  premium: boolean;
  payment_verified: boolean;
  payment_provider: 'stripe' | 'mercadopago' | 'admin' | null;
  payment_session_id: string | null;
  payment_verified_at: string | null;
  trial_started_at: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

// ── Auth ────────────────────────────────────────────────────
export interface AuthState {
  user: Profile | null;
  session: import('@supabase/supabase-js').Session | null;
  isLoading: boolean;
  isPremium: boolean;
  isTrial: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

// ── Album / Colección ──────────────────────────────────────
export type StickerState = 'p' | 'r'; // pegada | repetida

export interface StickerEntry {
  code: string;
  estado: StickerState;
  cantidad: number;
  updated_at?: string;
}

export type CollectionMap = Record<string, StickerEntry>;

// ── Álbum ──────────────────────────────────────────────────
export interface Album {
  id: string;
  slug: string;
  name: string;
  description: string;
  year: number;
  cover_url: string | null;
  total_stickers: number;
  price_mxn: number;
  active: boolean;
  created_at: string;
}

export interface Group {
  id: string;
  album_id: string;
  letter: string;
  name: string;
  order_index: number;
}

export interface Country {
  code: string;
  album_id: string;
  group_id: string;
  name: string;
  flag: string;
  order_index: number;
}

export interface Sticker {
  code: string;
  album_id: string;
  country_code: string;
  number: string;
  position: string;
  type: 'regular' | 'special' | 'foil';
  order_index: number;
}

// ── Sobres ──────────────────────────────────────────────────
export interface SobresData {
  sueltos: number;
  cajas: number;
}

// ── Pagos ──────────────────────────────────────────────────
export type PaymentProvider = 'stripe' | 'mercadopago';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

export interface Payment {
  id: number;
  user_id: string;
  provider: PaymentProvider;
  provider_id: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  created_at: string;
  completed_at: string | null;
}

// ── Intercambios ────────────────────────────────────────────
export type TradeType = 'busco' | 'ofrezco';

export interface TradePost {
  id: number;
  user_id: string;
  sticker_code: string;
  type: TradeType;
  active: boolean;
  created_at: string;
  profile?: { name: string; email: string };
}

// ── Logs ────────────────────────────────────────────────────
export interface AuditLog {
  id: number;
  user_id: string | null;
  action: string;
  ip: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

// ── Admin KPIs ─────────────────────────────────────────────
export interface AdminMetrics {
  totalUsers: number;
  premiumUsers: number;
  totalRevenue: number;
  todayRevenue: number;
  dau: number;
  wau: number;
  mau: number;
  conversionRate: number;
  retentionRate: number;
  stripeRevenue: number;
  mpRevenue: number;
}

// ── Stats personales ────────────────────────────────────────
export interface UserStats {
  pegadas: number;
  repetidas: number;
  faltantes: number;
  porcentaje: number;
  gastoEstimado: number;
  sobresAbiertos: number;
  racha: number;
  mejorRacha: number;
  xp: number;
  nivel: number;
  rankLabel: string;
}

// ── Compartir ────────────────────────────────────────────────
export type ShareChannel = 'whatsapp' | 'instagram' | 'image' | 'qr' | 'clipboard';

// ── Config app ─────────────────────────────────────────────
export interface AppConfig {
  key: string;
  value: string;
  updated_at: string;
}

// ── Racha ────────────────────────────────────────────────────
export interface RachaData {
  last: string;
  streak: number;
  best: number;
}

// ── Logro ────────────────────────────────────────────────────
export interface Logro {
  id: string;
  icon: string;
  name: string;
  description: string;
  unlocked: boolean;
}
