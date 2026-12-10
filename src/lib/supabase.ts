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
  executor: (cleanPayload: Record<string, unknown>) => Promise<{ data: T | null; error: { message: string } | null }>,
  options?: { uuidFallback?: string | null }
): Promise<{ data: T | null; error: { message: string } | null }> {
  const working: Record<string, unknown> = { ...payload };
  const maxAttempts = Object.keys(working).length * 2 + 2;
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

    return res;
  }

  return executor(working);
}

export function normalizeProductRow<T extends Record<string, unknown>>(raw: T): T & {
  sku: string;
  barcode: string;
  name: string;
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
