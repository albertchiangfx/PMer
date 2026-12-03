'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** 時程已併入首頁大區塊；舊連結導回總覽並捲到時程。 */
export default function ScheduleRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/?focus=schedule#schedule');
  }, [router]);
  return (
    <div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">
      導向工作室時程…
    </div>
  );
}
