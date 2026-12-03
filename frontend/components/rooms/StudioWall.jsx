'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { isClosedProjectStatus } from '../../lib/utils';

const UNWRITTEN = '這案還沒寫要做什麼';

function ymd(value) {
  if (value == null || value === '') return '';
  const s = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function sayDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return `${year}年${month}月${day}日`;
}

/** 日期只念出來，不畫成可以抓的區間。 */
function datesAsWords(startRaw, endRaw) {
  const start = ymd(startRaw);
  const end = ymd(endRaw);
  if (!start && !end) return '日期還沒寫';
  if (start && end) {
    if (start === end) return sayDate(start);
    const [startYear, startMonth, startDay] = start.split('-').map(Number);
    const [endYear, endMonth, endDay] = end.split('-').map(Number);
    if (startYear === endYear) {
      return `${startYear}年${startMonth}月${startDay}日到${endMonth}月${endDay}日`;
    }
    return `${sayDate(start)}到${sayDate(end)}`;
  }
  if (start) return `${sayDate(start)}起`;
  return `到${sayDate(end)}`;
}

function oneSentence(project) {
  const goal = String(project?.goal || '').trim();
  const description = String(project?.description || '').trim();
  const raw = (goal || description).replace(/\s+/g, ' ').trim();
  if (!raw) return UNWRITTEN;
  const matched = raw.match(/^.*?[。！？!?]/) || raw.match(/^.*?\.(?=\s|$)/);
  return (matched ? matched[0] : raw).trim();
}

function peopleOnProject(projectId, allocations, members) {
  const idLc = String(projectId).toLowerCase();
  const names = new Map();
  for (const row of allocations || []) {
    if (String(row?.project_id || '').toLowerCase() !== idLc) continue;
    const memberId = String(row.member_id || row.team_member_id || '').toLowerCase();
    const fromRow = String(row.member_name || '').trim();
    const member = (members || []).find((m) => String(m.id).toLowerCase() === memberId);
    const name = fromRow || String(member?.name || '').trim();
    if (!name) continue;
    names.set(memberId || name, name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
}

/**
 * 工作室的一面牆。只回答「現在有哪些案子」，整列點進該案的「這案」。
 * 不改日期、不拖曳、不新增分配。
 */
export default function StudioWall({ projects = [], allocations = [], members = [] }) {
  const rows = useMemo(() => {
    return (projects || [])
      .filter((project) => project?.id && !isClosedProjectStatus(project.status))
      .map((project) => {
        const people = peopleOnProject(project.id, allocations, members);
        return {
          id: project.id,
          name: project.name || '未命名的案子',
          color: project.color || '#6366f1',
          sentence: oneSentence(project),
          dates: datesAsWords(project.start_date, project.end_date),
          people: people.length ? people.join('、') : '還沒有人',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
  }, [projects, allocations, members]);

  return (
    <section>
      <h2 className="text-xl md:text-2xl font-semibold tracking-tight">工作室裡的案子</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
        點進去先看這案要做什麼。日期在案子裡面改。
      </p>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm" style={{ color: 'var(--mist)' }}>
          現在沒有還在進行的案子。
        </p>
      ) : (
        <ul className="mt-4">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/projects/${row.id}`}
                draggable={false}
                className="group flex items-stretch gap-4 cursor-pointer border-b py-5"
                style={{ borderColor: 'rgba(18, 20, 26, 0.08)' }}
              >
                <span
                  aria-hidden
                  className="w-[3px] shrink-0 self-stretch"
                  style={{ backgroundColor: row.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg md:text-xl font-semibold leading-snug tracking-tight group-hover:underline decoration-[rgba(18,20,26,0.28)] underline-offset-[6px]">
                    {row.name}
                  </span>
                  <span
                    className="mt-1 block text-sm leading-relaxed"
                    style={{ color: 'var(--ink-soft)' }}
                  >
                    {row.sentence}
                  </span>
                  <span className="mt-2 block text-sm" style={{ color: 'var(--mist)' }}>
                    {row.dates}
                    <span aria-hidden> · </span>
                    {row.people}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
