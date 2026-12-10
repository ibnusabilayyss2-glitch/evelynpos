-- ============================================================================
-- evelynPOS — Skrip Perbaikan Tabel yang Belum Ada (Aman untuk Database Lama)
-- Jalankan seluruh skrip ini SEKALI di Supabase -> SQL Editor -> Run.
-- Tidak menghapus data lama Anda.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pastikan tabel shifts (Buka/Tutup Shift Laci Kasir) tersedia
CREATE TABLE IF NOT EXISTS public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  cashier_id UUID,
  cashier_name TEXT NOT NULL DEFAULT 'Kasir',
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

-- 2. Pastikan tabel customers tersedia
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

-- 3. Pastikan tabel transactions tersedia
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no TEXT NOT NULL UNIQUE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  shift_id UUID,
  cashier_id UUID,
  cashier_name TEXT NOT NULL DEFAULT 'Kasir',
  customer_id UUID,
  customer_name TEXT DEFAULT 'Pelanggan Umum',
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  promo_code TEXT DEFAULT '',
  tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  payment_details JSONB NOT NULL DEFAULT '[]'::jsonb,
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0,
  change_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Pastikan tabel transaction_items tersedia
CREATE TABLE IF NOT EXISTS public.transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  product_id UUID,
  variant_id UUID,
  product_name TEXT NOT NULL,
  sku_variant TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT 'All Size',
  color TEXT NOT NULL DEFAULT 'Signature',
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'nominal',
  discount_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  returned_qty INTEGER NOT NULL DEFAULT 0
);

-- 5. Pastikan tabel held_carts (Parkir Transaksi) tersedia
CREATE TABLE IF NOT EXISTS public.held_carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  cashier_id UUID,
  label TEXT NOT NULL,
  customer_id UUID,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  promo_code TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Pastikan tabel stock_movements (Riwayat Mutasi Stok) tersedia
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  variant_id UUID,
  product_name TEXT NOT NULL,
  variant_label TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  qty_change INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL DEFAULT 0,
  new_stock INTEGER NOT NULL DEFAULT 0,
  reason TEXT DEFAULT '',
  reference_id TEXT DEFAULT '',
  user_id UUID,
  user_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Pastikan tabel returns (Retur & Tukar Barang) tersedia
CREATE TABLE IF NOT EXISTS public.returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_no TEXT NOT NULL UNIQUE,
  transaction_id UUID,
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

-- 8. Pastikan tabel expenses (Buku Kas & Biaya Operasional) tersedia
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

-- 9. Aktifkan RLS & Kebijakan Akses Authenticated pada seluruh tabel
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches', 'profiles', 'shifts', 'products', 'product_variants',
    'customers', 'transactions', 'transaction_items', 'held_carts',
    'stock_movements', 'stock_transfers', 'returns', 'expenses'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_auth_all" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_auth_all" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      tbl, tbl
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "branches_select_all" ON public.branches;
CREATE POLICY "branches_select_all" ON public.branches FOR SELECT TO anon, authenticated USING (true);

-- 10. Refresh schema cache PostgREST Supabase agar tabel baru langsung aktif
NOTIFY pgrst, 'reload schema';
