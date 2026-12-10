import { requireSupabase } from '../lib/supabase';
import type { Product } from '../types/pos';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_RAW_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isValidImageFile(file: File): boolean {
  if (ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function sanitizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export async function compressProductImage(file: File, maxDim = 900): Promise<Blob> {
  if (!isValidImageFile(file)) {
    throw new Error(`Format file "${file.name}" tidak didukung. Gunakan JPG, PNG, atau WEBP.`);
  }
  if (file.size > MAX_RAW_SIZE_BYTES) {
    throw new Error(`Ukuran file "${file.name}" melebihi batas 10 MB.`);
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Gagal membaca gambar "${file.name}".`));
      el.src = bitmapUrl;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.84)
    );
    if (!blob) {
      throw new Error(`Gagal mengompresi gambar "${file.name}".`);
    }
    return blob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadProductImageToSupabase(file: File, skuHint?: string): Promise<string> {
  const client = requireSupabase();
  const compressed = await compressProductImage(file);

  const safeBase = (skuHint || file.name.replace(/\.[^.]+$/, ''))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const objectPath = `products/${safeBase || 'item'}-${Date.now()}.jpg`;

  const { error } = await client.storage
    .from('product-images')
    .upload(objectPath, compressed, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (error) {
    if (error.message.toLowerCase().includes('bucket') || error.message.toLowerCase().includes('not found')) {
      throw new Error(
        'Bucket Storage "product-images" belum ada di Supabase. Jalankan bagian Storage di supabase/schema.sql pada SQL Editor Supabase.'
      );
    }
    throw new Error(`Gagal mengunggah foto: ${error.message}`);
  }

  const { data } = client.storage.from('product-images').getPublicUrl(objectPath);
  return data.publicUrl;
}

export function matchFilenameToProduct(filename: string, products: Product[]): Product | null {
  const stem = filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .trim();

  if (!stem) return null;

  // 1. Exact SKU match
  const exactSku = products.find((p) => p.sku.toLowerCase().replace(/[_-]+/g, ' ') === stem);
  if (exactSku) return exactSku;

  // 2. Filename contains SKU or barcode
  const containsSku = products.find(
    (p) =>
      stem.includes(p.sku.toLowerCase().replace(/[_-]+/g, ' ')) ||
      (p.barcode && stem.includes(p.barcode.toLowerCase()))
  );
  if (containsSku) return containsSku;

  // 3. Name similarity
  const byName = products.find((p) => {
    const prodNorm = p.name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    return prodNorm.includes(stem) || stem.includes(prodNorm);
  });
  return byName || null;
}
