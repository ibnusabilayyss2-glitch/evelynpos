import React, { useState } from 'react';
import { Banknote, CheckCircle2, Lock, Unlock, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { formatDateTime, formatIDR } from '../utils/format';

interface ShiftModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShiftModal({ open, onClose }: ShiftModalProps) {
  const { activeShift, activeBranch, profile, openShift, closeShift } = useAuth();
  const { showToast } = useToast();

  const [amountInput, setAmountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const numericAmount = Number(amountInput.replace(/\D/g, '') || 0);
  const expectedCash = activeShift
    ? Number(activeShift.opening_cash) + Number(activeShift.cash_sales_total)
    : 0;
  const variance = numericAmount - expectedCash;

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await openShift(numericAmount, notes);
    setSubmitting(false);
    if (error) {
      showToast(`Gagal membuka shift: ${error}`, 'error');
      return;
    }
    showToast(`Shift kasir dibuka dengan modal awal ${formatIDR(numericAmount)}.`, 'success');
    setAmountInput('');
    setNotes('');
    onClose();
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error, shift } = await closeShift(numericAmount, notes);
    setSubmitting(false);
    if (error) {
      showToast(`Gagal menutup shift: ${error}`, 'error');
      return;
    }
    const diff = shift?.variance ?? 0;
    showToast(
      diff === 0
        ? 'Shift ditutup sempurna tanpa selisih kas.'
        : `Shift ditutup dengan selisih kas ${formatIDR(diff)}.`,
      diff === 0 ? 'success' : 'info'
    );
    setAmountInput('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                activeShift ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {activeShift ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {activeShift ? 'Tutup Shift & Rekonsiliasi Kas' : 'Buka Shift Laci Kasir'}
              </h2>
              <p className="text-xs text-slate-500">
                {activeBranch?.name || 'Cabang Aktif'} · {profile?.full_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Tutup modal shift"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!activeShift ? (
          <form onSubmit={handleOpenShift} className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Modal Awal Laci Kas (Tunai)
              </label>
              <div className="relative">
                <Banknote className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="Contoh: 500000"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {[200000, 300000, 500000, 1000000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className="px-2.5 py-1 text-xs font-mono tabular-nums text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {formatIDR(preset)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Catatan Awal Shift (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Pecahan uang kecil siap"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                {submitting ? 'Memproses...' : 'Buka Shift Sekarang'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCloseShift} className="p-6 space-y-5">
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <p className="text-slate-500">Mulai Shift</p>
                <p className="font-medium text-slate-900 mt-0.5">{formatDateTime(activeShift.opened_at)}</p>
              </div>
              <div>
                <p className="text-slate-500">Modal Awal</p>
                <p className="font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatIDR(activeShift.opening_cash)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Penjualan Tunai</p>
                <p className="font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                  +{formatIDR(activeShift.cash_sales_total)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Penjualan Non-Tunai</p>
                <p className="font-semibold font-mono tabular-nums text-indigo-700 mt-0.5">
                  {formatIDR(activeShift.non_cash_sales_total)}
                </p>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="font-medium text-slate-700">Uang Tunai Seharusnya di Laci</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {formatIDR(expectedCash)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Hitung Uang Fisik Akhir di Laci (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Masukkan jumlah uang fisik hasil hitung"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                required
              />
              {amountInput !== '' && (
                <div
                  className={`mt-2 flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium ${
                    variance === 0
                      ? 'bg-emerald-50 text-emerald-800'
                      : variance > 0
                      ? 'bg-indigo-50 text-indigo-800'
                      : 'bg-rose-50 text-rose-800'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {variance === 0
                      ? 'Kas Sesuai (Seimbang)'
                      : variance > 0
                      ? 'Selisih Lebih'
                      : 'Selisih Kurang'}
                  </span>
                  <span className="font-mono tabular-nums">{formatIDR(variance)}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Catatan Penutupan Shift</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan selisih atau serah terima kasir"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-xl transition-colors"
              >
                {submitting ? 'Menyimpan...' : 'Tutup Shift & Simpan Laporan'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
