-- ============================================================
-- STKR26 v2 — Schema completo
-- Ejecutar en orden: 01_schema.sql → 02_rls.sql → 03_admin.sql
-- Compatible con datos existentes (ALTER TABLE si ya existe)
-- ============================================================

-- Extensiones
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── ENUM ROLES ────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('USER', 'ADMIN', 'SUPERADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ─── FUNCIÓN updated_at automático ─────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END $$;

-- ─── profiles ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email               TEXT NOT NULL,
  name                TEXT,
  role                user_role NOT NULL DEFAULT 'USER',
  premium             BOOLEAN NOT NULL DEFAULT FALSE,
  payment_verified    BOOLEAN NOT NULL DEFAULT FALSE,
  payment_provider    TEXT CHECK (payment_provider IN ('stripe','mercadopago','admin')),
  payment_session_id  TEXT,
  payment_verified_at TIMESTAMPTZ,
  avatar_url          TEXT,
  trial_started_at    TIMESTAMPTZ DEFAULT NOW(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Columna is_admin legacy (compatibilidad)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

DROP TRIGGER IF EXISTS trg_profiles_upd ON profiles;
CREATE TRIGGER trg_profiles_upd BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Trigger auto-crear profile al registrar usuario
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', SPLIT_PART(NEW.email, '@', 1)),
    'USER'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_auth_user_created ON auth.users;
CREATE TRIGGER trg_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ─── albums ────────────────────────────────────────────────
-- Preparado para STKR NBA, Pokémon, TCG, Personalizados
CREATE TABLE IF NOT EXISTS albums (
  id              TEXT PRIMARY KEY,         -- 'wc2026', 'nba2025', etc.
  slug            TEXT UNIQUE NOT NULL,
  name            TEXT NOT NULL,
  description     TEXT,
  year            INT NOT NULL,
  cover_url       TEXT,
  total_stickers  INT NOT NULL DEFAULT 980,
  pack_price_mxn  NUMERIC(10,2) NOT NULL DEFAULT 25.00,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO albums (id, slug, name, description, year, total_stickers, pack_price_mxn, active)
VALUES ('wc2026', 'mundial-2026', 'Álbum Mundial 2026', 'Copa del Mundo FIFA 2026', 2026, 980, 25.00, TRUE)
ON CONFLICT (id) DO NOTHING;

-- ─── collections ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS collections (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  album_id   TEXT NOT NULL DEFAULT 'wc2026' REFERENCES albums(id),
  code       TEXT NOT NULL,
  estado     TEXT NOT NULL CHECK (estado IN ('p','r')),
  cantidad   INT NOT NULL DEFAULT 1 CHECK (cantidad >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uniq_user_album_code UNIQUE (user_id, album_id, code)
);
CREATE INDEX IF NOT EXISTS idx_collections_user ON collections(user_id);
CREATE INDEX IF NOT EXISTS idx_collections_album ON collections(album_id);
CREATE INDEX IF NOT EXISTS idx_collections_estado ON collections(user_id, estado);

-- Migrar datos existentes (si tienen columna sin album_id)
UPDATE collections SET album_id = 'wc2026' WHERE album_id IS NULL;

-- ─── sobres ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sobres (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  album_id   TEXT NOT NULL DEFAULT 'wc2026',
  sueltos    INT NOT NULL DEFAULT 0 CHECK (sueltos >= 0),
  cajas      INT NOT NULL DEFAULT 0 CHECK (cajas >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── payment_intents ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS payment_intents (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  album_id     TEXT NOT NULL DEFAULT 'wc2026',
  provider     TEXT NOT NULL CHECK (provider IN ('stripe','mercadopago')),
  provider_id  TEXT NOT NULL,
  amount       INT NOT NULL,               -- centavos MXN
  currency     TEXT NOT NULL DEFAULT 'mxn',
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','completed','failed','refunded')),
  metadata     JSONB,
  idempotency_key TEXT UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uniq_provider_id UNIQUE (provider, provider_id)
);
CREATE INDEX IF NOT EXISTS idx_pi_user ON payment_intents(user_id);
CREATE INDEX IF NOT EXISTS idx_pi_status ON payment_intents(status);
CREATE INDEX IF NOT EXISTS idx_pi_created ON payment_intents(created_at DESC);

-- ─── trade_posts ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trade_posts (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  album_id     TEXT NOT NULL DEFAULT 'wc2026',
  sticker_code TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('busco','ofrezco')),
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uniq_user_sticker_type UNIQUE (user_id, sticker_code, type)
);
CREATE INDEX IF NOT EXISTS idx_trade_active ON trade_posts(active) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_trade_code ON trade_posts(sticker_code);

-- ─── audit_logs ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  ip         TEXT,
  payload    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action, created_at DESC);

-- ─── analytics ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analytics (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event      TEXT NOT NULL,
  payload    JSONB,
  session_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_analytics_user ON analytics(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_event ON analytics(event, created_at DESC);

-- ─── app_config ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insertar valores por defecto
INSERT INTO app_config (key, value) VALUES
  ('countdown_frases', '["Cada sobre que abres es un entrenamiento. Cada estampa, un gol.","El pitazo inicial se acerca. ¿Tu álbum está listo?","Los campeones no esperan al último minuto.","El reloj no para. Tu álbum tampoco debería.","Tierra azteca te espera. El álbum, también.","Quedan pocos días. No hay tiempo para repetidas.","Un álbum completo vale más que mil excusas.","El balón no espera. Tú tampoco deberías."]'),
  ('trial_days', '1'),
  ('price_mxn', '25'),
  ('maintenance_mode', 'false')
ON CONFLICT (key) DO NOTHING;

-- ─── ai_advice ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_advice (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  advice     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_advice_user ON ai_advice(user_id, created_at DESC);

-- ─── payments (alias view de payment_intents) ─────────────
-- Alias para compatibilidad con queries existentes del admin
CREATE OR REPLACE VIEW payments AS
SELECT
  pi.*,
  p.email,
  p.name
FROM payment_intents pi
LEFT JOIN profiles p ON pi.user_id = p.id;
