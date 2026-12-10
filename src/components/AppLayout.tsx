import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  CreditCard,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  Settings,
  ShoppingBag,
  Unlock,
  Lock,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ShiftModal } from './ShiftModal';
import { formatIDR } from '../utils/format';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: ('kasir' | 'manager' | 'admin')[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/pos', label: 'Terminal Kasir', icon: ShoppingBag, roles: ['kasir', 'manager', 'admin'] },
  { to: '/inventory', label: 'Inventori & Stok', icon: Package, roles: ['kasir', 'manager', 'admin'] },
  { to: '/transfers', label: 'Transfer Cabang', icon: ArrowLeftRight, roles: ['kasir', 'manager', 'admin'] },
  { to: '/returns', label: 'Retur & Tukar', icon: RotateCcw, roles: ['kasir', 'manager', 'admin'] },
  { to: '/reports', label: 'Analitik & Kas', icon: BarChart3, roles: ['manager', 'admin', 'kasir'] },
  { to: '/settings', label: 'Cabang & Tim', icon: Settings, roles: ['admin', 'manager'] },
];

const ROUTE_TITLES: Record<string, string> = {
  '/pos': 'Terminal Kasir',
  '/inventory': 'Inventori & Varian Produk',
  '/transfers': 'Transfer Stok Antar Cabang',
  '/returns': 'Retur & Penukaran Barang',
  '/reports': 'Laporan Analitik & Keuangan',
  '/settings': 'Pengaturan Cabang & Staf',
};

export function AppLayout() {
  const {
    profile,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    activeShift,
    signOut,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);

  const userRole = profile?.role ?? 'kasir';
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(userRole));
  const canSwitchBranch = userRole === 'admin' || userRole === 'manager';
  const currentTitle = ROUTE_TITLES[location.pathname] || 'evelynPOS';

  const handleLogout = async () => {
    await signOut();
    navigate('/auth', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
          <span className="text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            <span className="font-serif italic font-semibold text-emerald-700">evelyn</span>POS
          </span>
          <span className="text-[11px] font-medium text-slate-500 capitalize">{userRole}</span>
        </div>

        {/* Branch Selector */}
        <div className="px-4 py-4 border-b border-slate-100 space-y-2">
          <label className="block text-[11px] font-medium text-slate-500" htmlFor="sidebar-branch">
            Cabang Aktif
          </label>
          <div className="relative">
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            {canSwitchBranch ? (
              <select
                id="sidebar-branch"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 truncate"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full pl-8 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 truncate">
                {activeBranch?.name || 'Memuat cabang...'}
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Shift & User Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors ${
              activeShift
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100/70'
                : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100/70'
            }`}
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              {activeShift ? <Unlock className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3.5 h-3.5 text-amber-700" />}
              <span>{activeShift ? 'Shift Aktif' : 'Shift Belum Dibuka'}</span>
            </span>
            <span className="font-mono tabular-nums text-[11px]">
              {activeShift
                ? formatIDR(Number(activeShift.opening_cash) + Number(activeShift.cash_sales_total))
                : 'Buka'}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {profile?.full_name || 'Staf Butik'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{profile?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
              title="Keluar"
              aria-label="Keluar dari aplikasi"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-xl font-semibold tracking-tight text-slate-900">
                <span className="font-serif italic font-semibold text-emerald-700">evelyn</span>POS
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-slate-100">
              {canSwitchBranch ? (
                <select
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs font-medium text-slate-700">{activeBranch?.name}</p>
              )}
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                        isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShiftModalOpen(true);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 text-slate-900"
              >
                <span>{activeShift ? 'Tutup Shift Kasir' : 'Buka Shift Kasir'}</span>
                <CreditCard className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium text-rose-600 bg-rose-50 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 zones */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
            <span>{activeBranch?.code || 'CABANG'}</span>
            <span aria-hidden="true">·</span>
            <span>{activeBranch?.name || 'Butik Utama'}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{profile?.full_name}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShiftModalOpen(true)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeShift
                  ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  : 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
              }`}
            >
              {activeShift ? 'Kelola Shift' : 'Buka Shift'}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden">
          <Outlet context={{ openShiftModal: () => setShiftModalOpen(true) }} />
        </main>
      </div>

      <ShiftModal open={shiftModalOpen} onClose={() => setShiftModalOpen(false)} />
    </div>
  );
}
