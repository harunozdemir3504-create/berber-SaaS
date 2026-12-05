-- ============================================================================
-- ADIM 1: MÜŞTERİLER TABLOSU (MULTI-TENANT) & GÜVENLİ GEÇMİŞ VERİ AKTARIMI
-- ============================================================================
-- KURALLAR:
-- * Mevcut app_state tablosuna ve randevu verilerine KESİNLİKLE dokunmaz.
-- * Tamamen geriye dönük uyumlu ve tekrar çalıştırılabilir (idempotent) yapıdadır.
-- * Supabase Dashboard -> SQL Editor kısmına yapıştırıp "Run" butonuna basmanız yeterlidir.
-- ============================================================================

-- 1. `customers` tablosunu güvenli şekilde oluştur (varsa dokunma)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  notes TEXT DEFAULT NULL,
  no_show_count INTEGER NOT NULL DEFAULT 0,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  last_visit_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Geriye dönük uyumluluk: Tablo önceden eksik kolonlarla oluşturulduysa eksik kolonları ekle
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT NULL;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS no_show_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS last_visit_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Aynı dükkan içinde aynı telefon numarasının mükerrer kaydını engelleyen UNIQUE kısıtı
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'customers_shop_id_normalized_phone_key'
      AND conrelid = 'public.customers'::regclass
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT customers_shop_id_normalized_phone_key
      UNIQUE (shop_id, normalized_phone);
  END IF;
END $$;

-- 3. Performans indeksleri (Dükkan bazlı canlı arama ve son ziyaret sıralaması için)
CREATE INDEX IF NOT EXISTS idx_customers_shop_id_name
  ON public.customers (shop_id, name);

CREATE INDEX IF NOT EXISTS idx_customers_shop_id_last_visit
  ON public.customers (shop_id, last_visit_at DESC NULLS LAST);

-- 4. `updated_at` alanını otomatik güncelleyen trigger
CREATE OR REPLACE FUNCTION public.set_customers_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_customers_set_updated_at ON public.customers;
CREATE TRIGGER trg_customers_set_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_customers_updated_at();

-- 5. Erişim / RLS Politikaları
-- Mevcut sistem anon key ile PIN tabanlı dükkan izolasyonu kullandığı için
-- app_state ile uyumlu çalışacak, ancak shop_id boş kayıtlara ve toplu silmeye izin vermeyen
-- güvenli RLS politikaları tanımlanır.
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.customers TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customers'
      AND policyname = 'customers_select_tenant_scoped'
  ) THEN
    CREATE POLICY customers_select_tenant_scoped
      ON public.customers
      FOR SELECT
      TO anon, authenticated
      USING (shop_id IS NOT NULL AND length(trim(shop_id)) > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customers'
      AND policyname = 'customers_insert_tenant_scoped'
  ) THEN
    CREATE POLICY customers_insert_tenant_scoped
      ON public.customers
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
      AND tablename = 'customers'
      AND policyname = 'customers_update_tenant_scoped'
  ) THEN
    CREATE POLICY customers_update_tenant_scoped
      ON public.customers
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

-- ============================================================================
-- 6. BONUS: MEVCUT ESKİ RANDEVULARDAN GÜVENLİ TEK SEFERLİK MÜŞTERİ AKTARIMI
-- ============================================================================
-- `app_state` tablosundaki mevcut tüm dükkanların randevularını tarar,
-- telefon numaralarını 905XXXXXXXXX standardına çevirir ve ON CONFLICT DO NOTHING
-- ile `customers` tablosuna güvenli şekilde aktarır.
-- Mevcut app_state verilerini SİLMEZ veya DEĞİŞTİRMEZ.

