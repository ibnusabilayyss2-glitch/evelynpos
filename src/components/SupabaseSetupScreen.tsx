import { useState } from 'react';
import { Check, Copy, Database, ExternalLink, KeyRound, Terminal } from 'lucide-react';
import schemaSql from '../../supabase/schema.sql?raw';

export function SupabaseSetupScreen() {
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const envSnippet = `VITE_SUPABASE_URL=https://your-project-id.supabase.co\nVITE_SUPABASE_ANON_KEY=your-supabase-anon-key`;

  const copyText = async (text: string, which: 'env' | 'sql') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'env') {
        setCopiedEnv(true);
        setTimeout(() => setCopiedEnv(false), 2000);
      } else {
        setCopiedSql(true);
        setTimeout(() => setCopiedSql(false), 2000);
      }
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto w-full space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-emerald-700 mb-1">
              Konfigurasi Awal Database
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              <span className="font-serif italic font-semibold">evelyn</span>POS Setup Supabase
            </h1>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Variabel lingkungan <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> dan{' '}
              <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code> belum diisi.
              Ikuti 3 langkah di bawah ini untuk menghubungkan aplikasi ke proyek Supabase Anda.
            </p>
          </div>
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Buka Supabase Dashboard</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">1. Atur Environment Variables</h2>
                <p className="text-xs text-slate-500">Salin ke file <code className="font-mono">.env</code> lokal atau Vercel Settings</p>
              </div>
            </div>

            <div className="relative">
              <pre className="bg-slate-900 text-slate-100 font-mono text-xs p-4 rounded-lg overflow-x-auto leading-relaxed">
                {envSnippet}
              </pre>
              <button
                type="button"
                onClick={() => copyText(envSnippet, 'env')}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedEnv ? 'Tersalin' : 'Salin Contoh .env'}</span>
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-100">
              <p>Ambil nilai URL dan Anon Key dari Supabase: <span className="font-medium text-slate-800">Project Settings → API</span>.</p>
              <p>Setelah menyimpan file <code className="font-mono">.env</code>, muat ulang halaman ini atau restart server dev.</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">2. Jalankan Skema SQL</h2>
                <p className="text-xs text-slate-500">Buat 13 tabel POS, trigger profil & data awal butik</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Buka <span className="font-medium text-slate-800">SQL Editor</span> di Supabase Dashboard, klik{' '}
              <span className="font-medium text-slate-800">New Query</span>, tempel seluruh skrip dari{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">supabase/schema.sql</code>, lalu tekan{' '}
              <span className="font-medium text-slate-800">Run</span>.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => copyText(schemaSql, 'sql')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
              >
                {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedSql ? 'Skema SQL Tersalin!' : 'Salin Seluruh supabase/schema.sql'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <Terminal className="w-4 h-4" />
                <span>Muat Ulang Aplikasi</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Pratinjau Skema Database (supabase/schema.sql)</h3>
            <span className="text-xs text-slate-500 font-mono">13 Tabel · RLS · Trigger Auth</span>
          </div>
          <pre className="bg-slate-950 text-slate-300 font-mono text-[11px] p-4 rounded-lg max-h-60 overflow-y-auto leading-relaxed">
            {schemaSql}
          </pre>
        </div>
      </div>
    </div>
  );
}
