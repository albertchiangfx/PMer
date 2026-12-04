'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { cardClass } from '../lib/page-layout';

/** Admin: create client portal login for a client company. */
export default function ClientPortalUsersCard({ clientId, enabled }) {
  const [users, setUsers] = useState([]);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!clientId || !enabled) return;
    try {
      const list = await api.adminListClientUsers(clientId);
      setUsers(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error(e);
    }
  }, [clientId, enabled]);

  useEffect(() => {
    load();
  }, [load]);

  if (!enabled) return null;

  const onCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await api.adminCreateClientUser({
        client_id: clientId,
        email: email.trim(),
        display_name: displayName.trim() || null,
        password,
      });
      setEmail('');
      setDisplayName('');
      setPassword('');
      setMsg('已建立／更新客戶帳號。請告知對方前往 /client/login');
      await load();
    } catch (err) {
      setMsg(err?.message || '建立失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${cardClass} mb-3 md:mb-4`}>
      <h2 className="text-[15px] font-semibold mb-1">客戶登入帳號</h2>
      <p className="text-[12px] text-slate-500 mb-3">
        建立後客戶可於 <code className="text-[12px] bg-slate-100 px-1 rounded">/client/login</code>{' '}
        查看進度並留下 feedback。
      </p>
      <ul className="space-y-1 mb-3">
        {users.map((u) => (
          <li key={u.id} className="text-xs text-slate-700 flex gap-2">
            <span className="font-medium">{u.email}</span>
            {u.display_name ? <span className="text-slate-400">{u.display_name}</span> : null}
            {u.disabled_at ? <span className="text-rose-600">停用</span> : null}
          </li>
        ))}
        {users.length === 0 && <li className="text-xs text-slate-400">尚未建立客戶帳號</li>}
      </ul>
      <details className="group">
        <summary className="cursor-pointer list-none text-[13px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
          ＋ 建立或重設客戶帳號
        </summary>
      <form onSubmit={onCreate} className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5"
        />
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="顯示名稱"
          className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5"
        />
        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密碼（至少 10 字）"
          minLength={10}
          className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 sm:col-span-2"
        />
        <button
          type="submit"
          disabled={busy}
          className="btn-glass sm:col-span-2"
        >
          {busy ? '儲存中…' : '建立／重設客戶帳號'}
        </button>
      </form>
      </details>
      {msg ? <p className="text-[12px] text-slate-600 mt-2">{msg}</p> : null}
    </div>
  );
}
