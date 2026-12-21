'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import AuthFrame from '../../../components/AuthFrame';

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
    <AuthFrame title="客戶登入" note="查看專案進度並留下意見。" onSubmit={onSubmit}>
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <label className="mt-4 block font-medium">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="mt-4 block font-medium">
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
          className="w-full rounded-lg bg-indigo-600 text-white text-sm font-semibold py-2.5 disabled:opacity-50"
        >
          {busy ? '登入中…' : '登入'}
        </button>
    </AuthFrame>
  );
}
