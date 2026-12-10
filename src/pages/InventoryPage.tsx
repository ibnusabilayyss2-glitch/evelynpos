import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Edit3,
  FolderOpen,
  PackagePlus,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  buildStockFields,
  mutateWithSchemaFallback,
  normalizeProductRow,
  normalizeVariantRow,
  requireSupabase,
} from '../lib/supabase';
import type {
  ClothingCategory,
  ClothingSize,
  Product,
  ProductVariant,
  StockMovement,
} from '../types/pos';
import {
  CATEGORY_LABELS,
  CLOTHING_CATEGORIES,
  CLOTHING_SIZES,
  PRESET_FASHION_IMAGES,
  STARTER_FASHION_CATALOG,
  formatDateTime,
  formatIDR,
  generateCode,
} from '../utils/format';
import { sanitizeImageUrl, uploadProductImageToSupabase } from '../utils/imageUpload';
import { FolderSyncModal } from '../components/FolderSyncModal';

type InventoryTab = 'catalog' | 'low_stock' | 'movements';

interface VariantDraft {
  id?: string;
  size: ClothingSize;
  color: string;
  color_hex: string;
  stock: number;
  min_stock: number;
}

const DEFAULT_VARIANTS_DRAFT: VariantDraft[] = [
  { size: 'S', color: 'Hitam', color_hex: '#18181B', stock: 10, min_stock: 4 },
  { size: 'M', color: 'Hitam', color_hex: '#18181B', stock: 15, min_stock: 5 },
  { size: 'L', color: 'Hitam', color_hex: '#18181B', stock: 12, min_stock: 5 },
];

