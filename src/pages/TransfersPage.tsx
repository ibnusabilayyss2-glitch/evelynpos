import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Send, Truck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  buildStockFields,
  displayActorLabel,
  mutateWithSchemaFallback,
  normalizeProductRow,
  normalizeVariantRow,
  requireSupabase,
} from '../lib/supabase';
import type {
  ClothingSize,
  Product,
  ProductVariant,
  StockTransfer,
  TransferItemPayload,
} from '../types/pos';
import { formatDateTime, generateCode } from '../utils/format';

export function TransfersPage() {
  const { branches, activeBranchId, profile } = useAuth();
  const { showToast } = useToast();

  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sourceVariants, setSourceVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [fromBranchId, setFromBranchId] = useState('');
  const [toBranchId, setToBranchId] = useState('');
  const [selectedItems, setSelectedItems] = useState<TransferItemPayload[]>([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const normalizeTransferStatus = (rawStatus: unknown): 'Dikirim' | 'Diterima' | 'Dibatalkan' => {
    const s = String(rawStatus ?? '').toLowerCase().trim();
    if (s === 'diterima' || s === 'received' || s === 'completed' || s === 'done') return 'Diterima';
    if (s === 'dibatalkan' || s === 'cancelled' || s === 'canceled') return 'Dibatalkan';
    return 'Dikirim';
  };

  const fetchTransfers = useCallback(async () => {
    setLoading(true);
    try {
      const client = requireSupabase();
      const [trRes, prodRes, allVarRes] = await Promise.all([
        client.from('stock_transfers').select('*').order('created_at', { ascending: false }),
        client.from('products').select('*'),
        client.from('product_variants').select('*'),
      ]);

      let normalizedProducts: Product[] = [];
      if (prodRes.error) {
        showToast(`Gagal memuat produk: ${prodRes.error.message}`, 'error');
      } else if (prodRes.data) {
        normalizedProducts = (prodRes.data as Record<string, unknown>[])
          .map((r) => normalizeProductRow(r) as unknown as Product)
          .filter((p) => p.is_active !== false);
        setProducts(normalizedProducts);
      }

      const variantsMap = new Map<string, ProductVariant>();
      if (!allVarRes.error && allVarRes.data) {
        for (const r of allVarRes.data as Record<string, unknown>[]) {
          const nv = normalizeVariantRow(r) as unknown as ProductVariant;
          variantsMap.set(nv.id, nv);
        }
      }

      if (trRes.error) {
        showToast(`Gagal memuat riwayat transfer: ${trRes.error.message}`, 'error');
      } else if (trRes.data) {
        const normalizedTransfers = (trRes.data as Record<string, unknown>[]).map((raw) => {
          const rawItems = Array.isArray(raw.items) ? (raw.items as TransferItemPayload[]) : [];
          let resolvedItems = rawItems;

          if (resolvedItems.length === 0 && raw.product_id) {
            const pId = String(raw.product_id);
            const vId = String(raw.variant_id ?? raw.source_variant_id ?? '');
            const matchedProd = normalizedProducts.find((p) => p.id === pId);
            const matchedVar = vId ? variantsMap.get(vId) : undefined;
            const qtyVal = Number(
              raw.qty ?? raw.quantity ?? raw.stock ?? raw.stock_qty ?? raw.amount ?? 1
            );
            resolvedItems = [
              {
                product_id: pId,
                product_name: String(raw.product_name ?? matchedProd?.name ?? matchedVar?.sku_variant ?? 'Produk'),
                source_variant_id: vId,
                sku_variant: String(raw.sku_variant ?? matchedVar?.sku_variant ?? ''),
                size: String(raw.size ?? matchedVar?.size ?? 'All Size') as ClothingSize,
                color: String(raw.color ?? matchedVar?.color ?? 'Signature'),
                color_hex: String(raw.color_hex ?? matchedVar?.color_hex ?? '#334155'),
                qty: qtyVal,
              },
            ];
          }

          return {
            ...(raw as unknown as StockTransfer),
            transfer_no: String(
              raw.transfer_no ?? raw.transfer_number ?? raw.code ?? String(raw.id ?? '').slice(0, 8)
            ),
            status: normalizeTransferStatus(raw.status),
            items: resolvedItems,
          } as StockTransfer;
        });
        setTransfers(normalizedTransfers);
      }
    } catch (err) {
      showToast(`Gagal memuat transfer stok: ${(err as Error).message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchTransfers();
  }, [fetchTransfers]);

  useEffect(() => {
    if (!fromBranchId && activeBranchId) {
      setFromBranchId(activeBranchId);
      const other = branches.find((b) => b.id !== activeBranchId);
      if (other) setToBranchId(other.id);
    }
  }, [activeBranchId, branches, fromBranchId]);

  const loadSourceVariants = useCallback(async (branchId: string) => {
    if (!branchId) return;
    const client = requireSupabase();
    const { data, error } = await client
      .from('product_variants')
      .select('*')
      .eq('branch_id', branchId);

    if (error) {
      showToast(`Gagal memuat varian cabang asal: ${error.message}`, 'error');
      return;
    }
    if (data) {
      const normalized = (data as Record<string, unknown>[])
        .map((r) => normalizeVariantRow(r) as unknown as ProductVariant)
        .filter((v) => v.stock > 0)
        .sort((a, b) => (a.sku_variant || '').localeCompare(b.sku_variant || ''));
      setSourceVariants(normalized);
    }
  }, [showToast]);

  useEffect(() => {
    loadSourceVariants(fromBranchId);
  }, [fromBranchId, createOpen, loadSourceVariants]);

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name || 'Cabang';

  const handleAddTransferVariant = (variantId: string) => {
    const v = sourceVariants.find((sv) => sv.id === variantId);
    if (!v) return;
    const prod = products.find((p) => p.id === v.product_id);

    setSelectedItems((prev) => {
      if (prev.some((i) => i.source_variant_id === v.id)) return prev;
      return [
        ...prev,
        {
          product_id: prod?.id || v.product_id,
          product_name: prod?.name || v.sku_variant || 'Produk',
          source_variant_id: v.id,
          sku_variant: v.sku_variant,
          size: v.size,
          color: v.color,
          color_hex: v.color_hex,
          qty: 1,
        },
      ];
    });
  };

  const insertTransferRowWithFallbacks = async (
    basePayload: Record<string, unknown>,
    statusCandidates: string[]
  ): Promise<{ error: { message: string } | null }> => {
    const client = requireSupabase();
    let lastError: { message: string } | null = null;

    for (const statusVal of statusCandidates) {
      const res = await mutateWithSchemaFallback(
        { ...basePayload, status: statusVal },
        async (cleanPayload) => {
          const r = await client.from('stock_transfers').insert(cleanPayload);
          return { data: r.data, error: r.error };
        },
        { uuidFallback: profile?.id || null }
      );
      if (!res.error) return { error: null };
      lastError = res.error;
      const lower = res.error.message.toLowerCase();
      if (lower.includes('check constraint') || lower.includes('invalid input value for enum')) {
        continue;
      }
      return res;
    }

    return { error: lastError };
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      showToast('Pilih cabang asal dan cabang tujuan yang berbeda.', 'error');
      return;
    }
    if (selectedItems.length === 0) {
      showToast('Tambahkan minimal 1 item baju untuk dikirim.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const client = requireSupabase();
      const transferNo = generateCode('TRF');

      // Validate source branch stock before writing transfer
      for (const item of selectedItems) {
        const srcVar = sourceVariants.find((v) => v.id === item.source_variant_id);
        if (!srcVar || item.qty <= 0 || item.qty > srcVar.stock) {
          throw new Error(`Stok ${item.product_name} (${item.size}) tidak mencukupi.`);
        }
      }

      const sendStatusCandidates = ['Dikirim', 'in_transit', 'pending', 'sent'];
      const firstItem = selectedItems[0];

      // Attempt single transfer insert (includes per-item fields when 1 item so either schema succeeds)
      const singlePayload: Record<string, unknown> = {
        transfer_no: transferNo,
        transfer_number: transferNo,
        from_branch_id: fromBranchId,
        to_branch_id: toBranchId,
        items: selectedItems,
        notes: notes.trim(),
        created_by: profile?.full_name || 'Staf',
      };

      if (selectedItems.length === 1) {
        Object.assign(singlePayload, {
          product_id: firstItem.product_id,
          variant_id: firstItem.source_variant_id,
          product_name: firstItem.product_name,
          sku_variant: firstItem.sku_variant,
          size: firstItem.size,
          color: firstItem.color,
          ...buildStockFields(firstItem.qty),
        });
      }

      const firstRes = await insertTransferRowWithFallbacks(singlePayload, sendStatusCandidates);

      if (firstRes.error) {
        const errLower = firstRes.error.message.toLowerCase();
        const requiresPerItemRow =
          selectedItems.length > 1 &&
          (errLower.includes('product_id') || errLower.includes('variant_id')) &&
          errLower.includes('not-null');

        if (!requiresPerItemRow) {
          throw new Error(firstRes.error.message);
        }

        // Legacy per-item stock_transfers table: insert one row per item
        for (let idx = 0; idx < selectedItems.length; idx++) {
          const item = selectedItems[idx];
          const itemCode = idx === 0 ? transferNo : `${transferNo}-${idx + 1}`;
          let rowRes = await insertTransferRowWithFallbacks(
            {
              transfer_no: transferNo,
              transfer_number: transferNo,
              from_branch_id: fromBranchId,
              to_branch_id: toBranchId,
              product_id: item.product_id,
              variant_id: item.source_variant_id,
              product_name: item.product_name,
              sku_variant: item.sku_variant,
              size: item.size,
              color: item.color,
              ...buildStockFields(item.qty),
              notes: notes.trim(),
              created_by: profile?.full_name || 'Staf',
            },
            sendStatusCandidates
          );
          if (rowRes.error && rowRes.error.message.toLowerCase().includes('duplicate key')) {
            rowRes = await insertTransferRowWithFallbacks(
              {
                transfer_no: itemCode,
                transfer_number: itemCode,
                from_branch_id: fromBranchId,
                to_branch_id: toBranchId,
                product_id: item.product_id,
                variant_id: item.source_variant_id,
                product_name: item.product_name,
                sku_variant: item.sku_variant,
                size: item.size,
                color: item.color,
                ...buildStockFields(item.qty),
                notes: notes.trim(),
                created_by: profile?.full_name || 'Staf',
              },
              sendStatusCandidates
            );
          }
          if (rowRes.error) throw new Error(rowRes.error.message);
        }
      }

      // Deduct source branch stock & record stock movements
      for (const item of selectedItems) {
        const srcVar = sourceVariants.find((v) => v.id === item.source_variant_id)!;
        const nextStock = srcVar.stock - item.qty;
        const { error: decErr } = await mutateWithSchemaFallback(
          { ...buildStockFields(nextStock), updated_at: new Date().toISOString() },
          async (cleanPayload) => {
            const res = await client
              .from('product_variants')
              .update(cleanPayload)
              .eq('id', srcVar.id);
            return { data: res.data, error: res.error };
          }
        );
        if (decErr) throw new Error(decErr.message);

        await mutateWithSchemaFallback(
          {
            branch_id: fromBranchId,
            variant_id: srcVar.id,
            product_name: item.product_name,
            variant_label: `${item.size} / ${item.color}`,
            type: 'transfer_out',
            qty_change: -item.qty,
            previous_stock: srcVar.stock,
            new_stock: nextStock,
            reason: `Kirim ke ${branchName(toBranchId)} (${transferNo})`,
            reference_id: transferNo,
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

      showToast(`Surat jalan transfer ${transferNo} berhasil dikirim.`, 'success');
      setCreateOpen(false);
      setSelectedItems([]);
      setNotes('');
      await Promise.all([fetchTransfers(), loadSourceVariants(fromBranchId)]);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiveTransfer = async (tr: StockTransfer) => {
    try {
      const client = requireSupabase();

      for (const rawItem of tr.items) {
        let item = rawItem;
        if ((!item.size || !item.color || item.size === 'All Size') && item.source_variant_id) {
          const { data: srcRow } = await client
            .from('product_variants')
            .select('*')
            .eq('id', item.source_variant_id)
            .maybeSingle();
          if (srcRow) {
            const nv = normalizeVariantRow(srcRow as Record<string, unknown>) as unknown as ProductVariant;
            item = {
              ...item,
              size: nv.size,
              color: nv.color,
              color_hex: nv.color_hex,
              sku_variant: nv.sku_variant,
            };
          }
        }

        // Find or create matching variant in destination branch
        const { data: existingVar } = await client
          .from('product_variants')
          .select('*')
          .eq('product_id', item.product_id)
          .eq('branch_id', tr.to_branch_id)
          .eq('size', item.size)
          .eq('color', item.color)
          .maybeSingle();

        if (existingVar) {
          const v = normalizeVariantRow(existingVar as Record<string, unknown>) as unknown as ProductVariant;
          const nextStock = v.stock + item.qty;
          await mutateWithSchemaFallback(
            { ...buildStockFields(nextStock), updated_at: new Date().toISOString() },
            async (cleanPayload) => {
              const res = await client
                .from('product_variants')
                .update(cleanPayload)
                .eq('id', v.id);
              return { data: res.data, error: res.error };
            }
          );

          await mutateWithSchemaFallback(
            {
              branch_id: tr.to_branch_id,
              variant_id: v.id,
              product_name: item.product_name,
              variant_label: `${item.size} / ${item.color}`,
              type: 'transfer_in',
              qty_change: item.qty,
              previous_stock: v.stock,
              new_stock: nextStock,
              reason: `Terima dari ${branchName(tr.from_branch_id)} (${tr.transfer_no})`,
              reference_id: tr.transfer_no,
              user_id: profile?.id || null,
              user_name: profile?.full_name || 'Staf',
            },
            async (cleanPayload) => {
              const res = await client.from('stock_movements').insert(cleanPayload);
              return { data: res.data, error: res.error };
            },
            { uuidFallback: profile?.id || null }
          );
        } else {
          const { data: createdVar } = await mutateWithSchemaFallback<ProductVariant>(
            {
              product_id: item.product_id,
              branch_id: tr.to_branch_id,
              sku_variant: item.sku_variant,
              sku: item.sku_variant,
              barcode: item.sku_variant,
              size: item.size,
              color: item.color,
              color_hex: item.color_hex || '#334155',
              ...buildStockFields(item.qty),
              min_stock: 4,
              low_stock_threshold: 4,
            },
            async (cleanPayload) => {
              const res = await client
                .from('product_variants')
                .insert(cleanPayload)
                .select('*')
                .single();
              return { data: res.data as ProductVariant | null, error: res.error };
            }
          );

          await mutateWithSchemaFallback(
            {
              branch_id: tr.to_branch_id,
              variant_id: createdVar?.id || null,
              product_name: item.product_name,
              variant_label: `${item.size} / ${item.color}`,
              type: 'transfer_in',
              qty_change: item.qty,
              previous_stock: 0,
              new_stock: item.qty,
              reason: `Terima dari ${branchName(tr.from_branch_id)} (${tr.transfer_no})`,
              reference_id: tr.transfer_no,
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

      const receiveStatusCandidates = ['Diterima', 'received', 'completed'];
      let updErr: { message: string } | null = null;
      for (const statusVal of receiveStatusCandidates) {
        const res = await mutateWithSchemaFallback(
          {
            status: statusVal,
            received_by: profile?.full_name || 'Staf',
            received_at: new Date().toISOString(),
          },
          async (cleanPayload) => {
            const r = await client
              .from('stock_transfers')
              .update(cleanPayload)
              .eq('id', tr.id);
            return { data: r.data, error: r.error };
          },
          { uuidFallback: profile?.id || null }
        );
        if (!res.error) {
          updErr = null;
          break;
        }
        updErr = res.error;
        const lower = res.error.message.toLowerCase();
        if (!(lower.includes('check constraint') || lower.includes('invalid input value for enum'))) {
          break;
        }
      }

      if (updErr) throw new Error(updErr.message);

      showToast(`Transfer ${tr.transfer_no} diterima. Stok cabang tujuan bertambah otomatis.`, 'success');
      await fetchTransfers();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Pengiriman Stok Antar Cabang</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Otomatis mengurangi stok cabang asal saat dikirim dan menambah stok cabang tujuan saat diterima
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Transfer Stok</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4">No. Transfer &amp; Tanggal</th>
                <th className="py-3 px-4">Rute Cabang</th>
                <th className="py-3 px-4">Item Baju</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Memuat data transfer antar cabang...
                  </td>
                </tr>
              ) : transfers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Belum ada riwayat transfer stok antar cabang.
                  </td>
                </tr>
              ) : (
                transfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-4">
                      <p className="font-mono font-semibold text-slate-900">{tr.transfer_no}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(tr.created_at)}</p>
                      <p className="text-[11px] text-slate-400">
                        Oleh {displayActorLabel(tr.created_by, profile)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 text-slate-800 font-medium">
                        <span>{branchName(tr.from_branch_id)}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        <span>{branchName(tr.to_branch_id)}</span>
                      </div>
                      {tr.notes && <p className="text-[11px] text-slate-500 mt-1">{tr.notes}</p>}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        {(tr.items || []).map((it, idx) => (
                          <p key={idx} className="text-slate-700">
                            <span className="font-mono font-semibold">{it.qty}x</span> {it.product_name} ({it.size}/{it.color})
                          </p>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          tr.status === 'Diterima'
                            ? 'text-emerald-700'
                            : tr.status === 'Dikirim'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {tr.status === 'Diterima' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Truck className="w-3.5 h-3.5" />
                        )}
                        <span>{tr.status}</span>
                      </span>
                      {tr.received_at && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Diterima {displayActorLabel(tr.received_by, profile)}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {tr.status === 'Dikirim' && (
                        <button
                          type="button"
                          onClick={() => handleReceiveTransfer(tr)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Konfirmasi Diterima</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Transfer Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Buat Pengiriman Stok Cabang</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTransfer} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Cabang Asal</label>
                  <select
                    value={fromBranchId}
                    onChange={(e) => {
                      setFromBranchId(e.target.value);
                      setSelectedItems([]);
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Cabang Tujuan</label>
                  <select
                    value={toBranchId}
                    onChange={(e) => setToBranchId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Tambah Varian Baju dari Cabang Asal</label>
                <select
                  value=""
                  onChange={(e) => handleAddTransferVariant(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="">+ Pilih produk &amp; ukuran yang akan dikirim...</option>
                  {sourceVariants.map((sv) => {
                    const p = products.find((pr) => pr.id === sv.product_id);
                    return (
                      <option key={sv.id} value={sv.id}>
                        {p?.name || sv.sku_variant} — {sv.size}/{sv.color} (Tersedia: {sv.stock})
                      </option>
                    );
                  })}
                </select>
                {sourceVariants.length === 0 && (
                  <p className="text-[11px] text-amber-700 pt-1">
                    Belum ada varian dengan stok &gt; 0 di {branchName(fromBranchId)}. Pastikan produk &amp; stok sudah tersimpan di menu Inventori pada cabang asal ini.
                  </p>
                )}
              </div>

              {selectedItems.length > 0 && (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {selectedItems.map((it, idx) => {
                    const max = sourceVariants.find((v) => v.id === it.source_variant_id)?.stock || 1;
                    return (
                      <div key={it.source_variant_id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{it.product_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {it.size} / {it.color} · Maks {max} pcs
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={max}
                            value={it.qty}
                            onChange={(e) => {
                              const qty = Math.min(max, Math.max(1, Number(e.target.value || 1)));
                              setSelectedItems((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, qty } : x))
                              );
                            }}
                            className="w-20 px-2.5 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-lg text-right"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Catatan Pengiriman</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: Kurir internal / stok akhir pekan"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Mengirim...' : 'Kirim Surat Jalan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
