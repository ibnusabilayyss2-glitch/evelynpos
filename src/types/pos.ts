export type UserRole = 'kasir' | 'manager' | 'admin';

export type ClothingCategory =
  | 'Kaos'
  | 'Kemeja'
  | 'Jaket'
  | 'Celana'
  | 'Dress'
  | 'Hijab/Aksesoris';

export type ClothingSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'All Size';

export type PaymentMethod =
  | 'Tunai'
  | 'QRIS'
  | 'Transfer Bank'
  | 'Debit/Kredit'
  | 'Split Payment';

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  is_active: boolean;
  created_at: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  branch_id: string | null;
  is_active: boolean;
  created_at: string;
  branch?: Branch | null;
}

export interface Shift {
  id: string;
  branch_id: string;
  cashier_id: string;
  cashier_name: string;
  opening_cash: number;
  closing_cash: number | null;
  expected_cash: number | null;
  variance: number | null;
  cash_sales_total: number;
  non_cash_sales_total: number;
  status: 'open' | 'closed';
  notes: string;
  opened_at: string;
  closed_at: string | null;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: ClothingCategory;
  brand: string;
  cost_price: number;
  sell_price: number;
  image_url: string;
  description: string;
  is_active: boolean;
  created_at: string;
  variants?: ProductVariant[];
}

export interface ProductVariant {
  id: string;
  product_id: string;
  branch_id: string;
  sku_variant: string;
  barcode: string;
  size: ClothingSize;
  color: string;
  color_hex: string;
  stock: number;
  min_stock: number;
  updated_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  points: number;
  total_spent: number;
  visits_count: number;
  created_at: string;
}

export interface CartItem {
  variant_id: string;
  product_id: string;
  product_name: string;
  sku_variant: string;
  size: ClothingSize;
  color: string;
  color_hex: string;
  image_url: string;
  unit_price: number;
  unit_cost: number;
  qty: number;
  max_stock: number;
  discount_type: 'nominal' | 'percent';
  discount_value: number;
  notes: string;
}

export interface PaymentSplitEntry {
  method: Exclude<PaymentMethod, 'Split Payment'>;
  amount: number;
  reference?: string;
}

export interface Transaction {
  id: string;
  invoice_no: string;
  branch_id: string;
  shift_id: string | null;
  cashier_id: string | null;
  cashier_name: string;
  customer_id: string | null;
  customer_name: string;
  subtotal: number;
  discount_amount: number;
  promo_code: string;
  tax_amount: number;
  total_amount: number;
  total_cost: number;
  payment_method: PaymentMethod;
  payment_details: PaymentSplitEntry[];
  amount_paid: number;
  change_amount: number;
  points_earned: number;
  status: 'completed' | 'returned' | 'partial_return';
  notes: string;
  created_at: string;
  items?: TransactionItem[];
  branch?: Branch | null;
}

export interface TransactionItem {
  id: string;
  transaction_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  sku_variant: string;
  size: ClothingSize | string;
  color: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  discount_type: 'nominal' | 'percent';
  discount_value: number;
  discount_amount: number;
  subtotal: number;
  notes: string;
  returned_qty: number;
}

export interface HeldCart {
  id: string;
  branch_id: string;
  cashier_id: string | null;
  label: string;
  customer_id: string | null;
  items: CartItem[];
  discount_amount: number;
  promo_code: string;
  notes: string;
  created_at: string;
}

export interface StockMovement {
  id: string;
  branch_id: string;
  variant_id: string | null;
  product_name: string;
  variant_label: string;
  type: 'sale' | 'restock' | 'opname' | 'transfer_out' | 'transfer_in' | 'return';
  qty_change: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  reference_id: string;
  user_id: string | null;
  user_name: string;
  created_at: string;
}

export interface TransferItemPayload {
  product_id: string;
  product_name: string;
  source_variant_id: string;
  sku_variant: string;
  size: ClothingSize;
  color: string;
  color_hex: string;
  qty: number;
}

export interface StockTransfer {
  id: string;
  transfer_no: string;
  from_branch_id: string;
  to_branch_id: string;
  status: 'Dikirim' | 'Diterima' | 'Dibatalkan';
  items: TransferItemPayload[];
  notes: string;
  created_by: string;
  received_by: string;
  created_at: string;
  received_at: string | null;
}

export interface ReturnItemPayload {
  transaction_item_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  sku_variant: string;
  size: string;
  color: string;
  qty: number;
  unit_price: number;
  condition: 'Layak Jual' | 'Cacat/Rusak';
  exchange_variant_id?: string | null;
  exchange_label?: string;
}

export interface ReturnRecord {
  id: string;
  return_no: string;
  transaction_id: string;
  invoice_no: string;
  branch_id: string;
  type: 'Retur' | 'Tukar';
  reason: string;
  refund_amount: number;
  exchange_diff: number;
  items: ReturnItemPayload[];
  processed_by: string;
  created_at: string;
}

export interface Expense {
  id: string;
  branch_id: string;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  recorded_by: string;
  created_at: string;
}
