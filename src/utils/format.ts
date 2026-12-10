import type { CartItem, ClothingCategory, ClothingSize } from '../types/pos';

export const CLOTHING_CATEGORIES: ClothingCategory[] = [
  'Kaos',
  'Kemeja',
  'Jaket',
  'Celana',
  'Hijab/Aksesoris',
  'Dress',
];

export const CATEGORY_LABELS: Record<ClothingCategory, string> = {
  Kaos: 'Kaos & Boxy Tee',
  Kemeja: 'Kemeja & Workshirt',
  Jaket: 'Jaket & Varsity',
  Celana: 'Celana & Carpenter',
  'Hijab/Aksesoris': 'Topi, Beanie & Tas',
  Dress: 'Knit & Setelan',
};

export const POS_FILTER_CATEGORIES: ClothingCategory[] = [
  'Kaos',
  'Kemeja',
  'Jaket',
  'Celana',
  'Hijab/Aksesoris',
  'Dress',
];

export const CLOTHING_SIZES: ClothingSize[] = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'All Size',
];

export const PRESET_FASHION_IMAGES: { label: string; category: ClothingCategory; url: string }[] = [
  {
    label: 'Boxy Tee Washed Charcoal',
    category: 'Kaos',
    url: '/src/assets/images/kalcer_boxy_tee_1796893444821.jpg',
  },
  {
    label: 'Workshirt Canvas Olive',
    category: 'Kemeja',
    url: '/src/assets/images/kalcer_workshirt_flannel_1796893444589.jpg',
  },
  {
    label: 'Varsity Jacket Archive 92',
    category: 'Jaket',
    url: '/src/assets/images/kalcer_varsity_jacket_1796893444138.jpg',
  },
  {
    label: 'Carpenter Denim Double-Knee',
    category: 'Celana',
    url: '/src/assets/images/kalcer_cargo_denim_1796893443194.jpg',
  },
  {
    label: 'Blokecore Knit Jersey',
    category: 'Kaos',
    url: '/src/assets/images/kalcer_blokecore_jersey_1796893445431.jpg',
  },
  {
    label: 'Corduroy Cap & Beanie',
    category: 'Hijab/Aksesoris',
    url: '/src/assets/images/kalcer_beanie_cap_1796893444204.jpg',
  },
];

export const EXPENSE_CATEGORIES = [
  'Sewa Toko',
  'Listrik & Air',
  'Gaji & Komisi Staf',
  'Packaging & Shopping Bag',
  'Iklan & Promosi',
  'Perawatan Butik',
  'Lainnya',
];

export const PROMO_CODES: Record<string, { label: string; type: 'percent' | 'nominal'; value: number; minSpend: number }> = {
  EVELYN10: { label: 'Diskon Butik 10%', type: 'percent', value: 10, minSpend: 250000 },
  NEWMEMBER: { label: 'Potongan Member Rp 50.000', type: 'nominal', value: 50000, minSpend: 350000 },
  VIP15: { label: 'VIP Atelier 15%', type: 'percent', value: 15, minSpend: 750000 },
};

export function formatIDR(amount: number | null | undefined): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatNumber(amount: number | null | undefined): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(num) ? num : 0);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function calcCartItemDiscount(item: CartItem): number {
  const lineGross = item.unit_price * item.qty;
  if (item.discount_value <= 0) return 0;
  if (item.discount_type === 'percent') {
    const pct = Math.min(100, Math.max(0, item.discount_value));
    return Math.round((lineGross * pct) / 100);
  }
  return Math.min(lineGross, Math.max(0, item.discount_value));
}

export function calcCartItemSubtotal(item: CartItem): number {
  const lineGross = item.unit_price * item.qty;
  return Math.max(0, lineGross - calcCartItemDiscount(item));
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function normalizePhoneForWA(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWhatsAppReceiptUrl(params: {
  phone?: string;
  storeName: string;
  invoiceNo: string;
  dateStr: string;
  items: { name: string; variant: string; qty: number; subtotal: number }[];
  discount: number;
  total: number;
  paymentMethod: string;
  pointsEarned?: number;
}): string {
  const lines = [
    `*${params.storeName} — Struk Digital*`,
    `No. Invoice: ${params.invoiceNo}`,
    `Tanggal: ${params.dateStr}`,
    `--------------------------------`,
    ...params.items.map(
      (it) => `${it.qty}x ${it.name} (${it.variant}) — ${formatIDR(it.subtotal)}`
    ),
    `--------------------------------`,
  ];

  if (params.discount > 0) {
    lines.push(`Diskon: -${formatIDR(params.discount)}`);
  }
  lines.push(`*Total Bayar: ${formatIDR(params.total)}*`);
  lines.push(`Pembayaran: ${params.paymentMethod}`);
  if (params.pointsEarned && params.pointsEarned > 0) {
    lines.push(`Poin Didapat: +${params.pointsEarned} Poin`);
  }
  lines.push(`Terima kasih telah berbelanja di ${params.storeName}.`);

  const text = encodeURIComponent(lines.join('\n'));
  const waPhone = params.phone ? normalizePhoneForWA(params.phone) : '';
  return waPhone ? `https://wa.me/${waPhone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number): string => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
