'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

/** 專案獨立 schedule 頁併入專案「時程」視圖。 */
export default function ProjectScheduleRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id;

  useEffect(() => {
    if (!id) return;
    router.replace(`/projects/${encodeURIComponent(id)}?tab=schedule`);
  }, [id, router]);

  return (
    <div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">
      導向專案時程…
    </div>
  );
}
