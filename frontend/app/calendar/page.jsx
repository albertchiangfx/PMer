'use client';

import SchedulePanel from '../../components/SchedulePanel';
import { pageFrameClass } from '../../lib/page-layout';

/** 行事曆：所有專案＋自己的提醒＋台灣假日，一張月曆看完。 */
export default function CalendarPage() {
  return (
    <div className={pageFrameClass}>
      <header className="mb-5 md:mb-6">
        <h1 className="page-title">行事曆</h1>
        <p className="mt-2 text-[14px] text-[var(--mist)]">
          專案時程和自己的提醒放在一起。點任何一天就能加事項，預設只有你看得到。
        </p>
      </header>
      <SchedulePanel title={null} embedded defaultPresentation="month" />
    </div>
  );
}
