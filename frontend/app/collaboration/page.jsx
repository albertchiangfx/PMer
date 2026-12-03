'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** 客戶協作已併入各專案「客戶」視圖，不再當總覽入口。 */
export default function CollaborationRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/projects');
  }, [router]);
  return (
    <div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">
      客戶時程與報價在各專案的「客戶」頁…
    </div>
  );
}
