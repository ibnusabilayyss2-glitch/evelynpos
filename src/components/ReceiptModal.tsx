import { useEffect, useState } from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import type { Branch, Transaction, TransactionItem } from '../types/pos';
import { buildWhatsAppReceiptUrl, formatDateTime, formatIDR } from '../utils/format';

interface ReceiptModalProps {
  open: boolean;
  transaction: Transaction | null;
  items: TransactionItem[];
  branch: Branch | null;
  customerPhone?: string;
  onClose: () => void;
}

export function ReceiptModal({
  open,
  transaction,
  items,
  branch,
  customerPhone,
  onClose,
}: ReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');
  const [waPhoneInput, setWaPhoneInput] = useState(customerPhone || '');

  useEffect(() => {
    if (open) {
      setWaPhoneInput(customerPhone || '');
    }
  }, [open, customerPhone]);

  if (!open || !transaction) return null;

  const storeName = branch?.name || 'evelynPOS Boutique';
  const waUrl = buildWhatsAppReceiptUrl({
    phone: waPhoneInput || customerPhone,
    storeName,
    invoiceNo: transaction.invoice_no,
    dateStr: formatDateTime(transaction.created_at),
    items: items.map((i) => ({
      name: i.product_name,
      variant: `${i.size} / ${i.color}`,
      qty: i.qty,
      subtotal: i.subtotal,
    })),
    discount: transaction.discount_amount,
    total: transaction.total_amount,
    paymentMethod: transaction.payment_method,
    pointsEarned: transaction.points_earned,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Struk Digital &amp; Cetak Thermal</h2>
            <p className="text-xs text-slate-500 font-mono">{transaction.invoice_no}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-2 py-1 rounded-md font-mono ${
                  paperWidth === '58mm' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-1 rounded-md font-mono ${
                  paperWidth === '80mm' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                80mm
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              aria-label="Tutup struk"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thermal Receipt Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-5 flex justify-center">
          <div
            id="thermal-receipt-print"
            className={`bg-white text-slate-900 font-mono text-xs p-5 shadow-sm border border-slate-200 ${
              paperWidth === '58mm' ? 'receipt-58mm w-[240px]' : 'receipt-80mm w-[320px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3 space-y-1">
              <p className="text-sm font-bold tracking-tight">evelynPOS</p>
              <p className="font-semibold text-[11px]">{storeName}</p>
              {branch?.address && <p className="text-[10px] text-slate-600">{branch.address}</p>}
              {branch?.phone && <p className="text-[10px] text-slate-600">Telp: {branch.phone}</p>}
            </div>

            <div className="space-y-0.5 text-[11px] border-b border-dashed border-slate-300 pb-2.5 mb-2.5">
              <div className="flex justify-between">
                <span>No:</span>
                <span>{transaction.invoice_no}</span>
              </div>
              <div className="flex justify-between">
                <span>Tgl:</span>
                <span>{formatDateTime(transaction.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kasir:</span>
                <span>{transaction.cashier_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Pelanggan:</span>
                <span>{transaction.customer_name}</span>
              </div>
            </div>

            <div className="space-y-2 border-b border-dashed border-slate-300 pb-3 mb-3">
              {items.map((item) => (
                <div key={item.id} className="space-y-0.5">
                  <p className="font-medium leading-tight">{item.product_name}</p>
                  <p className="text-[10px] text-slate-500">
                    {item.size} / {item.color} · {item.sku_variant}
                  </p>
                  <div className="flex justify-between tabular-nums">
                    <span>
                      {item.qty} x {formatIDR(item.unit_price)}
                    </span>
                    <span className="font-semibold">{formatIDR(item.subtotal)}</span>
                  </div>
                  {item.discount_amount > 0 && (
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Diskon item</span>
                      <span>-{formatIDR(item.discount_amount)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px] tabular-nums border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatIDR(transaction.subtotal)}</span>
              </div>
              {transaction.discount_amount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon {transaction.promo_code ? `(${transaction.promo_code})` : ''}</span>
                  <span>-{formatIDR(transaction.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold pt-1">
                <span>TOTAL</span>
                <span>{formatIDR(transaction.total_amount)}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span>Bayar ({transaction.payment_method})</span>
                <span>{formatIDR(transaction.amount_paid)}</span>
              </div>
              {transaction.payment_details && transaction.payment_details.length > 1 && (
                <div className="pl-2 text-[10px] text-slate-600 space-y-0.5">
                  {transaction.payment_details.map((p, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>- {p.method}</span>
                      <span>{formatIDR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
              {transaction.change_amount > 0 && (
                <div className="flex justify-between">
                  <span>Kembali</span>
                  <span>{formatIDR(transaction.change_amount)}</span>
                </div>
              )}
            </div>

            {transaction.points_earned > 0 && (
              <div className="text-center text-[11px] pb-2 mb-2 border-b border-dashed border-slate-300">
                Selamat! Anda mendapat +{transaction.points_earned} Poin Loyalitas
              </div>
            )}

            <div className="text-center text-[10px] text-slate-600 space-y-1">
              <p>Terima kasih telah berbelanja di {storeName}.</p>
              <p>Penukaran ukuran maksimal 7 hari dengan struk asli &amp; hangtag utuh.</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 border-t border-slate-200 bg-white space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={waPhoneInput}
              onChange={(e) => setWaPhoneInput(e.target.value)}
              placeholder="No. WhatsApp pelanggan (opsional, misal 0812...)"
              className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
            />
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Kirim WA</span>
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Struk ({paperWidth})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Transaksi Baru
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
