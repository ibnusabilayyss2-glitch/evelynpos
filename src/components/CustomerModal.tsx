import React, { useState } from 'react';
import { Phone, Search, UserPlus, X } from 'lucide-react';
import { mutateWithSchemaFallback, normalizeCustomerRow, requireSupabase } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';
import type { Customer } from '../types/pos';
import { formatIDR } from '../utils/format';

interface CustomerModalProps {
  open: boolean;
  customers: Customer[];
  selectedCustomerId: string | null;
  onSelect: (customer: Customer | null) => void;
  onCustomerCreated: (customer: Customer) => void;
  onClose: () => void;
}

export function CustomerModal({
  open,
  customers,
  selectedCustomerId,
  onSelect,
  onCustomerCreated,
  onClose,
}: CustomerModalProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);

  if (!open) return null;

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setCreating(true);
    try {
      const client = requireSupabase();
      const { data, error } = await mutateWithSchemaFallback<Record<string, unknown>>(
        {
          name: name.trim(),
          phone: phone.trim(),
          phone_number: phone.trim(),
          email: email.trim(),
        },
        async (cleanPayload) => {
          const res = await client
            .from('customers')
            .insert(cleanPayload)
            .select('*')
            .single();
          return { data: res.data as Record<string, unknown> | null, error: res.error };
        }
      );

      if (error || !data) {
        showToast(`Gagal menambah pelanggan: ${error?.message || 'Error'}`, 'error');
        return;
      }

      const created = normalizeCustomerRow(data) as unknown as Customer;
      onCustomerCreated(created);
      onSelect(created);
      showToast(`Member baru "${created.name}" berhasil ditambahkan.`, 'success');
      setName('');
      setPhone('');
      setEmail('');
      onClose();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pelanggan &amp; Member Loyalitas</h2>
            <p className="text-xs text-slate-500">Pilih member untuk mengumpulkan poin transaksi</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Tutup modal pelanggan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Quick Add Customer */}
          <form onSubmit={handleCreate} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <UserPlus className="w-4 h-4 text-emerald-600" />
              <span>Tambah Pelanggan Baru</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap pelanggan"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                required
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="No. HP / WhatsApp"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                required
              />
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (opsional)"
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {creating ? 'Menyimpan...' : 'Simpan & Pilih'}
              </button>
            </div>
          </form>

          {/* Search Existing */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau nomor HP pelanggan..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-60 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between text-xs hover:bg-slate-50 ${
                  selectedCustomerId === null ? 'bg-emerald-50/60 font-semibold text-emerald-900' : 'text-slate-700'
                }`}
              >
                <span>Pelanggan Umum (Tanpa Member)</span>
                <span className="text-slate-400">Default</span>
              </button>
              {filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect(c);
                    onClose();
                  }}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-50 ${
                    selectedCustomerId === c.id ? 'bg-emerald-50/70' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3 h-3" />
                      <span className="font-mono">{c.phone}</span>
                      <span>·</span>
                      <span>{c.visits_count} kunjungan</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold font-mono tabular-nums text-emerald-700">
                      {c.points} Poin
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {formatIDR(c.total_spent)}
                    </p>
                  </div>
                </button>
              ))}
              {filtered.length === 0 && (
                <p className="px-4 py-6 text-center text-xs text-slate-500">
                  Tidak ada pelanggan yang cocok dengan pencarian Anda.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
