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

/**
 * Menjalankan insert/update/upsert dan otomatis menghapus kolom opsional
 * jika database Supabase lama belum memiliki kolom tersebut di schema cache.
 */
export async function mutateWithSchemaFallback<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  executor: (cleanPayload: Record<string, unknown>) => Promise<{ data: T | null; error: { message: string } | null }>
): Promise<{ data: T | null; error: { message: string } | null }> {
  const working: Record<string, unknown> = { ...payload };
  const maxAttempts = Object.keys(working).length + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await executor(working);
    if (!res.error) return res;

    const match = res.error.message.match(/Could not find the '([^']+)' column/i);
    if (match && match[1] && Object.prototype.hasOwnProperty.call(working, match[1])) {
      delete working[match[1]];
      continue;
    }
    return res;
  }

  return executor(working);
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
