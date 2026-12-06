-- ============================================================================
-- ADIM 4: WHATSAPP ANAHTAR KELİME OTO-CEVAP BEKLEME SÜRESİ (COOLDOWN) TABLOSU
-- ============================================================================
-- KURALLAR:
-- * Mevcut app_state, customers ve diğer tablolara KESİNLİKLE dokunmaz.
-- * Tamamen geriye dönük uyumlu ve tekrar çalıştırılabilir (idempotent) yapıdadır.
-- * Supabase Dashboard -> SQL Editor kısmına yapıştırıp "Run" butonuna basmanız yeterlidir.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.whatsapp_auto_reply_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  matched_keyword TEXT DEFAULT NULL,
  last_replied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reply_count INTEGER NOT NULL DEFAULT 1,
  window_started_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Mevcut tabloya geriye dönük uyumlu sayaç ve pencere başlangıç alanlarını güvenle ekle
ALTER TABLE public.whatsapp_auto_reply_logs
  ADD COLUMN IF NOT EXISTS reply_count INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS window_started_at TIMESTAMPTZ DEFAULT NULL;

-- Aynı dükkan + aynı telefon için tek satır tutarak tablo şişmesini önler
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'whatsapp_auto_reply_logs_shop_phone_key'
      AND conrelid = 'public.whatsapp_auto_reply_logs'::regclass
  ) THEN
    ALTER TABLE public.whatsapp_auto_reply_logs
      ADD CONSTRAINT whatsapp_auto_reply_logs_shop_phone_key
      UNIQUE (shop_id, normalized_phone);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_wa_auto_reply_shop_last_replied
  ON public.whatsapp_auto_reply_logs (shop_id, last_replied_at DESC);

-- Güvenli RLS politikaları (mevcut anon key yapısıyla tam uyumlu, toplu silme kapalı)
ALTER TABLE public.whatsapp_auto_reply_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.whatsapp_auto_reply_logs TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'whatsapp_auto_reply_logs'
      AND policyname = 'wa_auto_reply_select_scoped'
  ) THEN
    CREATE POLICY wa_auto_reply_select_scoped
      ON public.whatsapp_auto_reply_logs
      FOR SELECT
      TO anon, authenticated
      USING (shop_id IS NOT NULL AND length(trim(shop_id)) > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'whatsapp_auto_reply_logs'
      AND policyname = 'wa_auto_reply_insert_scoped'
  ) THEN
    CREATE POLICY wa_auto_reply_insert_scoped
      ON public.whatsapp_auto_reply_logs
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        shop_id IS NOT NULL
        AND length(trim(shop_id)) > 0
        AND normalized_phone IS NOT NULL
        AND length(trim(normalized_phone)) >= 10
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'whatsapp_auto_reply_logs'
      AND policyname = 'wa_auto_reply_update_scoped'
  ) THEN
    CREATE POLICY wa_auto_reply_update_scoped
      ON public.whatsapp_auto_reply_logs
      FOR UPDATE
      TO anon, authenticated
      USING (shop_id IS NOT NULL AND length(trim(shop_id)) > 0)
      WITH CHECK (
        shop_id IS NOT NULL
        AND length(trim(shop_id)) > 0
        AND normalized_phone IS NOT NULL
        AND length(trim(normalized_phone)) >= 10
      );
  END IF;
END $$;
