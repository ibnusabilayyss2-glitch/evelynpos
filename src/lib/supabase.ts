import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function isValidHttpUrl(value: string): boolean {
  if (!value || value.includes('your-project-id')) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  isValidHttpUrl(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseAnonKey.includes('your-supabase-anon-key');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Konfigurasi Supabase belum lengkap. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: unknown): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function displayActorLabel(value: unknown, currentProfile?: { id?: string; full_name?: string } | null): string {
  const str = String(value ?? '').trim();
  if (!str) return 'Staf';
  if (isUuidString(str)) {
    if (currentProfile?.id && str.toLowerCase() === currentProfile.id.toLowerCase()) {
      return currentProfile.full_name || 'Staf';
    }
    return 'Staf Cabang';
  }
  return str;
}

/**
 * Menjalankan insert/update/upsert dan otomatis menyesuaikan payload
 * jika skema Supabase lama memiliki perbedaan kolom atau tipe UUID vs teks.
 */
export async function mutateWithSchemaFallback<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  executor: (cleanPayload: Record<string, unknown>) => Promise<{
    data: T | null;
    error: { message: string; details?: string } | null;
  }>,
  options?: { uuidFallback?: string | null }
): Promise<{ data: T | null; error: { message: string; details?: string } | null }> {
  const working: Record<string, unknown> = { ...payload };
  const maxAttempts = Object.keys(working).length * 3 + 4;
  const fallbackUuid = options?.uuidFallback && isUuidString(options.uuidFallback) ? options.uuidFallback : null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await executor(working);
    if (!res.error) return res;

    const colMatch = res.error.message.match(/Could not find the '([^']+)' column/i);
    if (colMatch && colMatch[1] && Object.prototype.hasOwnProperty.call(working, colMatch[1])) {
      delete working[colMatch[1]];
      continue;
    }

    const uuidMatch = res.error.message.match(/invalid input syntax for type uuid:\s*"([^"]*)"/i);
    if (uuidMatch) {
      const badVal = uuidMatch[1];
      let replaced = false;
      for (const [k, v] of Object.entries(working)) {
        if (typeof v === 'string' && v === badVal) {
          working[k] = fallbackUuid;
          replaced = true;
        }
      }
      if (!replaced) {
        for (const k of ['created_by', 'received_by', 'processed_by', 'recorded_by', 'user_id', 'cashier_id']) {
          if (k in working && typeof working[k] === 'string' && !isUuidString(working[k])) {
            working[k] = fallbackUuid;
            replaced = true;
          }
        }
      }
      if (replaced) continue;
    }

    const fkMatch = res.error.message.match(/violates foreign key constraint\s+"([^"]+)"/i);
    if (fkMatch) {
      const constraintName = fkMatch[1].toLowerCase();
      const detailMatch = res.error.details?.match(/Key\s+\(([^)]+)\)=/i);
      const fkColFromDetail = detailMatch?.[1]?.trim();

      const optionalFkCandidates = [
        'shift_id',
        'cashier_id',
        'user_id',
        'customer_id',
        'created_by',
        'received_by',
        'processed_by',
        'recorded_by',
        'updated_by',
        'approved_by',
      ];

      let matchedKey: string | undefined;
      if (fkColFromDetail && Object.prototype.hasOwnProperty.call(working, fkColFromDetail)) {
        matchedKey = fkColFromDetail;
      } else {
        const candidateKeys = Object.keys(working)
          .filter((k) => k !== 'id' && working[k] !== undefined)
          .sort((a, b) => b.length - a.length);
        matchedKey =
          candidateKeys.find((k) => constraintName.includes(k.toLowerCase())) ||
          optionalFkCandidates.find((k) => k in working && working[k] !== null && working[k] !== undefined);
      }

      if (matchedKey && Object.prototype.hasOwnProperty.call(working, matchedKey)) {
        if (working[matchedKey] !== null && working[matchedKey] !== undefined) {
          working[matchedKey] = null;
          continue;
        } else {
          delete working[matchedKey];
          continue;
        }
      }
    }

    return res;
  }

  return executor(working);
}

