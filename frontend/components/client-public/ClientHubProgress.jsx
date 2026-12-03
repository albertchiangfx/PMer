'use client';

import { fmt } from '../../lib/utils';

function phaseNo(index) {
  return String(index + 1).padStart(2, '0');
}

export default function ClientHubProgress({ project, progress }) {
  const milestones = progress?.milestones || [];
  const hasPhases = progress?.total > 0;
  const figure = hasPhases ? String(progress.percent) : '';

  return (
    <section className="cp-progress">
      <div className="cp-hero">
        <div className="cp-hero-copy">
          <p className="cp-kicker">{project.status_label || '進行中'}</p>
          {project.end_date && (
            <p className="cp-due">
              預定完成
              <span>{fmt(project.end_date)}</span>
            </p>
          )}
        </div>
        {hasPhases && (
          <p className="cp-figure" aria-label={`完成度 ${progress.percent}%`}>
            <span className="cp-figure-num">{figure}</span>
            <span className="cp-figure-unit">%</span>
          </p>
        )}
      </div>

      {milestones.length > 0 && (
        <ol className="cp-phases">
          {milestones.map((m, i) => (
            <li key={`${m.label}-${i}`} className={m.completed ? 'is-done' : ''}>
              <span className="cp-phase-no">{phaseNo(i)}</span>
              <span className="cp-phase-name">{m.label}</span>
              <span className="cp-phase-date">
                {m.timeline_end_date ? fmt(m.timeline_end_date) : m.completed ? '完成' : ''}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