export function InventoryPage() {
  const { activeBranchId, activeBranch, profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<InventoryTab>('catalog');
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | ClothingCategory>('Semua');

  // Product CRUD Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodSku, setProdSku] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ClothingCategory>('Kaos');
  const [prodBrand, setProdBrand] = useState('Evelyn Atelier');
  const [prodCost, setProdCost] = useState('');
  const [prodSell, setProdSell] = useState('');
  const [prodImage, setProdImage] = useState(PRESET_FASHION_IMAGES[0].url);
  const [prodDesc, setProdDesc] = useState('');
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>(DEFAULT_VARIANTS_DRAFT);
  const [removedVariantIds, setRemovedVariantIds] = useState<string[]>([]);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [seedingCatalog, setSeedingCatalog] = useState(false);
  const [uploadingSinglePhoto, setUploadingSinglePhoto] = useState(false);
  const [folderSyncOpen, setFolderSyncOpen] = useState(false);

  // Restock / Opname Modal
  const [adjustModalVariant, setAdjustModalVariant] = useState<{
    variant: ProductVariant;
    productName: string;
  } | null>(null);
  const [adjustMode, setAdjustMode] = useState<'restock' | 'opname'>('restock');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeBranchId) return;
    setLoading(true);
    try {
      const client = requireSupabase();
      const [prodRes, varRes, movRes] = await Promise.all([
        client.from('products').select('*').order('created_at', { ascending: false }),
        client.from('product_variants').select('*').eq('branch_id', activeBranchId).order('size'),
        client
          .from('stock_movements')
          .select('*')
          .eq('branch_id', activeBranchId)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (prodRes.error) {
        showToast(`Gagal memuat produk: ${prodRes.error.message}`, 'error');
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
      if (!movRes.error && movRes.data) setMovements(movRes.data as StockMovement[]);
    } catch (err) {
      showToast(`Gagal memuat inventori: ${(err as Error).message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, ProductVariant[]>();
    for (const v of variants) {
      const list = map.get(v.product_id) || [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [variants]);

  const lowStockVariants = useMemo(() => {
    return variants
      .filter((v) => v.stock <= v.min_stock)
      .map((v) => ({
        variant: v,
        product: products.find((p) => p.id === v.product_id),
      }))
      .filter((x) => Boolean(x.product));
  }, [variants, products]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: products.length };
    for (const p of products) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'Semua' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, search]);

  const openCreateProduct = () => {
    const initialCat: ClothingCategory = categoryFilter === 'Semua' ? 'Kaos' : categoryFilter;
    const matchedPreset =
      PRESET_FASHION_IMAGES.find((img) => img.category === initialCat) || PRESET_FASHION_IMAGES[0];
    setEditingProduct(null);
    setProdSku(generateCode('EVL'));
    setProdBarcode(`899${Math.floor(100000000 + Math.random() * 900000000)}`);
    setProdName('');
    setProdCategory(initialCat);
    setProdBrand('Evelyn Culture');
    setProdCost('');
    setProdSell('');
    setProdImage(matchedPreset.url);
    setProdDesc('');
    setVariantDrafts([...DEFAULT_VARIANTS_DRAFT]);
    setRemovedVariantIds([]);
    setProductModalOpen(true);
  };

  const handleSeedCatalog = async () => {
    if (!activeBranchId) {
      showToast('Pilih cabang aktif terlebih dahulu.', 'error');
      return;
    }
    setSeedingCatalog(true);
    try {
      const client = requireSupabase();
      let createdProducts = 0;
      let createdVariants = 0;

      for (const item of STARTER_FASHION_CATALOG) {
        const existingProd = products.find(
          (p) =>
            (p.sku || '').toUpperCase() === item.sku.toUpperCase() ||
            (p.name || '').trim().toLowerCase() === item.name.trim().toLowerCase()
        );

        let productId = existingProd?.id;
        if (existingProd) {
          const needsKnitRefresh =
            !existingProd.image_url ||
            existingProd.image_url.includes('fashion_silk_dress');
          if (needsKnitRefresh) {
            await mutateWithSchemaFallback(
              {
                name: item.name,
                image_url: item.image_url,
                description: item.description,
                is_active: true,
              },
              async (cleanPayload) => {
                const res = await client
                  .from('products')
                  .update(cleanPayload)
                  .eq('id', existingProd.id);
                return { data: res.data, error: res.error };
              }
            );
          }
        } else {
          const { data: prodData, error: prodErr } = await mutateWithSchemaFallback<Product>(
            {
              sku: item.sku,
              barcode: item.barcode,
              name: item.name,
              category: item.category,
              brand: item.brand,
              cost_price: item.cost_price,
              sell_price: item.sell_price,
              selling_price: item.sell_price,
              image_url: item.image_url,
              description: item.description,
              is_active: true,
            },
            async (cleanPayload) => {
              const res = await client
                .from('products')
                .insert(cleanPayload)
                .select('*')
                .single();
              return { data: res.data as Product | null, error: res.error };
            }
          );
          if (prodErr || !prodData) {
            // If SKU already exists (e.g. previously archived), reactivate and update it
            if (prodErr?.message?.toLowerCase().includes('duplicate')) {
              const { data: existingBySku } = await client
                .from('products')
                .select('*')
                .eq('sku', item.sku)
                .maybeSingle();
              if (existingBySku) {
                productId = (existingBySku as Product).id;
                await mutateWithSchemaFallback(
                  {
                    name: item.name,
                    category: item.category,
                    image_url: item.image_url,
                    description: item.description,
                    is_active: true,
                  },
                  async (cleanPayload) => {
                    const res = await client
                      .from('products')
                      .update(cleanPayload)
                      .eq('id', productId!);
                    return { data: res.data, error: res.error };
                  }
                );
                createdProducts += 1;
              } else {
                throw new Error(prodErr.message);
              }
            } else {
              throw new Error(prodErr?.message || `Gagal menambah ${item.name}`);
            }
          } else {
            productId = prodData.id;
            createdProducts += 1;
          }
        }

        if (!productId) continue;
        const existingBranchVars = variantsByProduct.get(productId) || [];
        for (const vd of item.variants) {
          const alreadyHasVariant = existingBranchVars.some(
            (v) => v.size === vd.size && v.color.toLowerCase() === vd.color.toLowerCase()
          );
          if (alreadyHasVariant) continue;

          const colorCode = vd.color.replace(/\s+/g, '').slice(0, 3).toUpperCase() || 'CLR';
          const skuVar = `${item.sku}-${vd.size.replace(/\s+/g, '')}-${colorCode}`;
          const { error: varErr } = await mutateWithSchemaFallback<Record<string, unknown>[]>(
            {
              product_id: productId,
              branch_id: activeBranchId,
              sku_variant: skuVar,
              sku: skuVar,
              barcode: `${item.barcode}${vd.size}`,
              size: vd.size,
              color: vd.color,
              color_hex: vd.color_hex,
              ...buildStockFields(vd.stock),
              min_stock: 4,
              low_stock_threshold: 4,
            },
            async (cleanPayload) => {
              const res = await client
                .from('product_variants')
                .upsert(cleanPayload, { onConflict: 'product_id,branch_id,size,color' })
                .select('*');
              if (res.error?.message?.toLowerCase().includes('no unique or exclusion constraint')) {
                const ins = await client.from('product_variants').insert(cleanPayload).select('*');
                return { data: ins.data as Record<string, unknown>[] | null, error: ins.error };
              }
              return { data: res.data as Record<string, unknown>[] | null, error: res.error };
            }
          );
          if (varErr) throw new Error(varErr.message);
          createdVariants += 1;
        }
      }

      await loadData();
      if (createdProducts === 0 && createdVariants === 0) {
        showToast('Semua produk koleksi contoh sudah tersedia di cabang ini.', 'info');
      } else {
        showToast(
          `Berhasil menambahkan ${createdProducts} produk koleksi & ${createdVariants} varian stok.`,
          'success'
        );
      }
    } catch (err) {
      showToast(`Gagal mengisi katalog: ${(err as Error).message}`, 'error');
    } finally {
      setSeedingCatalog(false);
    }
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProdSku(product.sku || '');
    setProdBarcode(product.barcode || '');
    setProdName(product.name || '');
    setProdCategory(product.category);
    setProdBrand(product.brand || 'Evelyn Culture');
    setProdCost(String(product.cost_price ?? 0));
    setProdSell(String(product.sell_price ?? 0));
    setProdImage(product.image_url || PRESET_FASHION_IMAGES[0].url);
    setProdDesc(product.description || '');
    setRemovedVariantIds([]);
    const existingVars = variantsByProduct.get(product.id) || [];
    setVariantDrafts(
      existingVars.length > 0
        ? existingVars.map((v) => ({
            id: v.id,
            size: v.size,
            color: v.color,
            color_hex: v.color_hex || '#18181B',
            stock: v.stock,
            min_stock: v.min_stock ?? 4,
          }))
        : [...DEFAULT_VARIANTS_DRAFT]
    );
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodSku.trim() || variantDrafts.length === 0) {
      showToast('Lengkapi nama baju, SKU, dan minimal 1 varian ukuran/warna.', 'error');
      return;
    }

    setSavingProduct(true);
    try {
      const client = requireSupabase();
      const costVal = Number(prodCost || 0);
      const sellVal = Number(prodSell || 0);
      const payload = {
        sku: prodSku.trim().toUpperCase(),
        barcode: prodBarcode.trim(),
        name: prodName.trim(),
        category: prodCategory,
        brand: prodBrand.trim() || 'Evelyn Culture',
        cost_price: costVal,
        sell_price: sellVal,
        selling_price: sellVal,
        image_url: sanitizeImageUrl(prodImage) || PRESET_FASHION_IMAGES[0].url,
        description: prodDesc.trim(),
        is_active: true,
      };

      let productId = editingProduct?.id;
      if (editingProduct) {
        const { error } = await mutateWithSchemaFallback(payload, async (cleanPayload) => {
          const res = await client
            .from('products')
            .update(cleanPayload)
            .eq('id', editingProduct.id)
            .select('*')
            .single();
          return { data: res.data, error: res.error };
        });
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await mutateWithSchemaFallback<Product>(payload, async (cleanPayload) => {
          const res = await client
            .from('products')
            .insert(cleanPayload)
            .select('*')
            .single();
          return { data: res.data as Product | null, error: res.error };
        });
        if (error || !data) throw new Error(error?.message || 'Gagal membuat produk');
        productId = data.id;
      }

      // Upsert variants for activeBranchId
      for (const vd of variantDrafts) {
        const colorCode = vd.color.replace(/\s+/g, '').slice(0, 3).toUpperCase() || 'CLR';
        const skuVar = `${payload.sku}-${vd.size.replace(/\s+/g, '')}-${colorCode}`;
        if (vd.id) {
          const safeStock = Math.max(0, Number(vd.stock));
          const safeMin = Math.max(0, Number(vd.min_stock));
          const { data: updatedRows, error: varErr } = await mutateWithSchemaFallback<Record<string, unknown>[]>(
            {
              size: vd.size,
              color: vd.color.trim() || 'Signature',
              color_hex: vd.color_hex,
              ...buildStockFields(safeStock),
              min_stock: safeMin,
              low_stock_threshold: safeMin,
              sku_variant: skuVar,
              sku: skuVar,
              updated_at: new Date().toISOString(),
            },
            async (cleanPayload) => {
              const res = await client
                .from('product_variants')
                .update(cleanPayload)
                .eq('id', vd.id!)
                .select('*');
              return { data: res.data as Record<string, unknown>[] | null, error: res.error };
            }
          );
          if (varErr) throw new Error(varErr.message);
          if (!updatedRows || updatedRows.length === 0) {
            throw new Error(
              `Gagal mengubah stok varian ${vd.size}/${vd.color} (izin UPDATE di tabel product_variants ditolak atau baris tidak ditemukan).`
            );
          }
          const savedStock = normalizeVariantRow(updatedRows[0]).stock;
          if (safeStock > 0 && savedStock === 0) {
            throw new Error(
              `Kolom stok di tabel product_variants tidak ditemukan atau tidak tersimpan (masih 0). Jalankan SQL sinkronisasi skema di Supabase.`
            );
          }
        } else {
          const safeStock = Math.max(0, Number(vd.stock));
          const safeMin = Math.max(0, Number(vd.min_stock));
          const { data: createdRows, error: varErr } = await mutateWithSchemaFallback<Record<string, unknown>[]>(
            {
              product_id: productId,
              branch_id: activeBranchId,
              sku_variant: skuVar,
              sku: skuVar,
              barcode: `${payload.barcode || payload.sku}${vd.size}`,
              size: vd.size,
              color: vd.color.trim() || 'Signature',
              color_hex: vd.color_hex,
              ...buildStockFields(safeStock),
              min_stock: safeMin,
              low_stock_threshold: safeMin,
            },
            async (cleanPayload) => {
              const res = await client
                .from('product_variants')
                .upsert(cleanPayload, { onConflict: 'product_id,branch_id,size,color' })
                .select('*');
              if (res.error?.message?.toLowerCase().includes('no unique or exclusion constraint')) {
                const ins = await client.from('product_variants').insert(cleanPayload).select('*');
                return { data: ins.data as Record<string, unknown>[] | null, error: ins.error };
              }
              return { data: res.data as Record<string, unknown>[] | null, error: res.error };
            }
          );
          if (varErr) throw new Error(varErr.message);
          if (createdRows && createdRows.length > 0) {
            const savedStock = normalizeVariantRow(createdRows[0]).stock;
            if (safeStock > 0 && savedStock === 0) {
              throw new Error(
                `Varian dibuat namun kolom stok di product_variants tidak terisi (masih 0). Jalankan SQL sinkronisasi skema di Supabase.`
              );
            }
          }
        }
      }

      // Remove deleted variants if user clicked trash inside Edit modal
      if (editingProduct && removedVariantIds.length > 0) {
        for (const rmId of removedVariantIds) {
          const { error: rmErr } = await client
            .from('product_variants')
            .delete()
            .eq('id', rmId);
          if (rmErr) {
            // If variant already used in transactions/movements, zero its stock instead
            await mutateWithSchemaFallback(
              { ...buildStockFields(0), updated_at: new Date().toISOString() },
              async (cleanPayload) => {
                const res = await client
                  .from('product_variants')
                  .update(cleanPayload)
                  .eq('id', rmId);
                return { data: res.data, error: res.error };
              }
            );
          }
        }
      }

      showToast(
        editingProduct
          ? `Produk "${payload.name}" diperbarui.`
          : `Produk baru "${payload.name}" ditambahkan ke katalog.`,
        'success'
      );
      setProductModalOpen(false);
      setRemovedVariantIds([]);
      await loadData();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setDeletingProductId(product.id);
    try {
      const client = requireSupabase();

      // 1. Hapus varian cabang/produk yang tidak terikat riwayat transaksi terlebih dahulu
      await client.from('product_variants').delete().eq('product_id', product.id);

      // 2. Coba hapus produk langsung & verifikasi baris benar-benar terhapus
      const { data: deletedRows, error: delErr } = await client
        .from('products')
        .delete()
        .eq('id', product.id)
        .select('*');

      if (!delErr && deletedRows && deletedRows.length > 0) {
        showToast(`Produk "${product.name}" berhasil dihapus.`, 'info');
        await loadData();
        return;
      }

      // 3. Jika terhalang relasi transaksi/transfer atau policy DELETE, arsipkan agar hilang dari kasir & stok aktif
      const { data: archivedRows, error: archErr } = await client
        .from('products')
        .update({ is_active: false })
        .eq('id', product.id)
        .select('*');

      if (!archErr && archivedRows && archivedRows.length > 0) {
        showToast(
          `Produk "${product.name}" memiliki riwayat transaksi/mutasi, sehingga diarsipkan dari daftar aktif.`,
          'info'
        );
        await loadData();
        return;
      }

      const reason = delErr?.message || archErr?.message || 'Izin hapus (RLS) di Supabase belum aktif.';
      showToast(`Gagal menghapus produk: ${reason}`, 'error');
    } catch (err) {
      showToast(`Gagal menghapus produk: ${(err as Error).message}`, 'error');
    } finally {
      setDeletingProductId(null);
    }
  };

  const openAdjustModal = (variant: ProductVariant, productName: string, mode: 'restock' | 'opname') => {
    setAdjustModalVariant({ variant, productName });
    setAdjustMode(mode);
    setAdjustQty(mode === 'opname' ? String(variant.stock) : '10');
    setAdjustReason(mode === 'restock' ? 'Restock dari supplier' : 'Stock opname berkala');
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModalVariant) return;

    const num = Math.max(0, Number(adjustQty || 0));
    const prevStock = adjustModalVariant.variant.stock;
    const newStock = adjustMode === 'restock' ? prevStock + num : num;
    const qtyChange = newStock - prevStock;

    if (qtyChange === 0) {
      showToast('Tidak ada perubahan jumlah stok.', 'info');
      return;
    }

    setSavingAdjust(true);
    try {
      const client = requireSupabase();
      const { data: updatedRows, error } = await mutateWithSchemaFallback<Record<string, unknown>[]>(
        { ...buildStockFields(newStock), updated_at: new Date().toISOString() },
        async (cleanPayload) => {
          const res = await client
            .from('product_variants')
            .update(cleanPayload)
            .eq('id', adjustModalVariant.variant.id)
            .select('*');
          return { data: res.data as Record<string, unknown>[] | null, error: res.error };
        }
      );

      if (error) throw new Error(error.message);
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Gagal memperbarui stok di database (cek policy RLS UPDATE pada tabel product_variants).');
      }

      await mutateWithSchemaFallback(
        {
          branch_id: activeBranchId,
          variant_id: adjustModalVariant.variant.id,
          product_name: adjustModalVariant.productName,
          variant_label: `${adjustModalVariant.variant.size} / ${adjustModalVariant.variant.color}`,
          type: adjustMode,
          qty_change: qtyChange,
          previous_stock: prevStock,
          new_stock: newStock,
          reason: adjustReason.trim() || (adjustMode === 'restock' ? 'Restock' : 'Stock Opname'),
          reference_id: generateCode(adjustMode === 'restock' ? 'RST' : 'OPN'),
          user_id: profile?.id || null,
          user_name: profile?.full_name || 'Staf',
        },
        async (cleanPayload) => {
          const res = await client.from('stock_movements').insert(cleanPayload);
          return { data: res.data, error: res.error };
        }
      );

      showToast(
        `Stok ${adjustModalVariant.productName} (${adjustModalVariant.variant.size}) diperbarui menjadi ${newStock} pcs.`,
        'success'
      );
      setAdjustModalVariant(null);
      await loadData();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingAdjust(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'catalog' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Katalog &amp; Varian ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('low_stock')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'low_stock' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Stok Menipis</span>
            {lowStockVariants.length > 0 && (
              <span className="font-mono tabular-nums text-amber-700 font-semibold">
                ({lowStockVariants.length})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'movements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Mutasi
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSeedCatalog}
            disabled={seedingCatalog}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>{seedingCatalog ? 'Menambahkan...' : 'Isi Katalog Koleksi'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFolderSyncOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4 text-indigo-600" />
            <span>Sinkron Folder Laptop</span>
          </button>

          <button
            type="button"
            onClick={openCreateProduct}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      {/* TAB 1: CATALOG & VARIANT MATRIX */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama produk, SKU, atau brand..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'Semua' | ClothingCategory)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl"
            >
              <option value="Semua">Semua Kategori ({categoryCounts.Semua || 0})</option>
              {CLOTHING_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]} ({categoryCounts[c] || 0})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['Semua', ...CLOTHING_CATEGORIES] as const).map((cat) => {
              const count = categoryCounts[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{cat === 'Semua' ? 'Semua' : CATEGORY_LABELS[cat]}</span>
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      categoryFilter === cat ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-3 px-4">Produk</th>
                    <th className="py-3 px-4">Kategori / Brand</th>
                    <th className="py-3 px-4 text-right">HPP</th>
                    <th className="py-3 px-4 text-right">Harga Jual</th>
                    <th className="py-3 px-4">Varian ({activeBranch?.code || 'Cabang'})</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        Memuat katalog produk...
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        Belum ada produk di kategori ini.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const pVars = variantsByProduct.get(p.id) || [];
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                                {p.image_url ? (
                                  <img
                                    src={p.image_url}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                                    <Shirt className="w-4 h-4" />
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900">{p.name}</p>
                                <p className="text-[11px] font-mono text-slate-500">{p.sku}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <p className="font-medium text-slate-800">{CATEGORY_LABELS[p.category] || p.category}</p>
                            <p className="text-[11px] text-slate-500">{p.brand}</p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                            {formatIDR(p.cost_price)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatIDR(p.sell_price)}
                          </td>
                          <td className="py-3.5 px-4">
                            {pVars.length === 0 ? (
                              <span className="text-slate-400 italic">Belum ada varian di cabang ini</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5 max-w-md">
                                {pVars.map((v) => (
                                  <div
                                    key={v.id}
                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px]"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full border border-slate-300"
                                      style={{ backgroundColor: v.color_hex }}
                                    />
                                    <span className="font-medium text-slate-800">
                                      {v.size}/{v.color}
                                    </span>
                                    <span
                                      className={`font-mono tabular-nums font-semibold ${
                                        v.stock <= 0
                                          ? 'text-rose-600'
                                          : v.stock <= v.min_stock
                                          ? 'text-amber-600'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      {v.stock}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => openAdjustModal(v, p.name, 'restock')}
                                      className="text-indigo-600 hover:underline ml-0.5"
                                      title="Restock / Opname"
                                    >
                                      ±
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingProductId === p.id}
                              onClick={() => handleDeleteProduct(p)}
                              className="inline-flex items-center p-1.5 text-slate-400 hover:text-rose-600 rounded-lg ml-1 disabled:opacity-40"
                              aria-label="Hapus produk"
                              title="Hapus produk"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOW STOCK ALERTS */}
      {tab === 'low_stock' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Peringatan Stok Minimum ({activeBranch?.name})
              </h2>
            </div>
            <span className="text-xs text-slate-500">{lowStockVariants.length} varian perlu restock</span>
          </div>
          {lowStockVariants.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Semua varian baju di cabang ini berada di atas batas minimum stok.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockVariants.map(({ variant, product }) => (
                <div
                  key={variant.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {product?.name} · Ukuran {variant.size} ({variant.color})
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {variant.sku_variant} · Batas minimum: {variant.min_stock} pcs
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        variant.stock === 0 ? 'text-rose-600' : 'text-amber-700'
                      }`}
                    >
                      Sisa {variant.stock} pcs
                    </span>
                    <button
                      type="button"
                      onClick={() => openAdjustModal(variant, product?.name || '', 'restock')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>Restock</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOCK MOVEMENTS */}
      {tab === 'movements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Produk &amp; Varian</th>
                  <th className="py-3 px-4">Tipe</th>
                  <th className="py-3 px-4 text-right">Perubahan</th>
                  <th className="py-3 px-4 text-right">Stok Akhir</th>
                  <th className="py-3 px-4">Alasan &amp; Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada riwayat mutasi stok pada cabang ini.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                        {formatDateTime(m.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{m.product_name}</p>
                        <p className="text-[11px] text-slate-500">{m.variant_label}</p>
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-700">{m.type.replace('_', ' ')}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          m.qty_change >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {m.new_stock}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <p>{m.reason}</p>
                        <p className="text-[11px] text-slate-400">Oleh {m.user_name}</p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCT CRUD MODAL */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {editingProduct ? 'Edit Produk & Varian' : 'Tambah Produk Baju Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Nama Baju / Produk</label>
                  <input
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Contoh: Boxy Tee Heavyweight 240gsm Washed Black"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">SKU Induk</label>
                  <input
                    type="text"
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Barcode</label>
                  <input
                    type="text"
                    value={prodBarcode}
                    onChange={(e) => setProdBarcode(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Kategori</label>
                  <select
                    value={prodCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as ClothingCategory;
                      setProdCategory(nextCat);
                      const isUsingPreset = PRESET_FASHION_IMAGES.some((img) => img.url === prodImage);
                      if (!editingProduct && isUsingPreset) {
                        const matched = PRESET_FASHION_IMAGES.find((img) => img.category === nextCat);
                        if (matched) setProdImage(matched.url);
                      }
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    {CLOTHING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Brand / Koleksi</label>
                  <input
                    type="text"
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Harga Modal / HPP (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Harga Jual Retail (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodSell}
                    onChange={(e) => setProdSell(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl"
                    required
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Foto Produk (Upload Laptop, Preset Studio, atau URL)
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingSinglePhoto ? 'Mengunggah...' : 'Pilih Foto dari Laptop'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingSinglePhoto}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingSinglePhoto(true);
                          try {
                            const url = await uploadProductImageToSupabase(file, prodSku);
                            setProdImage(url);
                            showToast('Foto berhasil diunggah dari laptop.', 'success');
                          } catch (err) {
                            showToast((err as Error).message, 'error');
                          } finally {
                            setUploadingSinglePhoto(false);
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_FASHION_IMAGES.map((img) => (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setProdImage(img.url)}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] rounded-lg border transition-colors ${
                          prodImage === img.url
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-medium'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <img
                          src={img.url}
                          alt={img.label}
                          className="w-5 h-5 rounded object-cover shrink-0 bg-slate-100"
                        />
                        <span>{img.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <div className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0">
                      {prodImage ? (
                        <img
                          src={prodImage}
                          alt="Preview produk"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Shirt className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      value={prodImage}
                      onChange={(e) => setProdImage(e.target.value)}
                      placeholder="URL gambar produk..."
                      className="flex-1 px-3.5 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              {/* Variant Matrix */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Matriks Varian Ukuran &amp; Warna ({activeBranch?.name})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Atur stok awal dan batas peringatan minimum per ukuran &amp; warna
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVariantDrafts((prev) => [
                        ...prev,
                        { size: 'M', color: 'Ivory', color_hex: '#E7E5E4', stock: 10, min_stock: 4 },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Varian</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {variantDrafts.map((vd, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div className="col-span-3">
                        <select
                          value={vd.size}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, size: e.target.value as ClothingSize } : item
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {CLOTHING_SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="text"
                          value={vd.color}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, color: e.target.value } : item))
                            )
                          }
                          placeholder="Warna"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="col-span-1 flex justify-center">
                        <input
                          type="color"
                          value={vd.color_hex}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, color_hex: e.target.value } : item))
                            )
                          }
                          className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                          title="Pilih warna"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          min={0}
                          value={vd.stock}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, stock: Number(e.target.value || 0) } : item
                              )
                            )
                          }
                          placeholder="Stok"
                          title="Stok saat ini"
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          min={0}
                          value={vd.min_stock}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, min_stock: Number(e.target.value || 0) } : item
                              )
                            )
                          }
                          placeholder="Min"
                          title="Batas minimum stok"
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={variantDrafts.length <= 1}
                          onClick={() => {
                            if (vd.id) {
                              setRemovedVariantIds((prev) => [...prev, vd.id!]);
                            }
                            setVariantDrafts((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl"
                >
                  {savingProduct ? 'Menyimpan...' : 'Simpan Produk & Varian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTOCK / OPNAME MODAL */}
      {adjustModalVariant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ArrowDownUp className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Restock &amp; Stock Opname</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalVariant(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmAdjust} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <p className="font-semibold text-slate-900">{adjustModalVariant.productName}</p>
                <p className="text-slate-500 mt-0.5">
                  Varian: {adjustModalVariant.variant.size} / {adjustModalVariant.variant.color} · Stok Sistem:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {adjustModalVariant.variant.stock} pcs
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode('restock');
                    setAdjustQty('10');
                    setAdjustReason('Restock dari supplier');
                  }}
                  className={`py-2 text-xs font-medium rounded-lg border ${
                    adjustMode === 'restock'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Stok Masuk (Restock)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode('opname');
                    setAdjustQty(String(adjustModalVariant.variant.stock));
                    setAdjustReason('Stock opname fisik');
                  }}
                  className={`py-2 text-xs font-medium rounded-lg border ${
                    adjustMode === 'opname'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Stock Opname Fisik
                </button>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  {adjustMode === 'restock'
                    ? 'Jumlah Tambahan Masuk (pcs)'
                    : 'Total Stok Fisik Sebenarnya (pcs)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Alasan Tercatat</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Misal: Pengiriman PO #442 atau selisih hitung rak"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalVariant(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAdjust}
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  {savingAdjust ? 'Menyimpan...' : 'Simpan Penyesuaian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FolderSyncModal
        open={folderSyncOpen}
        products={products}
        onClose={() => setFolderSyncOpen(false)}
        onSynced={loadData}
      />
    </div>
  );
}
