import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { mutateWithSchemaFallback, requireSupabase } from '../lib/supabase';
import type { Branch, UserProfile, UserRole } from '../types/pos';

export function SettingsPage() {
  const { profile, refreshBranches, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // New Branch Form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const client = requireSupabase();
      const [brRes, stRes] = await Promise.all([
        client.from('branches').select('*').order('created_at', { ascending: true }),
        client.from('profiles').select('*').order('created_at', { ascending: true }),
      ]);
      if (brRes.error) showToast(`Gagal memuat cabang: ${brRes.error.message}`, 'error');
      else if (brRes.data) setBranches(brRes.data as Branch[]);
      if (stRes.error) showToast(`Gagal memuat staf: ${stRes.error.message}`, 'error');
      else if (stRes.data) setStaff(stRes.data as UserProfile[]);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const isAdmin = profile?.role === 'admin';

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Hanya peran Admin yang dapat menambah cabang baru.', 'error');
      return;
    }
    if (!code.trim() || !name.trim()) return;

    setCreatingBranch(true);
    try {
      const client = requireSupabase();
      const { error } = await mutateWithSchemaFallback(
        {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          is_active: true,
        },
        async (cleanPayload) => {
          const res = await client.from('branches').insert(cleanPayload);
          return { data: res.data, error: res.error };
        }
      );
      if (error) throw new Error(error.message);
      showToast(`Cabang "${name.trim()}" berhasil ditambahkan.`, 'success');
      setCode('');
      setName('');
      setAddress('');
      setPhone('');
      await Promise.all([loadSettings(), refreshBranches()]);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleToggleBranch = async (branch: Branch) => {
    if (!isAdmin) return;
    const client = requireSupabase();
    await client
      .from('branches')
      .update({ is_active: !branch.is_active })
      .eq('id', branch.id);
    await Promise.all([loadSettings(), refreshBranches()]);
  };

  const handleUpdateStaff = async (userId: string, updates: { role?: UserRole; branch_id?: string | null }) => {
    if (!isAdmin) {
      showToast('Hanya Admin yang dapat mengubah peran dan cabang staf.', 'error');
      return;
    }
    const client = requireSupabase();
    const { error } = await client.from('profiles').update(updates).eq('id', userId);
    if (error) {
      showToast(`Gagal memperbarui staf: ${error.message}`, 'error');
      return;
    }
    showToast('Data staf berhasil diperbarui.', 'success');
    await Promise.all([loadSettings(), refreshProfile()]);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {!isAdmin && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Anda masuk sebagai {profile?.role}. Perubahan cabang dan hak akses staf hanya dapat dilakukan oleh Admin.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Branch Management */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleCreateBranch} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">Tambah Cabang Butik</h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Kode (EVL-YK)"
                disabled={!isAdmin}
                className="col-span-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl disabled:bg-slate-50"
                required
              />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Cabang Butik"
                disabled={!isAdmin}
                className="col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-xl disabled:bg-slate-50"
                required
              />
            </div>

            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat lengkap cabang"
              disabled={!isAdmin}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl disabled:bg-slate-50"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Nomor telepon toko"
              disabled={!isAdmin}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!isAdmin || creatingBranch}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingBranch ? 'Menyimpan...' : 'Simpan Cabang Baru'}</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900">Daftar Cabang ({branches.length})</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {branches.map((b) => (
                <div key={b.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">
                      <span className="font-mono text-emerald-700 mr-1.5">{b.code}</span>
                      {b.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{b.address || 'Alamat belum diisi'}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => handleToggleBranch(b)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border ${
                      b.is_active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-500'
                    }`}
                  >
                    {b.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Team Management */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-700" />
            <h2 className="text-sm font-semibold text-slate-900">Manajemen Tim &amp; Hak Akses ({staff.length})</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama Staf</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Cabang Penugasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-500">
                      Memuat daftar staf...
                    </td>
                  </tr>
                ) : (
                  staff.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{member.full_name || 'Staf'}</p>
                        <p className="text-[11px] text-slate-500">{member.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={member.role}
                          disabled={!isAdmin}
                          onChange={(e) =>
                            handleUpdateStaff(member.id, { role: e.target.value as UserRole })
                          }
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-50"
                        >
                          <option value="kasir">Kasir</option>
                          <option value="manager">Manager</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={member.branch_id || ''}
                          disabled={!isAdmin}
                          onChange={(e) =>
                            handleUpdateStaff(member.id, { branch_id: e.target.value || null })
                          }
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-50"
                        >
                          <option value="">Belum ditugaskan</option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
