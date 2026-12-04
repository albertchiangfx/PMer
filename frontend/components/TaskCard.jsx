'use client';
import { fmt, statusStyle, initials, TASK_STATUS_LABEL } from '../lib/utils';

export default function TaskCard({ task, onEdit }) {
  const s = statusStyle(task.status);
  const PRIORITY = { high: '高', medium: '中', low: '低' };
  const TYPE = { general: '一般', modeling: '建模', animation: '動畫', lighting: '燈光', rendering: '算圖', compositing: '合成', review: '審查' };

  return (
    <div className="glass !rounded-[16px] p-4 transition-all duration-200 group">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[12px] font-medium ${task.priority === 'high' ? 'text-[var(--accent-ink)]' : 'text-[var(--mist)]'}`}>
              {PRIORITY[task.priority] ? `${PRIORITY[task.priority]}優先` : task.priority}
            </span>
            <span className="text-[var(--faint)]">·</span>
            <span className="text-[12px] text-[var(--mist)]">
              {TYPE[task.task_type] || task.task_type}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onEdit?.(task)}
            className="text-sm font-semibold text-gray-900 truncate text-left hover:underline block max-w-full"
          >
            {task.name}
          </button>
          {task.description && (
            <p className="text-xs text-gray-400 mt-1 line-clamp-2">{task.description}</p>
          )}
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium shrink-0 ${s.bg} ${s.text}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
          {TASK_STATUS_LABEL[task.status] || task.status}
        </span>
      </div>

      {/* Dates */}
      {(task.start_date || task.end_date) && (
        <div className="flex items-center gap-2 mt-3 text-[12px] text-gray-400">
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span>{fmt(task.start_date)}</span>
          {task.end_date && (
            <>
              <span>→</span>
              <span>{fmt(task.end_date)}</span>
            </>
          )}
        </div>
      )}

      {/* Assignees */}
      {task.allocations?.length > 0 && (
        <div className="flex items-center gap-1.5 mt-3">
          {task.allocations.slice(0, 4).map((a) => (
            <div
              key={a.id}
              title={a.member_name}
              className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[9px] font-semibold ring-2 ring-white"
              style={{ backgroundColor: a.avatar_color || '#5b6f9a' }}
            >
              {initials(a.member_name || '')}
            </div>
          ))}
          {task.allocations.length > 4 && (
            <span className="text-[12px] text-gray-400">+{task.allocations.length - 4}</span>
          )}
        </div>
      )}

    </div>
  );
}
