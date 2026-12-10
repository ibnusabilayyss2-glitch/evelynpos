-- ============================================================================
-- evelynPOS — Enterprise Fashion Retail POS & ERP Database Schema (Supabase)
-- Jalankan seluruh skrip ini pada Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. TABEL CABANG (BRANCHES)
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. TABEL PROFIL PENGGUNA (PROFILES)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'kasir' CHECK (role IN ('kasir', 'manager', 'admin')),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. TABEL SHIFT KASIR (SHIFTS / CASH DRAWER)
CREATE TABLE IF NOT EXISTS public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  cashier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cashier_name TEXT NOT NULL,
  opening_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(14, 2),
  expected_cash NUMERIC(14, 2),
  variance NUMERIC(14, 2),
  cash_sales_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  non_cash_sales_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  notes TEXT DEFAULT '',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

-- 4. TABEL PRODUK (PRODUCTS)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Kaos', 'Kemeja', 'Jaket', 'Celana', 'Dress', 'Hijab/Aksesoris')),
  brand TEXT NOT NULL DEFAULT 'Evelyn Atelier',
  cost_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sell_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  image_url TEXT DEFAULT '',
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. TABEL VARIAN PRODUK PER CABANG (PRODUCT VARIANTS)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  sku_variant TEXT NOT NULL,
  barcode TEXT DEFAULT '',
  size TEXT NOT NULL CHECK (size IN ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'All Size')),
  color TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#334155',
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, branch_id, size, color)
);

-- Pastikan kolom opsional ada jika tabel sudah dibuat sebelumnya
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS barcode TEXT DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT 'Evelyn Culture';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS barcode TEXT DEFAULT '';
ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS color_hex TEXT NOT NULL DEFAULT '#334155';
ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS min_stock INTEGER NOT NULL DEFAULT 5;
ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 6. TABEL PELANGGAN / MEMBER (CUSTOMERS)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT DEFAULT '',
  points INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(14, 2) NOT NULL DEFAULT 0,
  visits_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. TABEL TRANSAKSI PENJUALAN (TRANSACTIONS)
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no TEXT NOT NULL UNIQUE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  shift_id UUID REFERENCES public.shifts(id) ON DELETE SET NULL,
  cashier_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  cashier_name TEXT NOT NULL DEFAULT 'Kasir',
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT DEFAULT 'Pelanggan Umum',
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  promo_code TEXT DEFAULT '',
  tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_details JSONB NOT NULL DEFAULT '[]'::jsonb,
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0,
  change_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'returned', 'partial_return')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. TABEL ITEM TRANSAKSI (TRANSACTION ITEMS)
CREATE TABLE IF NOT EXISTS public.transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  sku_variant TEXT NOT NULL,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'nominal' CHECK (discount_type IN ('nominal', 'percent')),
  discount_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  returned_qty INTEGER NOT NULL DEFAULT 0
);

-- 9. TABEL PARKIR KERANJANG (HELD CARTS)
CREATE TABLE IF NOT EXISTS public.held_carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  cashier_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  promo_code TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. TABEL LOG MUTASI STOK (STOCK MOVEMENTS / AUDIT LOG)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  variant_label TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sale', 'restock', 'opname', 'transfer_out', 'transfer_in', 'return')),
  qty_change INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL DEFAULT 0,
  new_stock INTEGER NOT NULL DEFAULT 0,
  reason TEXT DEFAULT '',
  reference_id TEXT DEFAULT '',
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. TABEL TRANSFER STOK ANTAR CABANG (STOCK TRANSFERS)
CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_no TEXT NOT NULL UNIQUE,
  from_branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  to_branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'Dikirim' CHECK (status IN ('Dikirim', 'Diterima', 'Dibatalkan')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  received_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ
);

