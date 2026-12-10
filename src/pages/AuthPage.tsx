import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../types/pos';

type AuthTab = 'login' | 'register' | 'forgot';

const REMEMBER_EMAIL_KEY = 'evelynpos_remember_email';

export function AuthPage() {
  const { user, branches, signIn, signUp, resetPassword, refreshBranches } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AuthTab>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Login State
  const [loginEmail, setLoginEmail] = useState(() => localStorage.getItem(REMEMBER_EMAIL_KEY) || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY)));

  // Register State
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('kasir');
  const [branchId, setBranchId] = useState('');

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('');

  useEffect(() => {
    refreshBranches();
  }, [refreshBranches]);

  useEffect(() => {
    if (!branchId && branches.length > 0) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  useEffect(() => {
    if (user) {
      navigate('/pos', { replace: true });
    }
  }, [user, navigate]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    if (rememberMe) {
      localStorage.setItem(REMEMBER_EMAIL_KEY, loginEmail.trim());
    } else {
      localStorage.removeItem(REMEMBER_EMAIL_KEY);
    }

    const { error } = await signIn(loginEmail, loginPassword);
    setSubmitting(false);

    if (error) {
      setErrorMsg(error);
    } else {
      navigate('/pos', { replace: true });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (!regEmail.trim()) {
      setErrorMsg('Alamat email wajib diisi.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Kata sandi minimal harus 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    const { error, needsEmailConfirmation } = await signUp({
      email: regEmail,
      password: regPassword,
      fullName,
      role,
      branchId,
    });
    setSubmitting(false);

    if (error) {
      setErrorMsg(error);
      return;
    }

    if (needsEmailConfirmation) {
      setSuccessMsg(
        'Akun berhasil didaftarkan! Silakan periksa kotak masuk atau folder spam email Anda untuk mengonfirmasi akun sebelum masuk.'
      );
      setRegPassword('');
      setRegConfirmPassword('');
    } else {
      setSuccessMsg('Pendaftaran berhasil! Mengarahkan Anda ke terminal kasir...');
      navigate('/pos', { replace: true });
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!forgotEmail.trim()) {
      setErrorMsg('Masukkan email akun Anda terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    const { error } = await resetPassword(forgotEmail);
    setSubmitting(false);

    if (error) {
      setErrorMsg(error);
    } else {
      setSuccessMsg(
        `Tautan atur ulang kata sandi telah dikirim ke ${forgotEmail.trim()}. Periksa email Anda.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Streetwear Kalcer Editorial Showcase */}
      <div className="hidden lg:flex lg:w-[48%] xl:w-[52%] relative bg-slate-900 text-white overflow-hidden flex-col justify-between p-12">
        <img
          src="/src/assets/images/kalcer_varsity_jacket_1796893444138.jpg"
          alt="Koleksi Streetwear Kalcer Pria evelynPOS"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/65 to-slate-900/45" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="text-2xl font-semibold tracking-tight">
            <span className="font-serif italic font-semibold text-emerald-300">evelyn</span>POS
          </span>
          <span className="text-xs text-slate-300 tracking-wide">
            Men&apos;s Streetwear &amp; Culture Retail ERP
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-balance">
            Kendali Penuh Store Streetwear &amp; Apparel Kalcer Pria Multi-Cabang.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Kelola stok boxy tee, workshirt, varsity, hingga carpenter denim per ukuran dan warna,
            shift laci kasir anti-selisih, transfer antar store, retur, dan laporan profit secara real-time.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-white/15">
            <div>
              <p className="text-xl font-semibold tabular-nums text-white">S – XXL</p>
              <p className="text-xs text-slate-300 mt-0.5">Boxy &amp; Oversized Fit</p>
            </div>
            <div>
              <p className="text-xl font-semibold tabular-nums text-white">58 / 80mm</p>
              <p className="text-xs text-slate-300 mt-0.5">Struk Thermal &amp; WhatsApp</p>
            </div>
            <div>
              <p className="text-xl font-semibold tabular-nums text-white">Multi-Store</p>
              <p className="text-xs text-slate-300 mt-0.5">Transfer &amp; Audit Kas</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center justify-between border-b border-slate-200 pb-4">
            <span className="text-2xl font-semibold tracking-tight text-slate-900">
              <span className="font-serif italic font-semibold text-emerald-700">evelyn</span>POS
            </span>
            <span className="text-xs text-slate-500">Fashion Retail ERP</span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {tab === 'login' && 'Masuk ke Workspace'}
              {tab === 'register' && 'Daftarkan Akun Staf'}
              {tab === 'forgot' && 'Atur Ulang Kata Sandi'}
            </h2>
            <p className="text-sm text-slate-500">
              {tab === 'login' && 'Gunakan akun staf atau admin butik Anda untuk memulai shift.'}
              {tab === 'register' && 'Buat akun baru dan pilih cabang penugasan Anda.'}
              {tab === 'forgot' && 'Masukkan email terdaftar untuk menerima tautan pemulihan.'}
            </p>
          </div>

          {/* Tab Switcher */}
          {tab !== 'forgot' && (
            <div className="grid grid-cols-2 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  tab === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchTab('register')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  tab === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar
              </button>
            </div>
          )}

          {/* Feedback Alert */}
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700" htmlFor="login-email">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="kasir@evelynatelier.id"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700" htmlFor="login-password">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => switchTab('forgot')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span className="text-xs text-slate-600">Ingat email saya di perangkat ini</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition-colors"
              >
                <span>{submitting ? 'Memverifikasi...' : 'Masuk ke evelynPOS'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* REGISTER FORM */}
          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700" htmlFor="reg-name">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Clarissa Wijaya"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700" htmlFor="reg-email">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-email"
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="nama@butikanda.id"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700" htmlFor="reg-role">
                    Peran Staf
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    >
                      <option value="kasir">Kasir</option>
                      <option value="manager">Manager</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700" htmlFor="reg-branch">
                    Cabang Penugasan
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-branch"
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    >
                      {branches.length > 0 ? (
                        branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))
                      ) : (
                        <option value="">Cabang Utama (Default)</option>
                      )}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700" htmlFor="reg-password">
                  Kata Sandi (min. 6 karakter)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    minLength={6}
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700" htmlFor="reg-confirm">
                  Konfirmasi Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    minLength={6}
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    aria-label={showConfirmPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition-colors mt-1"
              >
                <span>{submitting ? 'Mendaftarkan Akun...' : 'Buat Akun Sekarang'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD FORM */}
          {tab === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700" htmlFor="forgot-email">
                  Email Akun Terdaftar
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="nama@butikanda.id"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition-colors"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Tautan Reset'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
