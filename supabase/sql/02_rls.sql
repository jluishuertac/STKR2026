-- ============================================================
-- STKR26 v2 — Row Level Security
-- Regla de oro: usuario solo ve y modifica LO SUYO.
-- premium/payment_verified/role: SOLO service_role puede modificar.
-- ============================================================

-- ─── profiles ──────────────────────────────────────────────
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_profile" ON profiles;
CREATE POLICY "user_select_own_profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

-- Admins pueden ver todos los perfiles
DROP POLICY IF EXISTS "admin_select_all_profiles" ON profiles;
CREATE POLICY "admin_select_all_profiles" ON profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('ADMIN','SUPERADMIN'))
  );

-- Usuario solo puede actualizar SU nombre y avatar (NUNCA premium/role/is_admin)
DROP POLICY IF EXISTS "user_update_own_safe_fields" ON profiles;
CREATE POLICY "user_update_own_safe_fields" ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    -- Campos protegidos: solo service_role puede cambiarlos
    AND premium          = (SELECT premium          FROM profiles WHERE id = auth.uid())
    AND payment_verified = (SELECT payment_verified FROM profiles WHERE id = auth.uid())
    AND role             = (SELECT role             FROM profiles WHERE id = auth.uid())
    AND is_admin         = (SELECT is_admin         FROM profiles WHERE id = auth.uid())
  );

-- ─── albums ────────────────────────────────────────────────
ALTER TABLE albums ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_read_active_albums" ON albums;
CREATE POLICY "anyone_read_active_albums" ON albums
  FOR SELECT USING (active = TRUE);

-- ─── collections ───────────────────────────────────────────
ALTER TABLE collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_collection" ON collections;
CREATE POLICY "user_select_own_collection" ON collections
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_insert_own_collection" ON collections;
CREATE POLICY "user_insert_own_collection" ON collections
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_update_own_collection" ON collections;
CREATE POLICY "user_update_own_collection" ON collections
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_delete_own_collection" ON collections;
CREATE POLICY "user_delete_own_collection" ON collections
  FOR DELETE USING (auth.uid() = user_id);

-- Admins pueden ver toda la colección (para estadísticas)
DROP POLICY IF EXISTS "admin_select_all_collections" ON collections;
CREATE POLICY "admin_select_all_collections" ON collections
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('ADMIN','SUPERADMIN'))
  );

-- ─── sobres ────────────────────────────────────────────────
ALTER TABLE sobres ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_sobres" ON sobres;
CREATE POLICY "user_select_own_sobres" ON sobres
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_insert_own_sobres" ON sobres;
CREATE POLICY "user_insert_own_sobres" ON sobres
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_update_own_sobres" ON sobres;
CREATE POLICY "user_update_own_sobres" ON sobres
  FOR UPDATE USING (auth.uid() = user_id);

-- ─── payment_intents ───────────────────────────────────────
ALTER TABLE payment_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_payments" ON payment_intents;
CREATE POLICY "user_select_own_payments" ON payment_intents
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_insert_own_payment" ON payment_intents;
CREATE POLICY "user_insert_own_payment" ON payment_intents
  FOR INSERT WITH CHECK (auth.uid() = user_id);
-- UPDATE solo vía service_role (webhooks). NO se crea política → bloqueado para users.

-- Admins pueden ver todos los pagos
DROP POLICY IF EXISTS "admin_select_all_payments" ON payment_intents;
CREATE POLICY "admin_select_all_payments" ON payment_intents
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('ADMIN','SUPERADMIN'))
  );

-- ─── trade_posts ───────────────────────────────────────────
ALTER TABLE trade_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_select_active_trades" ON trade_posts;
CREATE POLICY "anyone_select_active_trades" ON trade_posts
  FOR SELECT USING (active = TRUE);

DROP POLICY IF EXISTS "user_insert_own_trade" ON trade_posts;
CREATE POLICY "user_insert_own_trade" ON trade_posts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_update_own_trade" ON trade_posts;
CREATE POLICY "user_update_own_trade" ON trade_posts
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_delete_own_trade" ON trade_posts;
CREATE POLICY "user_delete_own_trade" ON trade_posts
  FOR DELETE USING (auth.uid() = user_id);

-- ─── audit_logs ────────────────────────────────────────────
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_insert_audit" ON audit_logs;
CREATE POLICY "user_insert_audit" ON audit_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_select_audit" ON audit_logs;
CREATE POLICY "admin_select_audit" ON audit_logs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('ADMIN','SUPERADMIN'))
  );

-- ─── analytics ─────────────────────────────────────────────
ALTER TABLE analytics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_insert_analytics" ON analytics;
CREATE POLICY "user_insert_analytics" ON analytics
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_select_analytics" ON analytics;
CREATE POLICY "admin_select_analytics" ON analytics
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('ADMIN','SUPERADMIN'))
  );

-- ─── app_config ────────────────────────────────────────────
ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_read_config" ON app_config;
CREATE POLICY "anyone_read_config" ON app_config
  FOR SELECT USING (TRUE);
-- Escritura solo vía service_role (admins usan Edge Function)

-- ─── ai_advice ─────────────────────────────────────────────
ALTER TABLE ai_advice ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_advice" ON ai_advice;
CREATE POLICY "user_select_own_advice" ON ai_advice
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_insert_own_advice" ON ai_advice;
CREATE POLICY "user_insert_own_advice" ON ai_advice
  FOR INSERT WITH CHECK (auth.uid() = user_id);