-- 12. TABEL RETUR & PENUKARAN BARANG (RETURNS)
CREATE TABLE IF NOT EXISTS public.returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_no TEXT NOT NULL UNIQUE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  invoice_no TEXT NOT NULL,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('Retur', 'Tukar')),
  reason TEXT NOT NULL,
  refund_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  exchange_diff NUMERIC(14, 2) NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  processed_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. TABEL PENGELUARAN OPERASIONAL (EXPENSES)
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INDEKS PERFORMA
CREATE INDEX IF NOT EXISTS idx_variants_branch ON public.product_variants(branch_id);
CREATE INDEX IF NOT EXISTS idx_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_transactions_branch_date ON public.transactions(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON public.transactions(invoice_no);
CREATE INDEX IF NOT EXISTS idx_movements_branch_date ON public.stock_movements(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_branch_date ON public.expenses(branch_id, expense_date DESC);

-- TRIGGER OTOMATIS MEMBUAT PROFIL SAAT SIGN UP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_branch UUID;
  v_branch_raw TEXT;
BEGIN
  v_role := COALESCE(NULLIF(new.raw_user_meta_data->>'role', ''), 'kasir');
  IF v_role NOT IN ('kasir', 'manager', 'admin') THEN
    v_role := 'kasir';
  END IF;

  v_branch_raw := NULLIF(new.raw_user_meta_data->>'branch_id', '');
  IF v_branch_raw IS NOT NULL AND v_branch_raw ~ '^[0-9a-fA-F-]{36}$' THEN
    SELECT id INTO v_branch FROM public.branches WHERE id = v_branch_raw::UUID LIMIT 1;
  END IF;

  IF v_branch IS NULL THEN
    SELECT id INTO v_branch FROM public.branches WHERE is_active = true ORDER BY created_at ASC LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, role, branch_id)
  VALUES (
    new.id,
    COALESCE(NULLIF(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
    COALESCE(new.email, ''),
    v_role,
    v_branch
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- AKTIFKAN ROW LEVEL SECURITY (RLS)
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.held_carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- KEBIJAKAN RLS (Branches dapat dibaca sebelum login untuk dropdown pendaftaran)
DROP POLICY IF EXISTS "branches_select_all" ON public.branches;
CREATE POLICY "branches_select_all" ON public.branches FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "branches_admin_write" ON public.branches;
CREATE POLICY "branches_admin_write" ON public.branches FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_auth_read" ON public.profiles;
CREATE POLICY "profiles_auth_read" ON public.profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_auth_write" ON public.profiles;
CREATE POLICY "profiles_auth_write" ON public.profiles FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "shifts_auth_all" ON public.shifts;
CREATE POLICY "shifts_auth_all" ON public.shifts FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "products_auth_all" ON public.products;
CREATE POLICY "products_auth_all" ON public.products FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "variants_auth_all" ON public.product_variants;
CREATE POLICY "variants_auth_all" ON public.product_variants FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "customers_auth_all" ON public.customers;
CREATE POLICY "customers_auth_all" ON public.customers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "transactions_auth_all" ON public.transactions;
CREATE POLICY "transactions_auth_all" ON public.transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "transaction_items_auth_all" ON public.transaction_items;
CREATE POLICY "transaction_items_auth_all" ON public.transaction_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "held_carts_auth_all" ON public.held_carts;
CREATE POLICY "held_carts_auth_all" ON public.held_carts FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_movements_auth_all" ON public.stock_movements;
CREATE POLICY "stock_movements_auth_all" ON public.stock_movements FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_transfers_auth_all" ON public.stock_transfers;
CREATE POLICY "stock_transfers_auth_all" ON public.stock_transfers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "returns_auth_all" ON public.returns;
CREATE POLICY "returns_auth_all" ON public.returns FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "expenses_auth_all" ON public.expenses;
CREATE POLICY "expenses_auth_all" ON public.expenses FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- DATA AWAL CABANG & KATALOG BAJU KALCER COWO CONTOH
INSERT INTO public.branches (code, name, address, phone) VALUES
  ('EVL-JKT', 'Store Utama Kemang Jakarta', 'Jl. Kemang Raya No. 48, Mampang Prapatan, Jakarta Selatan', '021-5550148'),
  ('EVL-BDG', 'Cabang Bandung Trunojoyo', 'Jl. Trunojoyo No. 112, Citarum, Bandung', '022-4210889'),
  ('EVL-SBY', 'Cabang Surabaya Tunjungan', 'Jl. Tunjungan No. 74, Genteng, Surabaya', '031-5349021')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.products (sku, barcode, name, category, brand, cost_price, sell_price, image_url, description) VALUES
  ('EVL-TEE-001', '899000100101', 'Boxy Tee Heavyweight 240gsm Washed Charcoal', 'Kaos', 'Evelyn Culture', 95000, 229000, '/src/assets/images/kalcer_boxy_tee_1796893444821.jpg', 'Katun combed 240gsm acid-wash dengan potongan boxy drop-shoulder.'),
  ('EVL-WRK-002', '899000100201', 'Workshirt Canvas Cropped Olive & Charcoal', 'Kemeja', 'Evelyn Workwear', 165000, 389000, '/src/assets/images/kalcer_workshirt_flannel_1796893444589.jpg', 'Canvas 12oz potongan boxy dengan dua saku utilitas depan.'),
  ('EVL-VST-003', '899000100301', 'Varsity Jacket Archive 92 Wool Navy', 'Jaket', 'Evelyn Archive', 340000, 799000, '/src/assets/images/kalcer_varsity_jacket_1796893444138.jpg', 'Jaket varsity wool blend lengan faux-leather dengan patch chenille.'),
  ('EVL-CRP-004', '899000100401', 'Carpenter Denim Double-Knee Washed Black', 'Celana', 'Evelyn Workwear', 215000, 499000, '/src/assets/images/kalcer_cargo_denim_1796893443194.jpg', 'Celana baggy wide-leg carpenter denim 13.5oz detail double-knee.'),
  ('EVL-BLK-005', '899000100501', 'Blokecore Knit Polo Jersey Forest Stripe', 'Kaos', 'Evelyn Terrace', 185000, 429000, '/src/assets/images/kalcer_blokecore_jersey_1796893445431.jpg', 'Jersey rajut kerah retro bergaya terrace blokecore.'),
  ('EVL-ACC-006', '899000100601', 'Corduroy 6-Panel Cap & Fisherman Beanie', 'Hijab/Aksesoris', 'Evelyn Culture', 75000, 189000, '/src/assets/images/kalcer_beanie_cap_1796893444204.jpg', 'Topi korduroi, beanie rajut ribbed, dan tas selempang kanvas.')
ON CONFLICT (sku) DO NOTHING;

-- BUAT VARIAN STOK OTOMATIS UNTUK SETIAP CABANG JIKA BELUM ADA
DO $$
DECLARE
  b RECORD;
  p RECORD;
BEGIN
  FOR b IN SELECT id, code FROM public.branches LOOP
    FOR p IN SELECT id, sku, category FROM public.products LOOP
      IF p.category = 'Hijab/Aksesoris' THEN
        INSERT INTO public.product_variants (product_id, branch_id, sku_variant, barcode, size, color, color_hex, stock, min_stock)
        VALUES
          (p.id, b.id, p.sku || '-ALL-CHR', p.sku || '01', 'All Size', 'Washed Charcoal', '#334155', 20, 5),
          (p.id, b.id, p.sku || '-ALL-FOR', p.sku || '02', 'All Size', 'Forest Green', '#14532D', 16, 5)
        ON CONFLICT (product_id, branch_id, size, color) DO NOTHING;
      ELSE
        INSERT INTO public.product_variants (product_id, branch_id, sku_variant, barcode, size, color, color_hex, stock, min_stock)
        VALUES
          (p.id, b.id, p.sku || '-M-BLK', p.sku || '21', 'M', 'Washed Black', '#18181B', 12, 4),
          (p.id, b.id, p.sku || '-L-BLK', p.sku || '22', 'L', 'Washed Black', '#18181B', 18, 5),
          (p.id, b.id, p.sku || '-XL-BLK', p.sku || '23', 'XL', 'Washed Black', '#18181B', 14, 4),
          (p.id, b.id, p.sku || '-L-OLV', p.sku || '24', 'L', 'Olive Drab', '#4D5D43', 9, 3)
        ON CONFLICT (product_id, branch_id, size, color) DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;
END $$;

INSERT INTO public.customers (name, phone, email, points, total_spent, visits_count) VALUES
  ('Bima Prakoso', '081288991122', 'bima.prakoso@mail.com', 260, 2600000, 5),
  ('Dimas Mahendra', '081377665544', 'dimas.mahendra@mail.com', 140, 1400000, 3)
ON CONFLICT (phone) DO NOTHING;

-- 14. SUPABASE STORAGE BUCKET UNTUK FOTO PRODUK (UPLOAD DARI LAPTOP)
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_auth_insert" ON storage.objects;
CREATE POLICY "product_images_auth_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_auth_update" ON storage.objects;
CREATE POLICY "product_images_auth_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_auth_delete" ON storage.objects;
CREATE POLICY "product_images_auth_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images');

-- Segarkan schema cache PostgREST Supabase agar kolom baru langsung terbaca
NOTIFY pgrst, 'reload schema';

