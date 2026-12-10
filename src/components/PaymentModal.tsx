import React, { useEffect, useState } from 'react';
import { Banknote, CreditCard, QrCode, Split, Landmark, X } from 'lucide-react';
import type { PaymentMethod, PaymentSplitEntry } from '../types/pos';
import { formatIDR } from '../utils/format';

interface PaymentModalProps {
  open: boolean;
  totalAmount: number;
  onClose: () => void;
  onConfirm: (payload: {
    paymentMethod: PaymentMethod;
    paymentDetails: PaymentSplitEntry[];
    amountPaid: number;
    changeAmount: number;
    notes: string;
  }) => Promise<void>;
}

const SINGLE_METHODS: {
  id: Exclude<PaymentMethod, 'Split Payment'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'Tunai', label: 'Tunai', icon: Banknote },
  { id: 'QRIS', label: 'QRIS', icon: QrCode },
  { id: 'Transfer Bank', label: 'Transfer Bank', icon: Landmark },
  { id: 'Debit/Kredit', label: 'Debit / Kredit', icon: CreditCard },
];

export function PaymentModal({ open, totalAmount, onClose, onConfirm }: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('Tunai');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  // Split payment state
  const [splitMethod1, setSplitMethod1] = useState<Exclude<PaymentMethod, 'Split Payment'>>('Tunai');
  const [splitAmount1, setSplitAmount1] = useState<string>('');
  const [splitMethod2, setSplitMethod2] = useState<Exclude<PaymentMethod, 'Split Payment'>>('QRIS');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMethod('Tunai');
      setCashReceived(String(totalAmount));
      setReference('');
      setNotes('');
      setSplitAmount1(String(Math.floor(totalAmount / 2)));
    }
  }, [open, totalAmount]);

  if (!open) return null;

  const cashNumeric = Number(cashReceived || 0);
  const changeAmount = method === 'Tunai' ? Math.max(0, cashNumeric - totalAmount) : 0;

  const splitNum1 = Math.min(totalAmount, Math.max(0, Number(splitAmount1 || 0)));
  const splitNum2 = Math.max(0, totalAmount - splitNum1);

  const canConfirm =
    method === 'Tunai'
      ? cashNumeric >= totalAmount
      : method === 'Split Payment'
      ? splitNum1 > 0 && splitNum2 > 0 && splitMethod1 !== splitMethod2
      : true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm || submitting) return;

    setSubmitting(true);
    try {
      if (method === 'Split Payment') {
        await onConfirm({
          paymentMethod: 'Split Payment',
          paymentDetails: [
            { method: splitMethod1, amount: splitNum1 },
            { method: splitMethod2, amount: splitNum2, reference: reference.trim() || undefined },
          ],
          amountPaid: totalAmount,
          changeAmount: 0,
          notes: notes.trim(),
        });
      } else {
        const paid = method === 'Tunai' ? cashNumeric : totalAmount;
        await onConfirm({
          paymentMethod: method,
          paymentDetails: [
            { method, amount: totalAmount, reference: reference.trim() || undefined },
          ],
          amountPaid: paid,
          changeAmount,
          notes: notes.trim(),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const quickCashOptions = Array.from(
    new Set([
      totalAmount,
      Math.ceil(totalAmount / 50000) * 50000,
      Math.ceil(totalAmount / 100000) * 100000,
      totalAmount + 50000,
    ])
  ).slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Proses Pembayaran</h2>
            <p className="text-xs text-slate-500">Pilih metode pembayaran dan selesaikan transaksi</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Tutup modal pembayaran"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Total Tagihan */}
          <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
            <span className="text-xs text-slate-300">Total Tagihan</span>
            <span className="text-2xl font-semibold font-mono tabular-nums">
              {formatIDR(totalAmount)}
            </span>
          </div>

          {/* Metode Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">Metode Pembayaran</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SINGLE_METHODS.map((m) => {
                const Icon = m.icon;
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMethod('Split Payment')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors col-span-2 sm:col-span-2 ${
                  method === 'Split Payment'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Split className="w-4 h-4 shrink-0" />
                <span>Split Payment (Kombinasi 2 Metode)</span>
              </button>
            </div>
          </div>

          {/* Tunai Details */}
          {method === 'Tunai' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Uang Diterima (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  autoFocus
                  required
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {quickCashOptions.map((val, idx) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setCashReceived(String(val))}
                    className="px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors"
                  >
                    {idx === 0 ? 'Uang Pas' : formatIDR(val)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-medium text-slate-600">Kembalian</span>
                <span
                  className={`text-base font-semibold font-mono tabular-nums ${
                    cashNumeric < totalAmount ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {cashNumeric < totalAmount
                    ? `Kurang ${formatIDR(totalAmount - cashNumeric)}`
                    : formatIDR(changeAmount)}
                </span>
              </div>
            </div>
          )}

          {/* Non-Cash Reference */}
          {(method === 'QRIS' || method === 'Transfer Bank' || method === 'Debit/Kredit') && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                No. Referensi / Approval Code (Opsional)
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Misal: QRIS-8821 atau 6 digit approval EDC"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          )}

          {/* Split Payment */}
          {method === 'Split Payment' && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Metode 1</label>
                  <select
                    value={splitMethod1}
                    onChange={(e) =>
                      setSplitMethod1(e.target.value as Exclude<PaymentMethod, 'Split Payment'>)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {SINGLE_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Nominal 1 (Rp)</label>
                  <input
                    type="number"
                    min={1000}
                    max={totalAmount - 1000}
                    value={splitAmount1}
                    onChange={(e) => setSplitAmount1(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Metode 2</label>
                  <select
                    value={splitMethod2}
                    onChange={(e) =>
                      setSplitMethod2(e.target.value as Exclude<PaymentMethod, 'Split Payment'>)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {SINGLE_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Sisa Tagihan (Otomatis)</label>
                  <div className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-100 border border-slate-200 rounded-lg text-slate-800">
                    {formatIDR(splitNum2)}
                  </div>
                </div>
              </div>

              {splitMethod1 === splitMethod2 && (
                <p className="text-xs text-rose-600">
                  Pilih dua metode pembayaran yang berbeda untuk Split Payment.
                </p>
              )}
            </div>
          )}

          {/* Optional Transaction Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">Catatan Struk (Opsional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Bungkus kado / permak gratis"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canConfirm || submitting}
              className="px-6 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors"
            >
              {submitting ? 'Menyimpan Transaksi...' : 'Selesaikan & Cetak Struk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