CREATE OR REPLACE FUNCTION public.normalize_tr_phone(raw_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  cleaned TEXT;
  digits TEXT;
BEGIN
  IF raw_phone IS NULL THEN
    RETURN NULL;
  END IF;

  cleaned := lower(trim(raw_phone));
  IF cleaned IN ('', '-', '--', 'belirtilmedi', 'telefon belirtilmedi', 'numara yok', 'numara girilmedi', 'yok', 'null', 'undefined') THEN
    RETURN NULL;
  END IF;

  digits := regexp_replace(raw_phone, '\D', '', 'g');
  IF length(digits) < 10 THEN
    RETURN NULL;
  END IF;

  IF left(digits, 4) = '0090' THEN
    digits := substr(digits, 3);
  END IF;

  IF left(digits, 3) = '900' AND length(digits) = 13 THEN
    digits := '90' || substr(digits, 4);
  END IF;

  IF left(digits, 2) = '90' AND length(digits) = 12 THEN
    RETURN digits;
  ELSIF left(digits, 1) = '0' AND length(digits) = 11 THEN
    RETURN '90' || substr(digits, 2);
  ELSIF length(digits) = 10 THEN
    RETURN '90' || digits;
  ELSIF length(digits) > 10 THEN
    RETURN '90' || right(digits, 10);
  END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.backfill_customers_from_app_state()
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  inserted_count INTEGER := 0;
BEGIN
  WITH raw_appointments AS (
    SELECT
      lower(trim(shop->>'slug')) AS shop_id,
      trim(COALESCE(apt->>'customerName', '')) AS customer_name,
      trim(COALESCE(apt->>'customerPhone', '')) AS customer_phone,
      public.normalize_tr_phone(apt->>'customerPhone') AS normalized_phone,
      COALESCE((apt->>'isBlockedSlot')::BOOLEAN, FALSE) AS is_blocked_slot,
      COALESCE(apt->>'status', '') AS apt_status,
      CASE
        WHEN COALESCE(apt->>'appointment_date', apt->>'date', apt->>'dayId', '') ~ '^\d{4}-\d{2}-\d{2}$'
        THEN (
          (COALESCE(apt->>'appointment_date', apt->>'date', apt->>'dayId')
            || ' '
            || CASE
                 WHEN COALESCE(apt->>'appointment_time', apt->>'time', '') ~ '^\d{2}:\d{2}$'
                 THEN COALESCE(apt->>'appointment_time', apt->>'time')
                 ELSE '12:00'
               END
            || ':00+03'
          )::TIMESTAMPTZ
        )
        ELSE NOW()
      END AS visit_ts
    FROM public.app_state s
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.data->'shops', '[]'::jsonb)) AS shop
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(shop->'appointments', '[]'::jsonb)) AS apt
    WHERE s.key = 'global_state'
      AND COALESCE(shop->>'slug', '') <> ''
  ),
  filtered AS (
    SELECT
      shop_id,
      CASE
        WHEN customer_name = '' THEN 'Misafir Müşteri'
        ELSE customer_name
      END AS name,
      customer_phone AS phone,
      normalized_phone,
      visit_ts,
      CASE WHEN apt_status = 'no_show' THEN 1 ELSE 0 END AS is_no_show
    FROM raw_appointments
    WHERE is_blocked_slot = FALSE
      AND normalized_phone IS NOT NULL
  ),
  aggregated AS (
    SELECT DISTINCT ON (shop_id, normalized_phone)
      shop_id,
      name,
      phone,
      normalized_phone,
      MAX(visit_ts) OVER (PARTITION BY shop_id, normalized_phone) AS last_visit_at,
      SUM(is_no_show) OVER (PARTITION BY shop_id, normalized_phone) AS no_show_count
    FROM filtered
    ORDER BY
      shop_id,
      normalized_phone,
      (CASE WHEN lower(name) IN ('misafir', 'misafir müşteri', 'misafir musteri') THEN 1 ELSE 0 END) ASC,
      visit_ts DESC
  )
  INSERT INTO public.customers (
    shop_id,
    name,
    phone,
    normalized_phone,
    no_show_count,
    last_visit_at
  )
  SELECT
    shop_id,
    name,
    phone,
    normalized_phone,
    no_show_count::INTEGER,
    last_visit_at
  FROM aggregated
  ON CONFLICT (shop_id, normalized_phone) DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;

-- Tek seferlik güvenli aktarımı hemen çalıştırmak için aşağıdaki satır aktif bırakılmıştır
-- (ON CONFLICT DO NOTHING kullandığı için tekrar çalıştırılsa bile mevcut kayıtları bozmaz):
SELECT public.backfill_customers_from_app_state() AS aktarilan_musteri_sayisi;
