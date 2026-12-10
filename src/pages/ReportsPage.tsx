import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  displayActorLabel,
  mutateWithSchemaFallback,
  normalizeExpenseRow,
  normalizeReturnRow,
  normalizeTransactionItemRow,
  normalizeTransactionRow,
  requireSupabase,
} from '../lib/supabase';
import type { Expense, ReturnRecord, Shift, Transaction, TransactionItem } from '../types/pos';
import {
  EXPENSE_CATEGORIES,
  exportToCsv,
  formatDateShort,
  formatDateTime,
  formatIDR,
} from '../utils/format';
import { ReceiptModal } from '../components/ReceiptModal';

type ReportTab = 'overview' | 'transactions' | 'expenses' | 'shifts';

export function ReportsPage() {
  const { branches, activeBranchId, profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ReportTab>('overview');
  const [branchScope, setBranchScope] = useState<string>(activeBranchId || 'all');
  const [dateRangeDays, setDateRangeDays] = useState<7 | 30 | 90>(30);
  const [chartGranularity, setChartGranularity] = useState<'daily' | 'monthly'>('daily');

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txItems, setTxItems] = useState<TransactionItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [returnsData, setReturnsData] = useState<ReturnRecord[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters for transaction history
  const [paymentFilter, setPaymentFilter] = useState<string>('Semua');
  const [searchTx, setSearchTx] = useState('');

  // Expense form
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingExp, setSavingExp] = useState(false);

  // Receipt reprint modal
  const [previewReceipt, setPreviewReceipt] = useState<{
    tx: Transaction;
    items: TransactionItem[];
  } | null>(null);

  useEffect(() => {
    if (profile?.role === 'kasir' && activeBranchId) {
      setBranchScope(activeBranchId);
    }
  }, [profile?.role, activeBranchId]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const client = requireSupabase();
      const since = new Date();
      since.setDate(since.getDate() - dateRangeDays);
      const sinceIso = since.toISOString();

      let txQ = client
        .from('transactions')
        .select('*')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false });
      let expQ = client.from('expenses').select('*').order('created_at', { ascending: false });
      let retQ = client.from('returns').select('*').gte('created_at', sinceIso);
      let shiftQ = client
        .from('shifts')
        .select('*')
        .order('opened_at', { ascending: false })
        .limit(40);

      if (branchScope !== 'all' && branchScope) {
        txQ = txQ.eq('branch_id', branchScope);
        expQ = expQ.eq('branch_id', branchScope);
        retQ = retQ.eq('branch_id', branchScope);
        shiftQ = shiftQ.eq('branch_id', branchScope);
      }

      const [txRes, expRes, retRes, shiftRes] = await Promise.all([txQ, expQ, retQ, shiftQ]);

      const queryErr = txRes.error || expRes.error || retRes.error || shiftRes.error;
      if (queryErr) {
        showToast(`Sebagian data laporan gagal dimuat: ${queryErr.message}`, 'error');
      }

      const loadedTx = ((txRes.data as Record<string, unknown>[]) || []).map(
        (r) => normalizeTransactionRow(r) as unknown as Transaction
      );
      const sinceDateStr = sinceIso.slice(0, 10);
      const loadedExp = ((expRes.data as Record<string, unknown>[]) || [])
        .map((r) => normalizeExpenseRow(r) as unknown as Expense)
        .filter((e) => !e.expense_date || e.expense_date >= sinceDateStr);

      setTransactions(loadedTx);
      setExpenses(loadedExp);
      setReturnsData(
        ((retRes.data as Record<string, unknown>[]) || []).map(
          (r) => normalizeReturnRow(r) as unknown as ReturnRecord
        )
      );
      setShifts((shiftRes.data as Shift[]) || []);

      if (loadedTx.length > 0) {
        const txIds = loadedTx.map((t) => t.id);
        const { data: itemsData } = await client
          .from('transaction_items')
          .select('*')
          .in('transaction_id', txIds);
        setTxItems(
          ((itemsData as Record<string, unknown>[]) || []).map(
            (r) => normalizeTransactionItemRow(r) as unknown as TransactionItem
          )
        );
      } else {
        setTxItems([]);
      }
    } catch (err) {
      showToast(`Gagal memuat laporan: ${(err as Error).message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [branchScope, dateRangeDays, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // KPIs
  const kpis = useMemo(() => {
    const totalRefunds = returnsData.reduce((s, r) => s + Number(r.refund_amount || 0), 0);
    const grossRevenue = transactions.reduce((s, t) => s + Number(t.total_amount || 0), 0);
    const omzet = Math.max(0, grossRevenue - totalRefunds);
    const totalCost = transactions.reduce((s, t) => s + Number(t.total_cost || 0), 0);
    const grossProfit = omzet - totalCost;
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = grossProfit - totalExpenses;
    const txCount = transactions.length;
    const aov = txCount > 0 ? Math.round(omzet / txCount) : 0;

    return { omzet, grossProfit, totalExpenses, netProfit, txCount, aov };
  }, [transactions, returnsData, expenses]);

  // Sales Trend Chart Data
  const trendData = useMemo(() => {
    const map = new Map<string, { label: string; omzet: number; laba: number }>();
    for (const tx of [...transactions].reverse()) {
      const date = new Date(tx.created_at);
      const key =
        chartGranularity === 'daily'
          ? date.toISOString().slice(0, 10)
          : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label =
        chartGranularity === 'daily'
          ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(date)
          : new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(date);

      const entry = map.get(key) || { label, omzet: 0, laba: 0 };
      entry.omzet += Number(tx.total_amount || 0);
      entry.laba += Number(tx.total_amount || 0) - Number(tx.total_cost || 0);
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [transactions, chartGranularity]);

  // Branch Performance Data
  const branchChartData = useMemo(() => {
    return branches.map((b) => {
      const branchTx = transactions.filter((t) => t.branch_id === b.id);
      const omzet = branchTx.reduce((s, t) => s + Number(t.total_amount || 0), 0);
      return { name: b.code, fullName: b.name, omzet, transaksi: branchTx.length };
    });
  }, [branches, transactions]);

  // Top 5 Products, Sizes, Colors
  const topAnalytics = useMemo(() => {
    const prodMap = new Map<string, { name: string; qty: number; revenue: number }>();
    const sizeMap = new Map<string, number>();
    const colorMap = new Map<string, number>();

    for (const it of txItems) {
      const netQty = Math.max(0, it.qty - it.returned_qty);
      if (netQty <= 0) continue;

      const p = prodMap.get(it.product_name) || { name: it.product_name, qty: 0, revenue: 0 };
      p.qty += netQty;
      p.revenue += Number(it.subtotal || 0);
      prodMap.set(it.product_name, p);

      sizeMap.set(String(it.size), (sizeMap.get(String(it.size)) || 0) + netQty);
      colorMap.set(it.color, (colorMap.get(it.color) || 0) + netQty);
    }

    return {
      topProducts: Array.from(prodMap.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5),
      topSizes: Array.from(sizeMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
      topColors: Array.from(colorMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
    };
  }, [txItems]);

  const filteredTransactions = useMemo(() => {
    const q = searchTx.trim().toLowerCase();
    return transactions.filter((t) => {
      if (paymentFilter !== 'Semua' && t.payment_method !== paymentFilter) return false;
      if (!q) return true;
      return (
        (t.invoice_no || '').toLowerCase().includes(q) ||
        (t.customer_name || '').toLowerCase().includes(q) ||
        (t.cashier_name || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, paymentFilter, searchTx]);

  const handleExportCsv = () => {
    exportToCsv(
      `evelynpos-laporan-${new Date().toISOString().slice(0, 10)}.csv`,
      ['No Invoice', 'Tanggal', 'Cabang', 'Kasir', 'Pelanggan', 'Metode', 'Subtotal', 'Diskon', 'Total', 'Status'],
      filteredTransactions.map((t) => [
        t.invoice_no,
        formatDateTime(t.created_at),
        branches.find((b) => b.id === t.branch_id)?.name || '-',
        t.cashier_name,
        t.customer_name,
        t.payment_method,
        t.subtotal,
        t.discount_amount,
        t.total_amount,
        t.status,
      ])
    );
    showToast('Laporan transaksi berhasil diekspor ke CSV.', 'success');
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBranch = branchScope === 'all' ? activeBranchId : branchScope;
    if (!targetBranch || !expDesc.trim() || !expAmount) return;

    setSavingExp(true);
    try {
      const client = requireSupabase();
      const { error } = await mutateWithSchemaFallback(
        {
          branch_id: targetBranch,
          category: expCategory,
          description: expDesc.trim(),
          amount: Number(expAmount),
          expense_date: expDate,
          date: expDate,
          recorded_by: profile?.full_name || 'Staf',
        },
        async (cleanPayload) => {
          const res = await client.from('expenses').insert(cleanPayload);
          return { data: res.data, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );
      if (error) throw new Error(error.message);
      showToast('Pengeluaran operasional dicatat.', 'success');
      setExpDesc('');
      setExpAmount('');
      await loadReports();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    const client = requireSupabase();
    await client.from('expenses').delete().eq('id', id);
    await loadReports();
  };

  const canViewAllBranches = profile?.role === 'admin' || profile?.role === 'manager';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Filters & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto w-fit">
          {[
            { id: 'overview', label: 'Ringkasan & Grafik' },
            { id: 'transactions', label: 'Riwayat Transaksi' },
            { id: 'expenses', label: 'Buku Kas & Biaya' },
            { id: 'shifts', label: 'Audit Shift' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as ReportTab)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                tab === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewAllBranches && (
            <select
              value={branchScope}
              onChange={(e) => setBranchScope(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl"
            >
              <option value="all">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={dateRangeDays}
            onChange={(e) => setDateRangeDays(Number(e.target.value) as 7 | 30 | 90)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl"
          >
            <option value={7}>7 Hari Terakhir</option>
            <option value={30}>30 Hari Terakhir</option>
            <option value={90}>90 Hari Terakhir</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Omzet Bersih</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatIDR(kpis.omzet)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Laba Kotor (Omzet − HPP)</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            {formatIDR(kpis.grossProfit)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Pengeluaran Operasional</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-rose-600 mt-1">
            {formatIDR(kpis.totalExpenses)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Laba Bersih</p>
          <p
            className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
              kpis.netProfit >= 0 ? 'text-indigo-700' : 'text-rose-600'
            }`}
          >
            {formatIDR(kpis.netProfit)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Jumlah Transaksi</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.txCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Rata-rata Keranjang (AOV)</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatIDR(kpis.aov)}
          </p>
        </div>
      </div>

      {/* TAB 1: OVERVIEW CHARTS */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sales Trend */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Tren Penjualan &amp; Laba Kotor</h2>
                  <p className="text-xs text-slate-500">Perbandingan omzet dan margin kotor</p>
                </div>
                <div className="flex p-0.5 bg-slate-100 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setChartGranularity('daily')}
                    className={`px-2.5 py-1 rounded-md ${
                      chartGranularity === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartGranularity('monthly')}
                    className={`px-2.5 py-1 rounded-md ${
                      chartGranularity === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Bulanan
                  </button>
                </div>
              </div>

              <div className="h-72 w-full">
                {trendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Belum ada data penjualan pada rentang waktu ini.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="omzetGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`}
                      />
                      <Tooltip
                        formatter={(value) => formatIDR(Number(value ?? 0))}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="omzet"
                        name="Omzet"
                        stroke="#059669"
                        strokeWidth={2}
                        fill="url(#omzetGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="laba"
                        name="Laba Kotor"
                        stroke="#4f46e5"
                        strokeWidth={2}
                        fill="transparent"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Branch Comparison */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Performa per Cabang</h2>
                <p className="text-xs text-slate-500">Total omzet per kode cabang</p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`}
                    />
                    <Tooltip
                      formatter={(value) => formatIDR(Number(value ?? 0))}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="omzet" name="Omzet" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top 5 Products, Sizes, Colors */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Top 5 Baju Terlaris</h3>
              {topAnalytics.topProducts.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data penjualan produk.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {topAnalytics.topProducts.map((p, idx) => (
                    <div key={p.name} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="text-slate-800 truncate">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                        {p.qty} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Top 5 Ukuran Terlaris</h3>
              {topAnalytics.topSizes.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data ukuran.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {topAnalytics.topSizes.map(([size, qty], idx) => (
                    <div key={size} className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-800 font-medium">
                        {idx + 1}. Ukuran {size}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {qty} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Top 5 Warna Terlaris</h3>
              {topAnalytics.topColors.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data warna.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {topAnalytics.topColors.map(([color, qty], idx) => (
                    <div key={color} className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-800 font-medium">
                        {idx + 1}. {color}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-indigo-700">
                        {qty} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRANSACTION HISTORY */}
      {tab === 'transactions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={searchTx}
              onChange={(e) => setSearchTx(e.target.value)}
              placeholder="Cari invoice, nama pelanggan, atau kasir..."
              className="flex-1 px-4 py-2 text-xs bg-white border border-slate-200 rounded-xl"
            />
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl"
            >
              <option value="Semua">Semua Metode Pembayaran</option>
              <option value="Tunai">Tunai</option>
              <option value="QRIS">QRIS</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Debit/Kredit">Debit/Kredit</option>
              <option value="Split Payment">Split Payment</option>
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-3 px-4">Invoice &amp; Waktu</th>
                    <th className="py-3 px-4">Pelanggan / Kasir</th>
                    <th className="py-3 px-4">Pembayaran</th>
                    <th className="py-3 px-4 text-right">Diskon</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        Memuat riwayat transaksi...
                      </td>
                    </tr>
                  ) : filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        Tidak ada transaksi yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-mono font-semibold text-slate-900">{tx.invoice_no}</p>
                          <p className="text-[11px] text-slate-500">{formatDateTime(tx.created_at)}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{tx.customer_name}</p>
                          <p className="text-[11px] text-slate-500">Kasir: {tx.cashier_name}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{tx.payment_method}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {formatIDR(tx.discount_amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatIDR(tx.total_amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewReceipt({
                                tx,
                                items: txItems.filter((i) => i.transaction_id === tx.id),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded-lg"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EXPENSES LEDGER */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddExpense}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <h3 className="text-sm font-semibold text-slate-900">Catat Pengeluaran Toko</h3>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Kategori Biaya</label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Keterangan</label>
              <input
                type="text"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Misal: Token listrik butik bulan ini"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Nominal (Rp)</label>
              <input
                type="number"
                min={0}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-xl"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Tanggal</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                required
              />
            </div>
            <button
              type="submit"
              disabled={savingExp}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>{savingExp ? 'Menyimpan...' : 'Simpan Pengeluaran'}</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Kategori &amp; Keterangan</th>
                    <th className="py-3 px-4 text-right">Nominal</th>
                    <th className="py-3 px-4 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-500">
                        Belum ada catatan pengeluaran operasional.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                          {formatDateShort(ex.expense_date)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{ex.category}</p>
                          <p className="text-[11px] text-slate-500">
                            {ex.description} · Dicatat {displayActorLabel(ex.recorded_by, profile)}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-rose-600">
                          -{formatIDR(ex.amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(ex.id)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="Hapus pengeluaran"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SHIFT AUDIT LOG */}
      {tab === 'shifts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Kasir &amp; Waktu</th>
                  <th className="py-3 px-4 text-right">Modal Awal</th>
                  <th className="py-3 px-4 text-right">Penjualan Tunai</th>
                  <th className="py-3 px-4 text-right">Non-Tunai</th>
                  <th className="py-3 px-4 text-right">Kas Fisik Akhir</th>
                  <th className="py-3 px-4 text-right">Selisih</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {shifts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Belum ada riwayat shift kasir.
                    </td>
                  </tr>
                ) : (
                  shifts.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{s.cashier_name}</p>
                        <p className="text-[11px] text-slate-500">{formatDateTime(s.opened_at)}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatIDR(s.opening_cash)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {formatIDR(s.cash_sales_total)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-indigo-700">
                        {formatIDR(s.non_cash_sales_total)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {s.closing_cash !== null ? formatIDR(s.closing_cash) : '-'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          (s.variance ?? 0) === 0
                            ? 'text-emerald-700'
                            : (s.variance ?? 0) < 0
                            ? 'text-rose-600'
                            : 'text-indigo-700'
                        }`}
                      >
                        {s.variance !== null ? formatIDR(s.variance) : '-'}
                      </td>
                      <td className="py-3 px-4 capitalize font-medium">
                        {s.status === 'open' ? 'Aktif' : 'Ditutup'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ReceiptModal
        open={Boolean(previewReceipt)}
        transaction={previewReceipt?.tx || null}
        items={previewReceipt?.items || []}
        branch={
          previewReceipt
            ? branches.find((b) => b.id === previewReceipt.tx.branch_id) || null
            : null
        }
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
}
