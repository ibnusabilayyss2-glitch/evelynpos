import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  buildStockFields,
  displayActorLabel,
  mutateWithSchemaFallback,
  normalizeReturnRow,
  normalizeTransactionItemRow,
  normalizeTransactionRow,
  normalizeVariantRow,
  requireSupabase,
} from '../lib/supabase';
import type {
  ProductVariant,
  ReturnItemPayload,
  ReturnRecord,
  Transaction,
  TransactionItem,
} from '../types/pos';
import { formatDateTime, formatIDR, generateCode } from '../utils/format';

export function ReturnsPage() {
  const { activeBranchId, profile } = useAuth();
  const { showToast } = useToast();

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txItems, setTxItems] = useState<TransactionItem[]>([]);
  const [branchVariants, setBranchVariants] = useState<ProductVariant[]>([]);
  const [returnsHistory, setReturnsHistory] = useState<ReturnRecord[]>([]);

  const [returnType, setReturnType] = useState<'Retur' | 'Tukar'>('Tukar');
  const [reason, setReason] = useState('Salah Ukuran');
  const [itemSelections, setItemSelections] = useState<
    Record<
      string,
      {
        qty: number;
        condition: 'Layak Jual' | 'Cacat/Rusak';
        exchangeVariantId: string;
      }
    >
  >({});
  const [processing, setProcessing] = useState(false);

  const loadBaseData = useCallback(async () => {
    if (!activeBranchId) return;
    const client = requireSupabase();
    const [txRes, varRes, retRes] = await Promise.all([
      client
        .from('transactions')
        .select('*')
        .eq('branch_id', activeBranchId)
        .order('created_at', { ascending: false })
        .limit(15),
      client.from('product_variants').select('*').eq('branch_id', activeBranchId),
      client
        .from('returns')
        .select('*')
        .eq('branch_id', activeBranchId)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const err = txRes.error || varRes.error || retRes.error;
    if (err) {
      showToast(`Gagal memuat data retur: ${err.message}`, 'error');
    }

    if (!txRes.error && txRes.data) {
      setRecentTransactions(
        (txRes.data as Record<string, unknown>[]).map((r) => normalizeTransactionRow(r) as unknown as Transaction)
      );
    }
    if (!varRes.error && varRes.data) {
      setBranchVariants(
        (varRes.data as Record<string, unknown>[]).map((r) => normalizeVariantRow(r) as unknown as ProductVariant)
      );
    }
    if (!retRes.error && retRes.data) {
      setReturnsHistory(
        (retRes.data as Record<string, unknown>[]).map((r) => normalizeReturnRow(r) as unknown as ReturnRecord)
      );
    }
  }, [activeBranchId, showToast]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  const selectTransaction = async (tx: Transaction) => {
    setSelectedTx(tx);
    const client = requireSupabase();
    const { data } = await client
      .from('transaction_items')
      .select('*')
      .eq('transaction_id', tx.id);

    const loaded = ((data as Record<string, unknown>[]) || []).map(
      (r) => normalizeTransactionItemRow(r) as unknown as TransactionItem
    );
    setTxItems(loaded);
    const initial: typeof itemSelections = {};
    for (const it of loaded) {
      initial[it.id] = { qty: 0, condition: 'Layak Jual', exchangeVariantId: '' };
    }
    setItemSelections(initial);
  };

  const handleSearchInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = invoiceSearch.trim();
    if (!q) return;
    const client = requireSupabase();
    let res = await client
      .from('transactions')
      .select('*')
      .ilike('invoice_no', `%${q}%`)
      .limit(1)
      .maybeSingle();

    if (res.error && res.error.message.toLowerCase().includes('invoice_no')) {
      res = await client
        .from('transactions')
        .select('*')
        .ilike('invoice_number', `%${q}%`)
        .limit(1)
        .maybeSingle();
    }

    if (res.error || !res.data) {
      showToast(`Invoice "${q}" tidak ditemukan.`, 'error');
      return;
    }
    await selectTransaction(normalizeTransactionRow(res.data as Record<string, unknown>) as unknown as Transaction);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;

    const chosenItems: ReturnItemPayload[] = [];
    let refundTotal = 0;

    for (const it of txItems) {
      const sel = itemSelections[it.id];
      if (!sel || sel.qty <= 0) continue;

      const remaining = it.qty - it.returned_qty;
      if (sel.qty > remaining) {
        showToast(`Jumlah retur untuk ${it.product_name} melebihi sisa item (${remaining}).`, 'error');
        return;
      }

      const exVar = sel.exchangeVariantId
        ? branchVariants.find((v) => v.id === sel.exchangeVariantId)
        : undefined;

      if (returnType === 'Tukar' && !exVar) {
        showToast(`Pilih varian pengganti untuk ${it.product_name}.`, 'error');
        return;
      }

      const unitNet = it.subtotal / Math.max(1, it.qty);
      refundTotal += Math.round(unitNet * sel.qty);

      chosenItems.push({
        transaction_item_id: it.id,
        product_id: it.product_id,
        variant_id: it.variant_id,
        product_name: it.product_name,
        sku_variant: it.sku_variant,
        size: String(it.size),
        color: it.color,
        qty: sel.qty,
        unit_price: unitNet,
        condition: sel.condition,
        exchange_variant_id: exVar?.id || null,
        exchange_label: exVar ? `${exVar.size} / ${exVar.color}` : undefined,
      });
    }

    if (chosenItems.length === 0) {
      showToast('Pilih minimal 1 item untuk diproses.', 'info');
      return;
    }

    setProcessing(true);
    try {
      const client = requireSupabase();
      const returnNo = generateCode('RTR');

      for (const ci of chosenItems) {
        // Restore stock if sellable
        if (ci.condition === 'Layak Jual' && ci.variant_id) {
          const origVar = branchVariants.find((v) => v.id === ci.variant_id);
          if (origVar) {
            const nextStock = origVar.stock + ci.qty;
            await mutateWithSchemaFallback(
              { ...buildStockFields(nextStock), updated_at: new Date().toISOString() },
              async (cleanPayload) => {
                const res = await client
                  .from('product_variants')
                  .update(cleanPayload)
                  .eq('id', origVar.id);
                return { data: res.data, error: res.error };
              }
            );

            await mutateWithSchemaFallback(
              {
                branch_id: activeBranchId,
                variant_id: origVar.id,
                product_name: ci.product_name,
                variant_label: `${ci.size} / ${ci.color}`,
                type: 'return',
                qty_change: ci.qty,
                previous_stock: origVar.stock,
                new_stock: nextStock,
                reason: `${returnType} ${selectedTx.invoice_no} (${reason})`,
                reference_id: returnNo,
                user_id: profile?.id || null,
                user_name: profile?.full_name || 'Staf',
              },
              async (cleanPayload) => {
                const res = await client.from('stock_movements').insert(cleanPayload);
                return { data: res.data, error: res.error };
              }
            );
          }
        }

        // Deduct exchange variant stock
        if (returnType === 'Tukar' && ci.exchange_variant_id) {
          const exVar = branchVariants.find((v) => v.id === ci.exchange_variant_id);
          if (exVar) {
            const nextExStock = Math.max(0, exVar.stock - ci.qty);
            await mutateWithSchemaFallback(
              { ...buildStockFields(nextExStock), updated_at: new Date().toISOString() },
              async (cleanPayload) => {
                const res = await client
                  .from('product_variants')
                  .update(cleanPayload)
                  .eq('id', exVar.id);
                return { data: res.data, error: res.error };
              }
            );

            await mutateWithSchemaFallback(
              {
                branch_id: activeBranchId,
                variant_id: exVar.id,
                product_name: ci.product_name,
                variant_label: `${exVar.size} / ${exVar.color}`,
                type: 'sale',
                qty_change: -ci.qty,
                previous_stock: exVar.stock,
                new_stock: nextExStock,
                reason: `Tukar ukuran/warna dari ${selectedTx.invoice_no}`,
                reference_id: returnNo,
                user_id: profile?.id || null,
                user_name: profile?.full_name || 'Staf',
              },
              async (cleanPayload) => {
                const res = await client.from('stock_movements').insert(cleanPayload);
                return { data: res.data, error: res.error };
              },
              { uuidFallback: profile?.id || null }
            );
          }
        }

        // Increment returned_qty on transaction_item
        const origItem = txItems.find((t) => t.id === ci.transaction_item_id);
        if (origItem) {
          await mutateWithSchemaFallback(
            { returned_qty: origItem.returned_qty + ci.qty },
            async (cleanPayload) => {
              const res = await client
                .from('transaction_items')
                .update(cleanPayload)
                .eq('id', origItem.id);
              return { data: res.data, error: res.error };
            }
          );
        }
      }

      const finalRefund = returnType === 'Retur' ? refundTotal : 0;

      const { error: retErr } = await mutateWithSchemaFallback(
        {
          return_no: returnNo,
          return_number: returnNo,
          transaction_id: selectedTx.id,
          invoice_no: selectedTx.invoice_no,
          invoice_number: selectedTx.invoice_no,
          branch_id: activeBranchId,
          type: returnType,
          reason,
          refund_amount: finalRefund,
          total_refund: finalRefund,
          exchange_diff: 0,
          items: chosenItems,
          processed_by: profile?.full_name || 'Staf',
        },
        async (cleanPayload) => {
          const res = await client.from('returns').insert(cleanPayload);
          return { data: res.data, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );
      if (retErr) throw new Error(retErr.message);

      const allReturned = txItems.every((it) => {
        const added = chosenItems.find((c) => c.transaction_item_id === it.id)?.qty || 0;
        return it.returned_qty + added >= it.qty;
      });

      await mutateWithSchemaFallback(
        { status: allReturned ? 'returned' : 'partial_return' },
        async (cleanPayload) => {
          const res = await client
            .from('transactions')
            .update(cleanPayload)
            .eq('id', selectedTx.id);
          return { data: res.data, error: res.error };
        }
      );

      showToast(`${returnType} ${returnNo} berhasil diproses dan stok diperbarui.`, 'success');
      setSelectedTx(null);
      setTxItems([]);
      await loadBaseData();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Invoice Search & Recent */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleSearchInvoice} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-900">Cari Nomor Invoice</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Contoh: INV-261210-..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
              >
                Cari
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900">Transaksi Terbaru Cabang Ini</h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {recentTransactions.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => selectTransaction(tx)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-50 ${
                    selectedTx?.id === tx.id ? 'bg-emerald-50/60' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-mono font-semibold text-slate-900">{tx.invoice_no}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {tx.customer_name} · {formatDateTime(tx.created_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                      {formatIDR(tx.total_amount)}
                    </p>
                    <p className="text-[11px] capitalize text-slate-500">{tx.status.replace('_', ' ')}</p>
                  </div>
                </button>
              ))}
              {recentTransactions.length === 0 && (
                <p className="p-6 text-center text-xs text-slate-500">Belum ada transaksi tercatat.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Process Return / Exchange */}
        <div className="lg:col-span-7 space-y-6">
          {selectedTx ? (
            <form onSubmit={handleSubmitReturn} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Proses Retur / Tukar — {selectedTx.invoice_no}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedTx.customer_name} · {formatDateTime(selectedTx.created_at)}
                  </p>
                </div>
                <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setReturnType('Tukar')}
                    className={`px-3 py-1.5 rounded-md font-medium ${
                      returnType === 'Tukar' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Tukar Ukuran/Warna
                  </button>
                  <button
                    type="button"
                    onClick={() => setReturnType('Retur')}
                    className={`px-3 py-1.5 rounded-md font-medium ${
                      returnType === 'Retur' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Retur (Refund)
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {txItems.map((it) => {
                  const remaining = Math.max(0, it.qty - it.returned_qty);
                  const sel = itemSelections[it.id] || {
                    qty: 0,
                    condition: 'Layak Jual' as const,
                    exchangeVariantId: '',
                  };
                  const candidateVars = branchVariants.filter(
                    (v) => v.product_id === it.product_id && v.stock > 0
                  );

                  return (
                    <div key={it.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{it.product_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {it.size} / {it.color} · Sisa dapat diretur: {remaining} dari {it.qty}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] text-slate-600">Qty:</label>
                          <input
                            type="number"
                            min={0}
                            max={remaining}
                            value={sel.qty}
                            onChange={(e) =>
                              setItemSelections((prev) => ({
                                ...prev,
                                [it.id]: {
                                  ...sel,
                                  qty: Math.min(remaining, Math.max(0, Number(e.target.value || 0))),
                                },
                              }))
                            }
                            className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-right"
                          />
                        </div>
                      </div>

                      {sel.qty > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <select
                            value={sel.condition}
                            onChange={(e) =>
                              setItemSelections((prev) => ({
                                ...prev,
                                [it.id]: {
                                  ...sel,
                                  condition: e.target.value as 'Layak Jual' | 'Cacat/Rusak',
                                },
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="Layak Jual">Layak Jual (Kembalikan ke Stok)</option>
                            <option value="Cacat/Rusak">Cacat / Rusak (Jangan Masuk Stok)</option>
                          </select>

                          {returnType === 'Tukar' && (
                            <select
                              value={sel.exchangeVariantId}
                              onChange={(e) =>
                                setItemSelections((prev) => ({
                                  ...prev,
                                  [it.id]: { ...sel, exchangeVariantId: e.target.value },
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                              required
                            >
                              <option value="">Pilih varian pengganti...</option>
                              {candidateVars.map((cv) => (
                                <option key={cv.id} value={cv.id}>
                                  {cv.size} / {cv.color} (Stok: {cv.stock})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Alasan Retur / Penukaran</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                >
                  <option value="Salah Ukuran">Salah Ukuran</option>
                  <option value="Ganti Warna">Ganti Warna / Model</option>
                  <option value="Cacat Produksi">Cacat Produksi / Jahitan</option>
                  <option value="Hadiah Tidak Cocok">Hadiah Tidak Cocok</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
                >
                  {returnType === 'Tukar' ? <RefreshCw className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  <span>{processing ? 'Memproses...' : `Konfirmasi ${returnType}`}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <RotateCcw className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">Pilih Invoice untuk Memproses Retur</p>
              <p className="text-xs text-slate-500 mt-1">
                Cari nomor invoice di kolom kiri atau klik salah satu transaksi terbaru.
              </p>
            </div>
          )}

          {/* Returns History */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900">Riwayat Retur &amp; Penukaran</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {returnsHistory.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">Belum ada catatan retur.</p>
              ) : (
                returnsHistory.map((r) => (
                  <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono">{r.return_no}</span> · {r.type} ({r.invoice_no})
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Alasan: {r.reason} · Oleh {displayActorLabel(r.processed_by, profile)} · {formatDateTime(r.created_at)}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      {r.refund_amount > 0 ? (
                        <span className="text-rose-600 font-semibold">Refund {formatIDR(r.refund_amount)}</span>
                      ) : (
                        <span className="text-indigo-700 font-medium">Tukar Barang</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
