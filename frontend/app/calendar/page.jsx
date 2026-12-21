'use client';

import PageHeader from '../../components/PageHeader';
import SchedulePanel from '../../components/SchedulePanel';
import { pageFrameClass } from '../../lib/page-layout';

/** 行事曆：所有專案＋自己的提醒＋台灣假日，一張月曆看完。 */
export default function CalendarPage() {
  return (
    <div className={pageFrameClass}>
      <PageHeader title="行事曆" note="點任何一天就能加事項，預設只有你看得到。" />
      <SchedulePanel title={null} embedded defaultPresentation="month" />
    </div>
  );
}