export function normalizeCategoryValue(
  rawCategory: unknown
): 'Kaos' | 'Kemeja' | 'Jaket' | 'Celana' | 'Dress' | 'Hijab/Aksesoris' {
  const val = String(rawCategory ?? '').trim();
  if (
    val === 'Kaos' ||
    val === 'Kemeja' ||
    val === 'Jaket' ||
    val === 'Celana' ||
    val === 'Dress' ||
    val === 'Hijab/Aksesoris'
  ) {
    return val;
  }
  const lower = val.toLowerCase();
  if (lower.includes('celana') || lower.includes('pants') || lower.includes('denim') || lower.includes('cargo')) {
    return 'Celana';
  }
  if (lower.includes('kemeja') || lower.includes('workshirt') || lower.includes('flannel') || lower.includes('shirt')) {
    return 'Kemeja';
  }
  if (lower.includes('jaket') || lower.includes('jacket') || lower.includes('varsity') || lower.includes('hoodie')) {
    return 'Jaket';
  }
  if (
    lower.includes('topi') ||
    lower.includes('beanie') ||
    lower.includes('tas') ||
    lower.includes('aksesoris') ||
    lower.includes('hijab') ||
    lower.includes('cap')
  ) {
    return 'Hijab/Aksesoris';
  }
  if (lower.includes('knit') || lower.includes('setelan') || lower.includes('dress')) {
    return 'Dress';
  }
  return 'Kaos';
}

export function normalizeProductRow<T extends Record<string, unknown>>(raw: T): T & {
  sku: string;
  barcode: string;
  name: string;
  category: 'Kaos' | 'Kemeja' | 'Jaket' | 'Celana' | 'Dress' | 'Hijab/Aksesoris';
  brand: string;
  cost_price: number;
  sell_price: number;
  image_url: string;
  description: string;
  is_active: boolean;
} {
  return {
    ...raw,
    sku: String(raw.sku ?? ''),
    barcode: String(raw.barcode ?? ''),
    name: String(raw.name ?? ''),
    category: normalizeCategoryValue(raw.category),
    brand: String(raw.brand ?? 'Evelyn Culture'),
    cost_price: Number(raw.cost_price ?? raw.purchase_price ?? raw.buy_price ?? raw.hpp ?? 0),
    sell_price: Number(raw.sell_price ?? raw.selling_price ?? raw.price ?? 0),
    image_url: String(raw.image_url ?? ''),
    description: String(raw.description ?? ''),
    is_active: raw.is_active !== false,
  };
}

export function buildStockFields(value: number): Record<string, number> {
  const safe = Math.max(0, Number(value || 0));
  return {
    stock: safe,
    qty: safe,
    quantity: safe,
    stock_qty: safe,
    stock_quantity: safe,
    current_stock: safe,
    available_stock: safe,
    stok: safe,
  };
}

export function normalizeVariantRow<T extends Record<string, unknown>>(raw: T): T & {
  sku_variant: string;
  barcode: string;
  color_hex: string;
  stock: number;
  min_stock: number;
} {
  return {
    ...raw,
    sku_variant: String(raw.sku_variant ?? raw.sku ?? ''),
    barcode: String(raw.barcode ?? ''),
    color_hex: String(raw.color_hex ?? '#18181B'),
    stock: Number(
      raw.stock ??
        raw.qty ??
        raw.quantity ??
        raw.stock_qty ??
        raw.stock_quantity ??
        raw.current_stock ??
        raw.available_stock ??
        raw.stok ??
        0
    ),
    min_stock: Number(raw.min_stock ?? raw.low_stock_threshold ?? raw.min_qty ?? 5),
  };
}

