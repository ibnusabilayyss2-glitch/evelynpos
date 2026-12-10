import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  mutateWithSchemaFallback,
  requireSupabase,
  supabase,
  translateAuthError,
} from '../lib/supabase';
import type { Branch, Shift, UserProfile, UserRole } from '../types/pos';

interface SignUpPayload {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  branchId: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  activeBranch: Branch | null;
  activeShift: Shift | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (payload: SignUpPayload) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshBranches: () => Promise<void>;
  refreshShift: () => Promise<void>;
  openShift: (openingCash: number, notes?: string) => Promise<{ error: string | null; shift?: Shift }>;
  closeShift: (closingCash: number, notes?: string) => Promise<{ error: string | null; shift?: Shift }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchIdState] = useState<string>('');
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshBranches = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('branches')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    if (!error && data) {
      setBranches(data as Branch[]);
    }
  }, []);

  const loadUserProfile = useCallback(async (authUser: User) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*, branch:branches(*)')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error || !data) {
      // Fallback jika trigger baru berjalan atau tabel belum tersinkron
      const meta = authUser.user_metadata || {};
      const fallbackProfile: UserProfile = {
        id: authUser.id,
        full_name: (meta.full_name as string) || authUser.email?.split('@')[0] || 'Staf Butik',
        email: authUser.email || '',
        role: ((meta.role as UserRole) || 'kasir'),
        branch_id: (meta.branch_id as string) || null,
        is_active: true,
        created_at: new Date().toISOString(),
        branch: null,
      };
      setProfile(fallbackProfile);
      return fallbackProfile;
    }

    const loaded = data as UserProfile;
    setProfile(loaded);
    return loaded;
  }, []);

  const refreshShiftForBranch = useCallback(async (branchId: string) => {
    if (!supabase || !branchId) {
      setActiveShift(null);
      return;
    }
    const { data } = await supabase
      .from('shifts')
      .select('*')
      .eq('branch_id', branchId)
      .eq('status', 'open')
      .order('opened_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    setActiveShift((data as Shift) || null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        await refreshBranches();
        const { data } = await supabase!.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);

        if (data.session?.user) {
          const prof = await loadUserProfile(data.session.user);
          if (mounted && prof?.branch_id) {
            setActiveBranchIdState(prof.branch_id);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        const prof = await loadUserProfile(nextSession.user);
        if (mounted && prof?.branch_id) {
          setActiveBranchIdState((prev) => prev || prof.branch_id || '');
        }
      } else {
        setProfile(null);
        setActiveShift(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserProfile, refreshBranches]);

  // Pastikan activeBranchId terisi cabang pertama jika profil belum memiliki branch_id
  useEffect(() => {
    if (!activeBranchId && branches.length > 0) {
      setActiveBranchIdState(profile?.branch_id || branches[0].id);
    }
  }, [activeBranchId, branches, profile]);

  useEffect(() => {
    if (user && activeBranchId) {
      refreshShiftForBranch(activeBranchId);
    }
  }, [user, activeBranchId, refreshShiftForBranch]);

  const setActiveBranchId = useCallback(
    (id: string) => {
      if (profile?.role === 'admin' || profile?.role === 'manager') {
        setActiveBranchIdState(id);
      }
    },
    [profile]
  );

  const signIn = async (email: string, password: string) => {
    try {
      const client = requireSupabase();
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return { error: translateAuthError(error.message) };
      return { error: null };
    } catch (err) {
      return { error: translateAuthError((err as Error).message) };
    }
  };

  const signUp = async (payload: SignUpPayload) => {
    try {
      const client = requireSupabase();
      const { data, error } = await client.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName.trim(),
            role: payload.role,
            branch_id: payload.branchId || null,
          },
        },
      });
      if (error) {
        return { error: translateAuthError(error.message), needsEmailConfirmation: false };
      }
      const needsEmailConfirmation = !data.session;
      return { error: null, needsEmailConfirmation };
    } catch (err) {
      return { error: translateAuthError((err as Error).message), needsEmailConfirmation: false };
    }
  };

  const resetPassword = async (email: string) => {
    try {
      const client = requireSupabase();
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth`,
      });
      if (error) return { error: translateAuthError(error.message) };
      return { error: null };
    } catch (err) {
      return { error: translateAuthError((err as Error).message) };
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setActiveShift(null);
  };

  const refreshProfile = async () => {
    if (user) {
      await loadUserProfile(user);
    }
  };

  const refreshShift = async () => {
    if (activeBranchId) {
      await refreshShiftForBranch(activeBranchId);
    }
  };

  const openShift = async (openingCash: number, notes = '') => {
    try {
      const client = requireSupabase();
      if (!profile || !activeBranchId) {
        return { error: 'Cabang atau profil kasir belum tersedia.' };
      }
      const { data, error } = await mutateWithSchemaFallback<Shift>(
        {
          branch_id: activeBranchId,
          cashier_id: profile.id,
          cashier_name: profile.full_name,
          opening_cash: openingCash,
          cash_sales_total: 0,
          non_cash_sales_total: 0,
          status: 'open',
          notes,
        },
        async (cleanPayload) => {
          const res = await client
            .from('shifts')
            .insert(cleanPayload)
            .select('*')
            .single();
          return { data: res.data as Shift | null, error: res.error };
        },
        { uuidFallback: profile.id }
      );

      if (error) {
        if (error.message.includes("public.shifts")) {
          return {
            error:
              "Tabel 'shifts' belum ada di Supabase Anda. Jalankan skrip SQL perbaikan tabel di Supabase SQL Editor.",
          };
        }
        return { error: error.message };
      }
      const created = data as Shift;
      setActiveShift(created);
      return { error: null, shift: created };
    } catch (err) {
      return { error: (err as Error).message };
    }
  };

  const closeShift = async (closingCash: number, notes = '') => {
    try {
      const client = requireSupabase();
      if (!activeShift) return { error: 'Tidak ada shift aktif yang perlu ditutup.' };

      const expectedCash = Number(activeShift.opening_cash) + Number(activeShift.cash_sales_total);
      const variance = Number(closingCash) - expectedCash;

      const { data, error } = await mutateWithSchemaFallback<Shift>(
        {
          closing_cash: closingCash,
          expected_cash: expectedCash,
          variance,
          status: 'closed',
          notes: notes || activeShift.notes,
          closed_at: new Date().toISOString(),
        },
        async (cleanPayload) => {
          const res = await client
            .from('shifts')
            .update(cleanPayload)
            .eq('id', activeShift.id)
            .select('*')
            .single();
          return { data: res.data as Shift | null, error: res.error };
        },
        { uuidFallback: profile?.id || null }
      );

      if (error) return { error: error.message };
      const closed = data as Shift;
      setActiveShift(null);
      return { error: null, shift: closed };
    } catch (err) {
      return { error: (err as Error).message };
    }
  };

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        branches,
        activeBranchId,
        setActiveBranchId,
        activeBranch,
        activeShift,
        loading,
        signIn,
        signUp,
        resetPassword,
        signOut,
        refreshProfile,
        refreshBranches,
        refreshShift,
        openShift,
        closeShift,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
