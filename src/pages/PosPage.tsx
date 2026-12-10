import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Barcode,
  Clock,
  CreditCard,
  PauseCircle,
  Percent,
  Plus,
  Minus,
  Search,
  Shirt,
  ShoppingBag,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  buildStockFields,
  mutateWithSchemaFallback,
  normalizeCustomerRow,
  normalizeProductRow,
  normalizeTransactionItemRow,
  normalizeTransactionRow,
  normalizeVariantRow,
  requireSupabase,
} from '../lib/supabase';
import type {
  CartItem,
  ClothingCategory,
  Customer,
  HeldCart,
  PaymentMethod,
  PaymentSplitEntry,
  Product,
  ProductVariant,
  Transaction,
  TransactionItem,
} from '../types/pos';
import {
  CATEGORY_LABELS,
  POS_FILTER_CATEGORIES,
  PROMO_CODES,
  calcCartItemDiscount,
  calcCartItemSubtotal,
  formatDateTime,
  formatIDR,
  generateCode,
} from '../utils/format';
import { CustomerModal } from '../components/CustomerModal';
import { PaymentModal } from '../components/PaymentModal';
import { ReceiptModal } from '../components/ReceiptModal';

interface OutletCtx {
  openShiftModal: () => void;
}

export function PosPage() {
  const { activeBranchId, activeBranch, activeShift, profile, refreshShift } = useAuth();
  const { showToast } = useToast();
  const { openShiftModal } = useOutletContext<OutletCtx>();

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'Semua' | ClothingCategory>('Semua');

  // Active variant selector modal for a product
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null);

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string>('');
  const [manualTxDiscount, setManualTxDiscount] = useState<number>(0);

  // Item discount / note editing modal
  const [editingCartIdx, setEditingCartIdx] = useState<number | null>(null);

  // Modals
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receiptData, setReceiptData] = useState<{
    transaction: Transaction;
    items: TransactionItem[];
    customerPhone?: string;
  } | null>(null);

  const fetchCatalogAndCustomers = useCallback(async () => {
    if (!activeBranchId) return;
    setLoadingCatalog(true);
    try {
      const client = requireSupabase();
      const [prodRes, varRes, custRes, heldRes] = await Promise.all([
        client.from('products').select('*').order('name', { ascending: true }),
        client.from('product_variants').select('*').eq('branch_id', activeBranchId).order('size', { ascending: true }),
        client.from('customers').select('*').order('name', { ascending: true }),
        client
          .from('held_carts')
          .select('*')
          .eq('branch_id', activeBranchId)
          .order('created_at', { ascending: false }),
      ]);

      if (prodRes.error) {
        showToast(`Gagal memuat katalog produk: ${prodRes.error.message}`, 'error');
      } else if (prodRes.data) {
        setProducts(
          (prodRes.data as Record<string, unknown>[])
            .map((r) => normalizeProductRow(r) as unknown as Product)
            .filter((p) => p.is_active !== false)
        );
      }
      if (varRes.error) {
        showToast(`Gagal memuat varian stok: ${varRes.error.message}`, 'error');
      } else if (varRes.data) {
        setVariants(
          (varRes.data as Record<string, unknown>[]).map((r) => normalizeVariantRow(r) as unknown as ProductVariant)
        );
      }
      if (!custRes.error && custRes.data) {
        setCustomers(
          (custRes.data as Record<string, unknown>[]).map((r) => normalizeCustomerRow(r) as unknown as Customer)
        );
      }
      if (!heldRes.error && heldRes.data) setHeldCarts(heldRes.data as HeldCart[]);
    } catch (err) {
      showToast(`Gagal memuat data kasir: ${(err as Error).message}`, 'error');
    } finally {
      setLoadingCatalog(false);
    }
  }, [activeBranchId, showToast]);

  useEffect(() => {
    fetchCatalogAndCustomers();
  }, [fetchCatalogAndCustomers]);

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, ProductVariant[]>();
    for (const v of variants) {
      const list = map.get(v.product_id) || [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [variants]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: products.length };
    for (const p of products) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'Semua' && p.category !== activeCategory) return false;
      if (!q) return true;
      const pVariants = variantsByProduct.get(p.id) || [];
      const matchesProduct =
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q);
      const matchesVariant = pVariants.some(
        (v) =>
          (v.sku_variant || '').toLowerCase().includes(q) ||
          (v.barcode || '').toLowerCase().includes(q) ||
          (v.color || '').toLowerCase().includes(q)
      );
      return matchesProduct || matchesVariant;
    });
  }, [products, variantsByProduct, activeCategory, searchQuery]);

  const addVariantToCart = useCallback(
    (product: Product, variant: ProductVariant) => {
      if (variant.stock <= 0) {
        showToast(`Stok ${product.name} (${variant.size}/${variant.color}) sedang habis.`, 'error');
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((item) => item.variant_id === variant.id);
        if (idx >= 0) {
          const existing = prev[idx];
          if (existing.qty >= variant.stock) {
            showToast(`Maksimal stok tersedia untuk varian ini adalah ${variant.stock} pcs.`, 'info');
            return prev;
          }
          const next = [...prev];
          next[idx] = { ...existing, qty: existing.qty + 1, max_stock: variant.stock };
          return next;
        }
        return [
          ...prev,
          {
            variant_id: variant.id,
            product_id: product.id,
            product_name: product.name,
            sku_variant: variant.sku_variant,
            size: variant.size,
            color: variant.color,
            color_hex: variant.color_hex,
            image_url: product.image_url,
            unit_price: Number(product.sell_price),
            unit_cost: Number(product.cost_price),
            qty: 1,
            max_stock: variant.stock,
            discount_type: 'nominal',
            discount_value: 0,
            notes: '',
          },
        ];
      });
    },
    [showToast]
  );

  // Barcode scanner instant enter handler
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    const exactVariant = variants.find(
      (v) =>
        (v.barcode || '').toLowerCase() === q ||
        (v.sku_variant || '').toLowerCase() === q
    );
    if (exactVariant) {
      const prod = products.find((p) => p.id === exactVariant.product_id);
      if (prod) {
        addVariantToCart(prod, exactVariant);
        setSearchQuery('');
        showToast(`Ditambahkan: ${prod.name} (${exactVariant.size}/${exactVariant.color})`, 'success');
        return;
      }
    }

    const exactProduct = products.find(
      (p) => (p.barcode || '').toLowerCase() === q || (p.sku || '').toLowerCase() === q
    );
    if (exactProduct) {
      const pVars = (variantsByProduct.get(exactProduct.id) || []).filter((v) => v.stock > 0);
      if (pVars.length === 1) {
        addVariantToCart(exactProduct, pVars[0]);
        setSearchQuery('');
      } else {
        setVariantModalProduct(exactProduct);
      }
    }
  };

  const subtotalAfterItemDiscounts = useMemo(
    () => cart.reduce((sum, item) => sum + calcCartItemSubtotal(item), 0),
    [cart]
  );

  const promoDiscount = useMemo(() => {
    if (!appliedPromo) return 0;
    const promo = PROMO_CODES[appliedPromo];
    if (!promo) return 0;
    if (subtotalAfterItemDiscounts < promo.minSpend) return 0;
    return promo.type === 'percent'
      ? Math.round((subtotalAfterItemDiscounts * promo.value) / 100)
      : Math.min(subtotalAfterItemDiscounts, promo.value);
  }, [appliedPromo, subtotalAfterItemDiscounts]);

  const totalTxDiscount = Math.min(
    subtotalAfterItemDiscounts,
    promoDiscount + Math.max(0, manualTxDiscount)
  );
  const grandTotal = Math.max(0, subtotalAfterItemDiscounts - totalTxDiscount);

  const applyPromoCode = () => {
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo('');
      return;
    }
    const promo = PROMO_CODES[code];
    if (!promo) {
      showToast('Kode promo tidak valid. Coba: EVELYN10, NEWMEMBER, atau VIP15.', 'error');
      return;
    }
    if (subtotalAfterItemDiscounts < promo.minSpend) {
      showToast(`Minimal belanja untuk kode ${code} adalah ${formatIDR(promo.minSpend)}.`, 'info');
      return;
    }
    setAppliedPromo(code);
    showToast(`Promo ${promo.label} diterapkan.`, 'success');
  };

  const handleHoldCart = useCallback(async () => {
    if (cart.length === 0) return;
    try {
      const client = requireSupabase();
      const label = selectedCustomer
        ? `${selectedCustomer.name} (${cart.length} item)`
        : `Parkir #${heldCarts.length + 1} (${cart.length} item)`;

      const { data, error } = await mutateWithSchemaFallback<HeldCart>(
        {
          branch_id: activeBranchId,
          cashier_id: profile?.id || null,
          label,
          customer_id: selectedCustomer?.id || null,
          items: cart,
          discount_amount: manualTxDiscount,
          promo_code: appliedPromo,
          notes: '',
        },
        async (cleanPayload) => {
          const res = await client
            .from('held_carts')
            .insert(cleanPayload)
            .select('*')
            .single();
          return { data: res.data as HeldCart | null, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );

      if (error) {
        showToast(`Gagal memarkir transaksi: ${error.message}`, 'error');
        return;
      }

      setHeldCarts((prev) => [data as HeldCart, ...prev]);
      setCart([]);
      setSelectedCustomer(null);
      setAppliedPromo('');
      setPromoCodeInput('');
      setManualTxDiscount(0);
      showToast(`Keranjang diparkir sebagai "${label}".`, 'info');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  }, [
    cart,
    selectedCustomer,
    heldCarts.length,
    activeBranchId,
    profile?.id,
    manualTxDiscount,
    appliedPromo,
    showToast,
  ]);

  const handleRestoreHeldCart = async (held: HeldCart) => {
    setCart(held.items || []);
    setManualTxDiscount(Number(held.discount_amount || 0));
    setAppliedPromo(held.promo_code || '');
    setPromoCodeInput(held.promo_code || '');
    const cust = held.customer_id ? customers.find((c) => c.id === held.customer_id) || null : null;
    setSelectedCustomer(cust);

    const client = requireSupabase();
    await client.from('held_carts').delete().eq('id', held.id);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
    setHeldModalOpen(false);
    showToast('Transaksi diparkir berhasil dipanggil kembali.', 'success');
  };

  const handleDeleteHeldCart = async (id: string) => {
    const client = requireSupabase();
    await client.from('held_carts').delete().eq('id', id);
    setHeldCarts((prev) => prev.filter((h) => h.id !== id));
  };

  const handleOpenPayment = useCallback(() => {
    if (cart.length === 0) {
      showToast('Keranjang masih kosong.', 'info');
      return;
    }
    if (!activeShift) {
      showToast('Silakan buka shift laci kasir terlebih dahulu sebelum memproses pembayaran.', 'info');
      openShiftModal();
      return;
    }
    setPaymentModalOpen(true);
  }, [cart.length, activeShift, openShiftModal, showToast]);

  // Keyboard shortcuts: F1 Search, F2 Bayar, F4 Hold, Esc Close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleOpenPayment();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleHoldCart();
      } else if (e.key === 'Escape') {
        setVariantModalProduct(null);
        setEditingCartIdx(null);
        setCustomerModalOpen(false);
        setHeldModalOpen(false);
        setPaymentModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOpenPayment, handleHoldCart]);

  const handleConfirmPayment = async (paymentPayload: {
    paymentMethod: PaymentMethod;
    paymentDetails: PaymentSplitEntry[];
    amountPaid: number;
    changeAmount: number;
    notes: string;
  }) => {
    const client = requireSupabase();
    const invoiceNo = generateCode('INV');
    const totalCost = cart.reduce((sum, item) => sum + item.unit_cost * item.qty, 0);
    const pointsEarned = selectedCustomer ? Math.floor(grandTotal / 10000) : 0;

    const { data: txData, error: txError } = await mutateWithSchemaFallback<Record<string, unknown>>(
      {
        invoice_no: invoiceNo,
        invoice_number: invoiceNo,
        branch_id: activeBranchId,
        shift_id: activeShift?.id || null,
        cashier_id: profile?.id || null,
        user_id: profile?.id || null,
        cashier_name: profile?.full_name || 'Kasir',
        customer_id: selectedCustomer?.id || null,
        customer_name: selectedCustomer?.name || 'Pelanggan Umum',
        subtotal: subtotalAfterItemDiscounts,
        sub_total: subtotalAfterItemDiscounts,
        discount_amount: totalTxDiscount,
        discount: totalTxDiscount,
        total_discount: totalTxDiscount,
        promo_code: appliedPromo,
        tax_amount: 0,
        tax: 0,
        total_amount: grandTotal,
        total: grandTotal,
        grand_total: grandTotal,
        final_amount: grandTotal,
        total_cost: totalCost,
        cost_total: totalCost,
        payment_method: paymentPayload.paymentMethod,
        method: paymentPayload.paymentMethod,
        payment_status: 'paid',
        payment_details: paymentPayload.paymentDetails,
        amount_paid: paymentPayload.amountPaid,
        paid_amount: paymentPayload.amountPaid,
        cash_received: paymentPayload.amountPaid,
        change_amount: paymentPayload.changeAmount,
        change: paymentPayload.changeAmount,
        points_earned: pointsEarned,
        status: 'completed',
        notes: paymentPayload.notes,
      },
      async (cleanPayload) => {
        const res = await client
          .from('transactions')
          .insert(cleanPayload)
          .select('*')
          .single();
        return { data: res.data as Record<string, unknown> | null, error: res.error };
      },
      { uuidFallback: profile?.id || null }
    );

    if (txError || !txData) {
      showToast(`Gagal menyimpan transaksi: ${txError?.message || 'Error'}`, 'error');
      return;
    }

    const normalizedTx = normalizeTransactionRow(txData) as unknown as Transaction;
    const tx: Transaction = {
      ...normalizedTx,
      invoice_no: normalizedTx.invoice_no || invoiceNo,
      cashier_name:
        txData.cashier_name ? String(txData.cashier_name) : profile?.full_name || 'Kasir',
      customer_name:
        txData.customer_name
          ? String(txData.customer_name)
          : selectedCustomer?.name || 'Pelanggan Umum',
      payment_method:
        txData.payment_method || txData.method
          ? normalizedTx.payment_method
          : paymentPayload.paymentMethod,
      payment_details:
        Array.isArray(txData.payment_details) && txData.payment_details.length > 0
          ? (txData.payment_details as PaymentSplitEntry[])
          : paymentPayload.paymentDetails,
    };

    const insertedItems: TransactionItem[] = [];
    for (const item of cart) {
      const lineSub = calcCartItemSubtotal(item);
      const lineDisc = calcCartItemDiscount(item);
      const { data: tiRow } = await mutateWithSchemaFallback<Record<string, unknown>>(
        {
          transaction_id: tx.id,
          branch_id: activeBranchId,
          product_id: item.product_id,
          variant_id: item.variant_id,
          product_name: item.product_name,
          sku_variant: item.sku_variant,
          sku: item.sku_variant,
          size: item.size,
          color: item.color,
          qty: item.qty,
          quantity: item.qty,
          unit_price: item.unit_price,
          price: item.unit_price,
          sell_price: item.unit_price,
          selling_price: item.unit_price,
          unit_cost: item.unit_cost,
          cost_price: item.unit_cost,
          discount_type: item.discount_type,
          discount_value: item.discount_value,
          discount_amount: lineDisc,
          discount: lineDisc,
          subtotal: lineSub,
          total: lineSub,
          line_total: lineSub,
          total_price: lineSub,
          notes: item.notes,
          returned_qty: 0,
        },
        async (cleanPayload) => {
          const res = await client
            .from('transaction_items')
            .insert(cleanPayload)
            .select('*')
            .single();
          return { data: res.data as Record<string, unknown> | null, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );
      if (tiRow) {
        insertedItems.push(normalizeTransactionItemRow(tiRow) as unknown as TransactionItem);
      }
    }

    // Deduct stock & write stock_movements
    for (const item of cart) {
      const currentVar = variants.find((v) => v.id === item.variant_id);
      const prevStock = currentVar?.stock ?? item.max_stock;
      const nextStock = Math.max(0, prevStock - item.qty);

      await mutateWithSchemaFallback(
        { ...buildStockFields(nextStock), updated_at: new Date().toISOString() },
        async (cleanPayload) => {
          const res = await client
            .from('product_variants')
            .update(cleanPayload)
            .eq('id', item.variant_id);
          return { data: res.data, error: res.error };
        }
      );

      await mutateWithSchemaFallback(
        {
          branch_id: activeBranchId,
          variant_id: item.variant_id,
          product_name: item.product_name,
          variant_label: `${item.size} / ${item.color}`,
          type: 'sale',
          qty_change: -item.qty,
          previous_stock: prevStock,
          new_stock: nextStock,
          reason: `Penjualan ${invoiceNo}`,
          reference_id: invoiceNo,
          user_id: profile?.id || null,
          user_name: profile?.full_name || 'Kasir',
        },
        async (cleanPayload) => {
          const res = await client.from('stock_movements').insert(cleanPayload);
          return { data: res.data, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );
    }

    // Update shift totals
    if (activeShift) {
      const cashPortion = paymentPayload.paymentDetails
        .filter((d) => d.method === 'Tunai')
        .reduce((s, d) => s + d.amount, 0);
      const nonCashPortion = grandTotal - cashPortion;

      await mutateWithSchemaFallback(
        {
          cash_sales_total: Number(activeShift.cash_sales_total) + cashPortion,
          non_cash_sales_total: Number(activeShift.non_cash_sales_total) + nonCashPortion,
        },
        async (cleanPayload) => {
          const res = await client
            .from('shifts')
            .update(cleanPayload)
            .eq('id', activeShift.id);
          return { data: res.data, error: res.error };
        }
      );

      await refreshShift();
    }

    // Update customer loyalty points
    if (selectedCustomer) {
      await mutateWithSchemaFallback(
        {
          points: selectedCustomer.points + pointsEarned,
          total_spent: Number(selectedCustomer.total_spent) + grandTotal,
          visits_count: selectedCustomer.visits_count + 1,
        },
        async (cleanPayload) => {
          const res = await client
            .from('customers')
            .update(cleanPayload)
            .eq('id', selectedCustomer.id);
          return { data: res.data, error: res.error };
        }
      );
    }

    const customerPhone = selectedCustomer?.phone;
    const receiptItems: TransactionItem[] =
      insertedItems.length > 0
        ? insertedItems
        : cart.map((item, idx) => ({
            id: `local-${idx}`,
            transaction_id: tx.id,
            product_id: item.product_id,
            variant_id: item.variant_id,
            product_name: item.product_name,
            sku_variant: item.sku_variant,
            size: item.size,
            color: item.color,
            qty: item.qty,
            unit_price: item.unit_price,
            unit_cost: item.unit_cost,
            discount_type: item.discount_type,
            discount_value: item.discount_value,
            discount_amount: calcCartItemDiscount(item),
            subtotal: calcCartItemSubtotal(item),
            notes: item.notes,
            returned_qty: 0,
          }));

    // Reset cart & refresh catalog stock
    setPaymentModalOpen(false);
    setCart([]);
    setSelectedCustomer(null);
    setAppliedPromo('');
    setPromoCodeInput('');
    setManualTxDiscount(0);
    setReceiptData({
      transaction: tx,
      items: receiptItems,
      customerPhone,
    });
    await fetchCatalogAndCustomers();
    showToast(`Transaksi ${invoiceNo} berhasil diselesaikan.`, 'success');
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-4rem)] overflow-hidden">
      {/* LEFT: Product Catalog */}
      <section className="flex-1 flex flex-col min-w-0 bg-slate-50 overflow-hidden">
        {/* Search & Category Bar */}
        <div className="p-4 bg-white border-b border-slate-200 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Cari nama baju, SKU, atau scan barcode (F1)..."
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <Barcode className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>

            <div className="hidden xl:flex items-center gap-3 text-xs text-slate-500">
              <span>F1 Cari</span>
              <span aria-hidden="true">·</span>
              <span>F2 Bayar</span>
              <span aria-hidden="true">·</span>
              <span>F4 Parkir</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['Semua', ...POS_FILTER_CATEGORIES] as const).map((cat) => {
              const count = categoryCounts[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    activeCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  <span>{cat === 'Semua' ? 'Semua' : CATEGORY_LABELS[cat]}</span>
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      activeCategory === cat ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {loadingCatalog ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-slate-200" />
                  <div className="p-3.5 space-y-2">
                    <div className="h-3 w-1/2 bg-slate-200 rounded" />
                    <div className="h-4 w-3/4 bg-slate-200 rounded" />
                    <div className="h-4 w-1/3 bg-slate-200 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <div className="w-12 h-12 rounded-2xl bg-slate-200/70 text-slate-500 flex items-center justify-center mb-3">
                <Shirt className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">Produk tidak ditemukan</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Ubah kata kunci pencarian, kategori, atau tambahkan produk baju baru di menu Inventori.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredProducts.map((product) => {
                const pVariants = variantsByProduct.get(product.id) || [];
                const totalStock = pVariants.reduce((sum, v) => sum + v.stock, 0);

                return (
                  <div
                    key={product.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setVariantModalProduct(product)}
                      className="text-left group focus:outline-none"
                    >
                      <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-gradient-to-br from-slate-100 to-slate-200">
                            <Shirt className="w-8 h-8 mb-1" />
                            <span className="text-[11px] font-medium">{product.category}</span>
                          </div>
                        )}
                      </div>

                      <div className="p-3.5 pb-2 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">{CATEGORY_LABELS[product.category] || product.category} · {product.brand}</span>
                          <span
                            className={`font-mono tabular-nums shrink-0 ${
                              totalStock === 0
                                ? 'text-rose-600 font-medium'
                                : totalStock <= 5
                                ? 'text-amber-600 font-medium'
                                : 'text-slate-500'
                            }`}
                          >
                            {totalStock} pcs
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 line-clamp-1">
                          {product.name}
                        </h3>
                        <p className="text-sm font-semibold font-mono tabular-nums text-emerald-700">
                          {formatIDR(product.sell_price)}
                        </p>
                      </div>
                    </button>

                    {/* Quick Variant Size Buttons */}
                    <div className="px-3.5 pb-3.5 pt-1 mt-auto flex flex-wrap gap-1">
                      {pVariants.slice(0, 5).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          disabled={v.stock <= 0}
                          onClick={() => addVariantToCart(product, v)}
                          title={`${v.size} / ${v.color} (Stok: ${v.stock})`}
                          className={`px-2 py-1 text-[11px] font-mono rounded-md border transition-colors ${
                            v.stock > 0
                              ? 'border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-700'
                              : 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed line-through'
                          }`}
                        >
                          {v.size}
                        </button>
                      ))}
                      {pVariants.length > 5 && (
                        <button
                          type="button"
                          onClick={() => setVariantModalProduct(product)}
                          className="px-2 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50 rounded-md font-medium"
                        >
                          +{pVariants.length - 5}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* RIGHT: Smart Cart */}
      <aside className="w-full lg:w-[390px] xl:w-[420px] bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col shrink-0 max-h-[52vh] lg:max-h-none">
        {/* Customer & Held Cart Bar */}
        <div className="p-4 border-b border-slate-200 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCustomerModalOpen(true)}
            className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors min-w-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {selectedCustomer ? selectedCustomer.name : 'Pelanggan Umum'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedCustomer ? `${selectedCustomer.points} Poin Member` : 'Pilih / Tambah Member'}
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setHeldModalOpen(true)}
            className="relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl whitespace-nowrap shrink-0"
            title="Lihat transaksi yang diparkir"
          >
            <Clock className="w-4 h-4" />
            <span>Parkir</span>
            {heldCarts.length > 0 && (
              <span className="font-mono tabular-nums text-indigo-700 font-semibold">
                ({heldCarts.length})
              </span>
            )}
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4">
          {cart.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center py-8">
              <ShoppingBag className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-semibold text-slate-700">Keranjang Belanja Kosong</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Klik ukuran baju pada kartu produk atau scan barcode untuk menambahkan item.
              </p>
            </div>
          ) : (
            cart.map((item, idx) => {
              const lineDiscount = calcCartItemDiscount(item);
              const lineSub = calcCartItemSubtotal(item);
              return (
                <div key={item.variant_id} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.product_name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: item.color_hex }}
                        />
                        <span>{item.size}</span>
                        <span>·</span>
                        <span>{item.color}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{formatIDR(item.unit_price)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => prev.filter((c) => c.variant_id !== item.variant_id))
                      }
                      className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                      aria-label="Hapus item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((c) =>
                                c.variant_id === item.variant_id ? { ...c, qty: c.qty - 1 } : c
                              )
                              .filter((c) => c.qty > 0)
                          )
                        }
                        className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs font-mono font-semibold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.qty >= item.max_stock) {
                            showToast(`Stok maksimum hanya ${item.max_stock} pcs.`, 'info');
                            return;
                          }
                          setCart((prev) =>
                            prev.map((c) =>
                              c.variant_id === item.variant_id ? { ...c, qty: c.qty + 1 } : c
                            )
                          );
                        }}
                        className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingCartIdx(idx)}
                        className="ml-1.5 px-2 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 rounded-md"
                      >
                        {lineDiscount > 0 || item.notes ? 'Edit Diskon/Catatan' : '+ Diskon'}
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-semibold font-mono tabular-nums text-slate-900">
                        {formatIDR(lineSub)}
                      </p>
                      {lineDiscount > 0 && (
                        <p className="text-[10px] font-mono tabular-nums text-emerald-700">
                          Hemat {formatIDR(lineDiscount)}
                        </p>
                      )}
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-[11px] text-slate-500 italic">Catatan: {item.notes}</p>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Cart Summary & Checkout Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/80 space-y-3 shrink-0">
          {/* Promo Code */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder="Kode promo (EVELYN10 / VIP15)"
                className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={applyPromoCode}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap"
            >
              Pakai
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal ({cart.reduce((s, i) => s + i.qty, 0)} item)</span>
              <span className="font-mono tabular-nums">{formatIDR(subtotalAfterItemDiscounts)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Diskon Tambahan (Rp)</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={manualTxDiscount || ''}
                onChange={(e) => setManualTxDiscount(Math.max(0, Number(e.target.value || 0)))}
                placeholder="0"
                className="w-28 text-right px-2 py-0.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>
            {promoDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Promo {appliedPromo}</span>
                <span className="font-mono tabular-nums">-{formatIDR(promoDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
              <span className="text-sm font-semibold text-slate-900">Total Bayar</span>
              <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatIDR(grandTotal)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleHoldCart}
              className="col-span-1 flex items-center justify-center gap-1.5 py-3 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <PauseCircle className="w-4 h-4" />
              <span>Parkir</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleOpenPayment}
              className="col-span-2 flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4" />
              <span>Bayar (F2)</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Variant Picker Modal */}
      {variantModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{variantModalProduct.name}</h3>
                <p className="text-xs text-slate-500">
                  {variantModalProduct.sku} · {formatIDR(variantModalProduct.sell_price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProduct(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Tutup pilihan varian"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              <p className="text-xs font-medium text-slate-700">
                Pilih Ukuran &amp; Warna ({activeBranch?.name})
              </p>
              <div className="grid grid-cols-1 gap-2">
                {(variantsByProduct.get(variantModalProduct.id) || []).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={v.stock <= 0}
                    onClick={() => {
                      addVariantToCart(variantModalProduct, v);
                      setVariantModalProduct(null);
                    }}
                    className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 disabled:opacity-45 disabled:cursor-not-allowed text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-4 h-4 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: v.color_hex }}
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Ukuran {v.size} · {v.color}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">{v.sku_variant}</p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono tabular-nums font-medium ${
                        v.stock <= 0
                          ? 'text-rose-600'
                          : v.stock <= v.min_stock
                          ? 'text-amber-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {v.stock > 0 ? `Stok ${v.stock}` : 'Habis'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Discount & Notes Modal */}
      {editingCartIdx !== null && cart[editingCartIdx] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Percent className="w-4 h-4 text-indigo-600" />
                <span>Diskon &amp; Catatan Item</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingCartIdx(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {cart[editingCartIdx].product_name} ({cart[editingCartIdx].size} / {cart[editingCartIdx].color})
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setCart((prev) =>
                    prev.map((c, i) =>
                      i === editingCartIdx ? { ...c, discount_type: 'nominal', discount_value: 0 } : c
                    )
                  )
                }
                className={`py-2 text-xs font-medium rounded-lg border ${
                  cart[editingCartIdx].discount_type === 'nominal'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Potongan (Rp)
              </button>
              <button
                type="button"
                onClick={() =>
                  setCart((prev) =>
                    prev.map((c, i) =>
                      i === editingCartIdx ? { ...c, discount_type: 'percent', discount_value: 0 } : c
                    )
                  )
                }
                className={`py-2 text-xs font-medium rounded-lg border ${
                  cart[editingCartIdx].discount_type === 'percent'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Persentase (%)
              </button>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Nilai Diskon ({cart[editingCartIdx].discount_type === 'percent' ? '%' : 'Rp'})
              </label>
              <input
                type="number"
                min={0}
                max={cart[editingCartIdx].discount_type === 'percent' ? 100 : undefined}
                value={cart[editingCartIdx].discount_value || ''}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value || 0));
                  setCart((prev) =>
                    prev.map((c, i) => (i === editingCartIdx ? { ...c, discount_value: val } : c))
                  );
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Catatan Item</label>
              <input
                type="text"
                value={cart[editingCartIdx].notes}
                onChange={(e) => {
                  const notes = e.target.value;
                  setCart((prev) => prev.map((c, i) => (i === editingCartIdx ? { ...c, notes } : c)));
                }}
                placeholder="Misal: Potong panjang celana 3cm"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={() => setEditingCartIdx(null)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
            >
              Simpan Perubahan
            </button>
          </div>
        </div>
      )}

      {/* Held Carts Drawer/Modal */}
      {heldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Transaksi Diparkir</h3>
                <p className="text-xs text-slate-500">Panggil kembali keranjang pelanggan yang tertunda</p>
              </div>
              <button
                type="button"
                onClick={() => setHeldModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 max-h-[60vh] overflow-y-auto">
              {heldCarts.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-6">
                  Belum ada keranjang yang diparkir pada cabang ini.
                </p>
              ) : (
                heldCarts.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{h.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(h.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestoreHeldCart(h)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                      >
                        Panggil
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHeldCart(h.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        aria-label="Hapus parkir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <CustomerModal
        open={customerModalOpen}
        customers={customers}
        selectedCustomerId={selectedCustomer?.id || null}
        onSelect={setSelectedCustomer}
        onCustomerCreated={(c) => setCustomers((prev) => [...prev, c])}
        onClose={() => setCustomerModalOpen(false)}
      />

      <PaymentModal
        open={paymentModalOpen}
        totalAmount={grandTotal}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={handleConfirmPayment}
      />

      <ReceiptModal
        open={Boolean(receiptData)}
        transaction={receiptData?.transaction || null}
        items={receiptData?.items || []}
        branch={activeBranch}
        customerPhone={receiptData?.customerPhone}
        onClose={() => setReceiptData(null)}
      />
    </div>
  );
}
