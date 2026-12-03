'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import CompanyLogo from '../../../components/CompanyLogo';
import { STUDIO_NAME } from '../../../lib/studio-brand';

export default function ClientLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.clientPortalLogin({ email, password });
      router.replace('/client/portal');
    } catch (err) {
      setError(err?.message || '登入失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#e8e4dc] px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-2xl bg-white/90 shadow-lg border border-white/60 p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <CompanyLogo size={28} />
          <div>
            <p className="text-xs text-slate-500">{STUDIO_NAME}</p>
            <h1 className="text-lg font-semibold text-slate-900">客戶登入</h1>
          </div>
        </div>
        <p className="text-xs text-slate-500">查看專案進度並留下 feedback。</p>
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <label className="block text-xs font-medium text-slate-600">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-medium text-slate-600">
          密碼
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-slate-900 text-white text-sm font-semibold py-2.5 disabled:opacity-50"
        >
          {busy ? '登入中…' : '登入'}
        </button>
      </form>
    </div>
  );
}
