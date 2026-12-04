'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { format, isValid } from 'date-fns';
import { api } from '../lib/api';
import { buildMilestoneSegments } from '../lib/milestone-segments';
import { notifyScheduleDataChanged } from '../lib/dashboard-sync';
import ScheduleMonthCalendar from './ScheduleMonthCalendar';

function ymdOf(d) {
  if (!d) return '';
  if (d instanceof Date && isValid(d)) return format(d, 'yyyy-MM-dd');
  return String(d).slice(0, 10);
}

const PHASE_COLORS = [
  '#b08868',
  '#5b72a0',
  '#5e8a76',
  '#a86a76',
  '#7f72a3',
  '#5a8590',
  '#a07562',
  '#62806a',
];

/** 專案階段的月曆。點色塊改日期，不拖曳。每一段用不同顏色。 */
export default function ProjectPhaseCalendar({ project }) {
  const projectId = project?.id;
  const { data: milestones = [], mutate } = useSWR(
    projectId ? ['project-milestones', projectId] : null,
    () => api.getProjectMilestones(projectId)
  );

  const milestoneList = Array.isArray(milestones) ? milestones : [];
  const events = useMemo(() => {
    return buildMilestoneSegments(project, milestoneList)
      .filter((seg) => seg.start && seg.end)
      .map((seg, index) => ({
        id: seg.id,
        title: seg.label || '階段',
        start: ymdOf(seg.start),
        end: ymdOf(seg.end),
        color: PHASE_COLORS[index % PHASE_COLORS.length],
        completed: !!seg.completed,
      }));
  }, [project, milestoneList]);

  return (
    <ScheduleMonthCalendar
      events={events}
      emptyLabel={milestoneList.length ? '階段都還沒排日期' : '還沒有階段'}
      onCommit={async (ev, start, end) => {
        await api.updateProjectMilestone(ev.id, {
          timeline_start_date: start,
          timeline_end_date: end,
        });
        await mutate();
        notifyScheduleDataChanged();
      }}
    />
  );
}
