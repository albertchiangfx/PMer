import { parseISO, isValid } from 'date-fns';
import { parseTimelineDetailNodes } from './timeline-detail-nodes';
import { usableYmd } from './usable-date';

function ymdFromApi(v) {
  const ymd = usableYmd(v);
  return ymd || null;
}

function sortMilestones(ms) {
  const list = Array.isArray(ms) ? ms : [];
  return [...list].sort((a, b) => {
    const ao = a.sort_order ?? 0;
    const bo = b.sort_order ?? 0;
    if (ao !== bo) return ao - bo;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
}

/** 與 ProjectMilestoneTimeline 相同：只採用已存的開始與結束。 */
export function buildMilestoneSegments(project, milestones) {
  const ms = sortMilestones(milestones);
  if (!project?.start_date || !project?.end_date || !ms.length) return [];
  const pStart = parseISO(String(project.start_date).slice(0, 10));
  const pEnd = parseISO(String(project.end_date).slice(0, 10));
  if (!isValid(pStart) || !isValid(pEnd) || pEnd < pStart) return [];

  return ms.map((m) => {
    const detailNodes = parseTimelineDetailNodes(m.timeline_detail_nodes);
    const ts = ymdFromApi(m.timeline_start_date);
    const te = ymdFromApi(m.timeline_end_date);
    const start = ts ? parseISO(ts) : null;
    const end = te ? parseISO(te) : null;
    const scheduled = Boolean(start && end && isValid(start) && isValid(end));
    return {
      id: m.id,
      label: m.label,
      completed: !!m.completed,
      detailNodes,
      start: scheduled ? start : null,
      end: scheduled ? end : null,
    };
  });
}
