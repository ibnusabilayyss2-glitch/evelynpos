import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FolderOpen, RefreshCw, Upload, X } from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';
import type { Product } from '../types/pos';
import {
  isValidImageFile,
  matchFilenameToProduct,
  uploadProductImageToSupabase,
} from '../utils/imageUpload';

interface DirectoryHandleLike {
  name: string;
  values: () => AsyncIterable<{
    kind: 'file' | 'directory';
    name: string;
    getFile?: () => Promise<File>;
  }>;
}

interface ScannedPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
  matchedProductId: string; // '' means unassigned
  status: 'pending' | 'uploading' | 'done' | 'error';
  errorMsg?: string;
}

interface FolderSyncModalProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onSynced: () => Promise<void>;
}

export function FolderSyncModal({ open, products, onClose, onSynced }: FolderSyncModalProps) {
  const { showToast } = useToast();
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [dirHandle, setDirHandle] = useState<DirectoryHandleLike | null>(null);
  const [folderName, setFolderName] = useState<string>('');
  const [items, setItems] = useState<ScannedPhotoItem[]>([]);
  const [uploadingAll, setUploadingAll] = useState(false);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.webkitdirectory = true;
    }
  }, [open]);

  // Clean up object URLs on unmount/close
  useEffect(() => {
    return () => {
      items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    };
  }, [items]);

  if (!open) return null;

  const populateFromFiles = (files: File[], label: string) => {
    const valid = files.filter(isValidImageFile);
    if (valid.length === 0) {
      showToast('Tidak ditemukan file gambar (JPG/PNG/WEBP) di dalam folder tersebut.', 'info');
      return;
    }

    setItems((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return valid.map((file, idx) => {
        const matched = matchFilenameToProduct(file.name, products);
        return {
          id: `${file.name}-${idx}-${Date.now()}`,
          file,
          previewUrl: URL.createObjectURL(file),
          matchedProductId: matched?.id || '',
          status: 'pending',
        };
      });
    });
    setFolderName(label);
  };

  const scanDirectoryHandle = async (handle: DirectoryHandleLike) => {
    const collected: File[] = [];
    for await (const entry of handle.values()) {
      if (entry.kind === 'file' && entry.getFile) {
        const file = await entry.getFile();
        if (isValidImageFile(file)) {
          collected.push(file);
        }
      }
    }
    populateFromFiles(collected, handle.name);
  };

  const handlePickNativeFolder = async () => {
    const picker = (
      window as unknown as { showDirectoryPicker?: () => Promise<DirectoryHandleLike> }
    ).showDirectoryPicker;

    if (typeof picker === 'function') {
      try {
        const handle = await picker();
        setDirHandle(handle);
        await scanDirectoryHandle(handle);
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    // Fallback for browsers without showDirectoryPicker
    folderInputRef.current?.click();
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    const firstPath = (fileList[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const rootName = firstPath.split('/')[0] || 'Folder Laptop';
    setDirHandle(null);
    populateFromFiles(fileList, rootName);
    e.target.value = '';
  };

  const handleUploadAll = async () => {
    const targets = items.filter((it) => it.matchedProductId && it.status !== 'done');
    if (targets.length === 0) {
      showToast('Pilih produk tujuan untuk minimal 1 foto terlebih dahulu.', 'info');
      return;
    }

    setUploadingAll(true);
    let successCount = 0;
    const client = requireSupabase();

    for (const item of targets) {
      setItems((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, status: 'uploading', errorMsg: undefined } : p))
      );

      try {
        const product = products.find((pr) => pr.id === item.matchedProductId);
        const publicUrl = await uploadProductImageToSupabase(item.file, product?.sku);
        const { error } = await client
          .from('products')
          .update({ image_url: publicUrl })
          .eq('id', item.matchedProductId);

        if (error) throw new Error(error.message);

        successCount += 1;
        setItems((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, status: 'done' } : p))
        );
      } catch (err) {
        setItems((prev) =>
          prev.map((p) =>
            p.id === item.id
              ? { ...p, status: 'error', errorMsg: (err as Error).message }
              : p
          )
        );
      }
    }

    setUploadingAll(false);
    if (successCount > 0) {
      showToast(`${successCount} foto produk dari folder laptop berhasil diperbarui.`, 'success');
      await onSynced();
    }
  };

  const matchedCount = items.filter((i) => Boolean(i.matchedProductId)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sinkronisasi Foto dari Folder Laptop
            </h2>
            <p className="text-xs text-slate-500">
              Beri nama file foto sesuai SKU atau nama baju (misal <code className="font-mono">EVL-TEE-001.jpg</code>) untuk pencocokan otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Tutup modal sinkronisasi folder"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <input
            ref={folderInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFolderInputChange}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900">
                {folderName ? `Folder Aktif: ${folderName}` : 'Belum ada folder laptop dipilih'}
              </p>
              <p className="text-[11px] text-slate-500">
                {items.length > 0
                  ? `${items.length} foto ditemukan · ${matchedCount} cocok dengan produk`
                  : 'Pilih folder foto di laptop Anda untuk memindai dan mengunggah ke Supabase Storage.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {dirHandle && (
                <button
                  type="button"
                  onClick={() => scanDirectoryHandle(dirHandle)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Scan Ulang</span>
                </button>
              )}
              <button
                type="button"
                onClick={handlePickNativeFolder}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
              >
                <FolderOpen className="w-4 h-4" />
                <span>{folderName ? 'Ganti Folder' : 'Pilih Folder Laptop'}</span>
              </button>
            </div>
          </div>

          {items.length > 0 && (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-mono font-medium text-slate-900 truncate">{item.file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {(item.file.size / 1024).toFixed(0)} KB
                        {item.status === 'done' && ' · Berhasil diunggah'}
                        {item.status === 'uploading' && ' · Mengunggah...'}
                      </p>
                      {item.errorMsg && (
                        <p className="text-[11px] text-rose-600 mt-0.5">{item.errorMsg}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.matchedProductId}
                      disabled={item.status === 'done' || uploadingAll}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, matchedProductId: val } : p))
                        );
                      }}
                      className="w-56 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">-- Abaikan (Belum Dipilih) --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name}
                        </option>
                      ))}
                    </select>
                    {item.status === 'done' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={uploadingAll || matchedCount === 0}
            onClick={handleUploadAll}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl"
          >
            <Upload className="w-4 h-4" />
            <span>
              {uploadingAll
                ? 'Mengunggah ke Supabase...'
                : `Upload & Pasang ${matchedCount} Foto`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
