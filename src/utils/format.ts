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
    label: 'Oversized Heavyweight Tee',
    category: 'Kaos',
    url: '/src/assets/images/fashion_tee_oversized_1796892925970.jpg',
  },
  {
    label: 'Blokecore Knit Jersey',
    category: 'Kaos',
    url: '/src/assets/images/kalcer_blokecore_jersey_1796893445431.jpg',
  },
  {
    label: 'Workshirt Canvas Olive',
    category: 'Kemeja',
    url: '/src/assets/images/kalcer_workshirt_flannel_1796893444589.jpg',
  },
  {
    label: 'Linen Camp Collar Shirt',
    category: 'Kemeja',
    url: '/src/assets/images/fashion_linen_shirt_1796892925639.jpg',
  },
  {
    label: 'Varsity Jacket Archive 92',
    category: 'Jaket',
    url: '/src/assets/images/kalcer_varsity_jacket_1796893444138.jpg',
  },
  {
    label: 'Selvedge Denim Jacket',
    category: 'Jaket',
    url: '/src/assets/images/fashion_denim_jacket_1796892928221.jpg',
  },
  {
    label: 'Carpenter Denim Double-Knee',
    category: 'Celana',
    url: '/src/assets/images/kalcer_cargo_denim_1796893443194.jpg',
  },
  {
    label: 'Pleated Wide Trousers',
    category: 'Celana',
    url: '/src/assets/images/fashion_trousers_pleated_1796892928227.jpg',
  },
  {
    label: 'Corduroy Cap & Beanie',
    category: 'Hijab/Aksesoris',
    url: '/src/assets/images/kalcer_beanie_cap_1796893444204.jpg',
  },
  {
    label: 'Cashmere Neck Scarf',
    category: 'Hijab/Aksesoris',
    url: '/src/assets/images/fashion_hijab_scarf_1796892929321.jpg',
  },
  {
    label: 'Waffle Knit Cardigan Charcoal',
    category: 'Dress',
    url: '/src/assets/images/kalcer_knit_cardigan_1796909727757.jpg',
  },
  {
    label: 'Cable-Knit Sweater Set Sage',
    category: 'Dress',
    url: '/src/assets/images/kalcer_knit_crewneck_1796909728871.jpg',
  },
];

export interface StarterCatalogItem {
  sku: string;
  barcode: string;
  name: string;
  category: ClothingCategory;
  brand: string;
  cost_price: number;
  sell_price: number;
  image_url: string;
  description: string;
  variants: { size: ClothingSize; color: string; color_hex: string; stock: number }[];
}