export function normalizeTransactionRow<T extends Record<string, unknown>>(raw: T): T & {
  invoice_no: string;
  subtotal: number;
  discount_amount: number;
  promo_code: string;
  tax_amount: number;
  total_amount: number;
  total_cost: number;
  payment_method: string;
  amount_paid: number;
  change_amount: number;
  points_earned: number;
  customer_name: string;
  cashier_name: string;
  status: string;
  notes: string;
} {
  const totalVal = Number(
    raw.total_amount ?? raw.total ?? raw.grand_total ?? raw.final_amount ?? raw.final_total ?? 0
  );
  return {
    ...raw,
    invoice_no: String(raw.invoice_no ?? raw.invoice_number ?? raw.code ?? ''),
    subtotal: Number(raw.subtotal ?? raw.sub_total ?? totalVal),
    discount_amount: Number(raw.discount_amount ?? raw.discount ?? raw.total_discount ?? 0),
    promo_code: String(raw.promo_code ?? ''),
    tax_amount: Number(raw.tax_amount ?? raw.tax ?? 0),
    total_amount: totalVal,
    total_cost: Number(raw.total_cost ?? raw.cost_total ?? 0),
    payment_method: String(raw.payment_method ?? raw.method ?? 'Tunai'),
    amount_paid: Number(raw.amount_paid ?? raw.paid_amount ?? raw.cash_received ?? totalVal),
    change_amount: Number(raw.change_amount ?? raw.change ?? 0),
    points_earned: Number(raw.points_earned ?? 0),
    customer_name: String(raw.customer_name ?? 'Pelanggan Umum'),
    cashier_name: String(raw.cashier_name ?? 'Kasir'),
    status: String(raw.status ?? 'completed'),
    notes: String(raw.notes ?? ''),
  };
}

export function normalizeTransactionItemRow<T extends Record<string, unknown>>(raw: T): T & {
  product_name: string;
  sku_variant: string;
  size: string;
  color: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  discount_amount: number;
  subtotal: number;
  returned_qty: number;
} {
  return {
    ...raw,
    product_name: String(raw.product_name ?? 'Produk'),
    sku_variant: String(raw.sku_variant ?? raw.sku ?? ''),
    size: String(raw.size ?? 'All Size'),
    color: String(raw.color ?? 'Signature'),
    qty: Number(raw.qty ?? raw.quantity ?? 1),
    unit_price: Number(raw.unit_price ?? raw.price ?? raw.selling_price ?? raw.sell_price ?? 0),
    unit_cost: Number(raw.unit_cost ?? raw.cost_price ?? raw.purchase_price ?? 0),
    discount_amount: Number(raw.discount_amount ?? raw.discount ?? 0),
    subtotal: Number(raw.subtotal ?? raw.total ?? raw.line_total ?? 0),
    returned_qty: Number(raw.returned_qty ?? 0),
  };
}

export function normalizeCustomerRow<T extends Record<string, unknown>>(raw: T): T & {
  name: string;
  phone: string;
  email: string;
  points: number;
  total_spent: number;
  visits_count: number;
} {
  return {
    ...raw,
    name: String(raw.name ?? 'Pelanggan'),
    phone: String(raw.phone ?? raw.phone_number ?? raw.whatsapp ?? ''),
    email: String(raw.email ?? ''),
    points: Number(raw.points ?? 0),
    total_spent: Number(raw.total_spent ?? 0),
    visits_count: Number(raw.visits_count ?? 0),
  };
}

export function normalizeReturnRow<T extends Record<string, unknown>>(raw: T): T & {
  return_no: string;
  invoice_no: string;
  refund_amount: number;
} {
  return {
    ...raw,
    return_no: String(raw.return_no ?? raw.return_number ?? ''),
    invoice_no: String(raw.invoice_no ?? raw.invoice_number ?? ''),
    refund_amount: Number(raw.refund_amount ?? raw.total_refund ?? raw.amount ?? 0),
  };
}

export function normalizeExpenseRow<T extends Record<string, unknown>>(raw: T): T & {
  expense_date: string;
  amount: number;
} {
  return {
    ...raw,
    expense_date: String(raw.expense_date ?? raw.date ?? String(raw.created_at ?? '').slice(0, 10)),
    amount: Number(raw.amount ?? 0),
  };
}

export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email Anda belum dikonfirmasi. Silakan cek kotak masuk atau folder spam email Anda.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk atau gunakan fitur Lupa Password.';
  }
  if (lower.includes('password should be at least')) {
    return 'Kata sandi harus terdiri dari minimal 6 karakter.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Mohon tunggu beberapa saat sebelum mencoba lagi.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'Gagal terhubung ke server Supabase. Periksa koneksi internet dan URL proyek Anda.';
  }
  return message;
}
