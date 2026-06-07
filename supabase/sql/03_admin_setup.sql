-- ============================================================
-- STKR26 v2 — Admin Setup & Migración
-- Ejecutar DESPUÉS de 01 y 02.
-- Reemplaza el email con el tuyo.
-- ============================================================

-- ─── Activar SUPERADMIN ─────────────────────────────────────
UPDATE profiles
SET
  role             = 'SUPERADMIN',
  is_admin         = TRUE,
  premium          = TRUE,
  payment_verified = TRUE,
  payment_provider = 'admin',
  updated_at       = NOW()
WHERE id = (SELECT id FROM auth.users WHERE email = 'luiscomercializadora31@gmail.com');

-- ─── Migración: columna album_id en collections ───────────
-- Si ya existe la tabla sin album_id, agregar la columna
ALTER TABLE collections ADD COLUMN IF NOT EXISTS album_id TEXT NOT NULL DEFAULT 'wc2026';

-- Crear FK si no existe
DO $$ BEGIN
  ALTER TABLE collections ADD CONSTRAINT fk_collections_album
    FOREIGN KEY (album_id) REFERENCES albums(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ─── Migración: columna role en profiles ──────────────────
-- Sincronizar is_admin (legacy) → role (nuevo)
UPDATE profiles SET role = 'ADMIN' WHERE is_admin = TRUE AND role = 'USER';

-- ─── Rate limiting function (server-side helper) ──────────
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_user_id UUID,
  p_action TEXT,
  p_max_attempts INT,
  p_window_minutes INT
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  attempt_count INT;
BEGIN
  SELECT COUNT(*) INTO attempt_count
  FROM audit_logs
  WHERE user_id = p_user_id
    AND action = p_action
    AND created_at > NOW() - (p_window_minutes || ' minutes')::INTERVAL;

  RETURN attempt_count < p_max_attempts;
END $$;

-- ─── Vista: admin_user_summary ─────────────────────────────
CREATE OR REPLACE VIEW admin_user_summary AS
SELECT
  p.id,
  p.email,
  p.name,
  p.role,
  p.premium,
  p.payment_verified,
  p.payment_provider,
  p.payment_verified_at,
  p.created_at,
  COUNT(c.id) AS total_stickers,
  COUNT(CASE WHEN c.estado = 'p' THEN 1 END) AS pegadas,
  COUNT(CASE WHEN c.estado = 'r' THEN 1 END) AS repetidas
FROM profiles p
LEFT JOIN collections c ON c.user_id = p.id
GROUP BY p.id;

-- ─── Índice de búsqueda de usuarios ───────────────────────
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_premium ON profiles(premium) WHERE premium = TRUE;
CREATE INDEX IF NOT EXISTS idx_profiles_created ON profiles(created_at DESC);

-- ─── Limpieza de audit logs antiguos (90 días) ────────────
-- Ejecutar periódicamente con pg_cron o manualmente
-- DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '90 days';
-- DELETE FROM analytics WHERE created_at < NOW() - INTERVAL '90 days';

-- ─── Seed: config por defecto ──────────────────────────────
INSERT INTO app_config (key, value) VALUES
  ('app_version', '2.0.0'),
  ('app_name', 'STKR26')
ON CONFLICT (key) DO NOTHING;

-- ─── Verificar setup ───────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE 'STKR26 v2 schema OK — profiles: %, albums: %, collections indexes: OK',
    (SELECT COUNT(*) FROM profiles),
    (SELECT COUNT(*) FROM albums);
END $$;