export const STARTER_FASHION_CATALOG: StarterCatalogItem[] = [
  {
    sku: 'EVL-KMJ-101',
    barcode: '899000201011',
    name: 'Linen Camp Collar Shirt Sand',
    category: 'Kemeja',
    brand: 'Evelyn Culture',
    cost_price: 145000,
    sell_price: 329000,
    image_url: '/src/assets/images/fashion_linen_shirt_1796892925639.jpg',
    description: 'Kemeja kerah terbuka bahan linen blend adem potongan relaxed fit.',
    variants: [
      { size: 'M', color: 'Sand Cream', color_hex: '#D6C7B2', stock: 12 },
      { size: 'L', color: 'Sand Cream', color_hex: '#D6C7B2', stock: 15 },
      { size: 'XL', color: 'Washed Black', color_hex: '#18181B', stock: 10 },
    ],
  },
  {
    sku: 'EVL-KMJ-102',
    barcode: '899000201028',
    name: 'Workshirt Heavy Canvas Boxy',
    category: 'Kemeja',
    brand: 'Evelyn Workwear',
    cost_price: 165000,
    sell_price: 389000,
    image_url: '/src/assets/images/kalcer_workshirt_flannel_1796893444589.jpg',
    description: 'Kemeja kerja kanvas 12oz potongan boxy dengan dua saku utilitas depan.',
    variants: [
      { size: 'M', color: 'Olive Drab', color_hex: '#4D5D43', stock: 10 },
      { size: 'L', color: 'Olive Drab', color_hex: '#4D5D43', stock: 14 },
      { size: 'XL', color: 'Charcoal', color_hex: '#334155', stock: 8 },
    ],
  },
  {
    sku: 'EVL-CLN-201',
    barcode: '899000202018',
    name: 'Pleated Wide Trousers Charcoal',
    category: 'Celana',
    brand: 'Evelyn Atelier',
    cost_price: 195000,
    sell_price: 449000,
    image_url: '/src/assets/images/fashion_trousers_pleated_1796892928227.jpg',
    description: 'Celana bahan lipit depan potongan wide-leg jatuh rapi untuk smart casual.',
    variants: [
      { size: 'M', color: 'Charcoal', color_hex: '#334155', stock: 12 },
      { size: 'L', color: 'Charcoal', color_hex: '#334155', stock: 16 },
      { size: 'XL', color: 'Washed Black', color_hex: '#18181B', stock: 11 },
    ],
  },
  {
    sku: 'EVL-CLN-202',
    barcode: '899000202025',
    name: 'Cargo Twill Parachute Pants',
    category: 'Celana',
    brand: 'Evelyn Workwear',
    cost_price: 185000,
    sell_price: 419000,
    image_url: '/src/assets/images/kalcer_cargo_denim_1796893443194.jpg',
    description: 'Celana kargo twill saku samping ganda dengan tali serut di bagian bawah.',
    variants: [
      { size: 'M', color: 'Olive Drab', color_hex: '#4D5D43', stock: 10 },
      { size: 'L', color: 'Washed Black', color_hex: '#18181B', stock: 15 },
      { size: 'XL', color: 'Washed Black', color_hex: '#18181B', stock: 9 },
    ],
  },
  {
    sku: 'EVL-JKT-301',
    barcode: '899000203015',
    name: 'Raw Selvedge Trucker Jacket',
    category: 'Jaket',
    brand: 'Evelyn Archive',
    cost_price: 295000,
    sell_price: 649000,
    image_url: '/src/assets/images/fashion_denim_jacket_1796892928221.jpg',
    description: 'Jaket denim raw selvedge 14oz dengan jahitan kontras klasik.',
    variants: [
      { size: 'M', color: 'Raw Indigo', color_hex: '#1E293B', stock: 8 },
      { size: 'L', color: 'Raw Indigo', color_hex: '#1E293B', stock: 12 },
      { size: 'XL', color: 'Washed Black', color_hex: '#18181B', stock: 7 },
    ],
  },
  {
    sku: 'EVL-TEE-401',
    barcode: '899000204012',
    name: 'Heavyweight Oversized Tee 240gsm',
    category: 'Kaos',
    brand: 'Evelyn Culture',
    cost_price: 85000,
    sell_price: 199000,
    image_url: '/src/assets/images/fashion_tee_oversized_1796892925970.jpg',
    description: 'Kaos katun combed heavyweight 240gsm kerah tebal rib 3cm.',
    variants: [
      { size: 'M', color: 'Ash Grey', color_hex: '#94A3B8', stock: 18 },
      { size: 'L', color: 'Washed Black', color_hex: '#18181B', stock: 22 },
      { size: 'XL', color: 'Ivory', color_hex: '#E7E5E4', stock: 14 },
    ],
  },
  {
    sku: 'EVL-BLK-402',
    barcode: '899000204029',
    name: 'Blokecore Knit Polo Jersey',
    category: 'Kaos',
    brand: 'Evelyn Terrace',
    cost_price: 175000,
    sell_price: 399000,
    image_url: '/src/assets/images/kalcer_blokecore_jersey_1796893445431.jpg',
    description: 'Jersey rajut kerah retro bergaya terrace blokecore stripe.',
    variants: [
      { size: 'M', color: 'Forest Green', color_hex: '#14532D', stock: 10 },
      { size: 'L', color: 'Forest Green', color_hex: '#14532D', stock: 14 },
      { size: 'XL', color: 'Navy', color_hex: '#1E3A5F', stock: 9 },
    ],
  },
  {
    sku: 'EVL-ACC-501',
    barcode: '899000205019',
    name: 'Fisherman Ribbed Beanie & Scarf',
    category: 'Hijab/Aksesoris',
    brand: 'Evelyn Culture',
    cost_price: 75000,
    sell_price: 179000,
    image_url: '/src/assets/images/fashion_hijab_scarf_1796892929321.jpg',
    description: 'Aksesori rajut lembut harian untuk melengkapi gaya kasual.',
    variants: [
      { size: 'All Size', color: 'Taupe Sand', color_hex: '#A8A29E', stock: 20 },
      { size: 'All Size', color: 'Washed Black', color_hex: '#18181B', stock: 18 },
    ],
  },
  {
    sku: 'EVL-KNT-601',
    barcode: '899000206016',
    name: 'Waffle Knit Cardigan & Polo Set',
    category: 'Dress',
    brand: 'Evelyn Atelier',
    cost_price: 235000,
    sell_price: 529000,
    image_url: '/src/assets/images/kalcer_knit_cardigan_1796909727757.jpg',
    description: 'Cardigan rajut waffle heavyweight dengan setelan polo knit kerah klasik.',
    variants: [
      { size: 'M', color: 'Washed Charcoal', color_hex: '#334155', stock: 10 },
      { size: 'L', color: 'Ivory Cream', color_hex: '#E7E5E4', stock: 12 },
    ],
  },
  {
    sku: 'EVL-KNT-602',
    barcode: '899000206023',
    name: 'Cable-Knit Crewneck Lounge Set',
    category: 'Dress',
    brand: 'Evelyn Atelier',
    cost_price: 265000,
    sell_price: 589000,
    image_url: '/src/assets/images/kalcer_knit_crewneck_1796909728871.jpg',
    description: 'Setelan crewneck dan celana rajut cable-knit sage olive super nyaman.',
    variants: [
      { size: 'M', color: 'Sage Olive', color_hex: '#6B7A5E', stock: 8 },
      { size: 'L', color: 'Sage Olive', color_hex: '#6B7A5E', stock: 10 },
      { size: 'XL', color: 'Oatmeal', color_hex: '#D6C7B2', stock: 6 },
    ],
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
