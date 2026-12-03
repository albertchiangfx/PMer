'use client';

import { useEffect, useState } from 'react';

const EMPTY_GOAL = '這案還沒寫要達成什麼';
const EMPTY_BRIEF = '寫下這案在做什麼';

export default function ProjectBriefRoom({ project, saving, onSave, onOpenSchedule }) {
  const [editing, setEditing] = useState(false);
  const [goal, setGoal] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (editing) return;
    setGoal(project?.goal || '');
    setDescription(project?.description || '');
  }, [project?.goal, project?.description, editing]);

  function startEdit() {
    setGoal(project?.goal || '');
    setDescription(project?.description || '');
    setEditing(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      await onSave({ goal, description });
      setEditing(false);
    } catch {
      /* 頁面已提示錯誤，留在編輯 */
    }
  }

  const goalText = String(project?.goal || '').trim();
  const briefText = String(project?.description || '').trim();

  return (
    <section className="text-left">
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={handleSubmit} className="max-w-3xl">
            <label htmlFor="project-goal" className="block text-sm text-slate-500">
              目標
            </label>
            <textarea
              id="project-goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              autoFocus
              placeholder={EMPTY_GOAL}
              className="mt-2 w-full resize-none border-0 border-b border-[var(--line)] bg-transparent px-0 py-1 text-4xl font-medium leading-[1.15] tracking-[-0.03em] text-[var(--ink)] placeholder:font-normal placeholder:text-[var(--mist)] focus:border-[var(--ink)] focus:outline-none md:text-6xl"
            />
            <label htmlFor="project-brief" className="mt-8 block text-sm text-slate-500">
              這案在做什麼
            </label>
            <textarea
              id="project-brief"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder={EMPTY_BRIEF}
              className="mt-2 w-full resize-y rounded-md border border-slate-200 bg-transparent px-3 py-2 text-base leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
            />
            <div className="mt-6 flex items-center gap-4">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {saving ? '儲存中…' : '儲存這案'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="text-sm text-slate-500 hover:text-slate-800 disabled:opacity-60"
              >
                取消
              </button>
            </div>
          </form>
        ) : (
          <div className="max-w-3xl">
            <button type="button" onClick={startEdit} className="block w-full text-left">
              <p
                className={`text-4xl leading-[1.15] tracking-[-0.03em] md:text-6xl ${
                  goalText ? 'font-semibold text-slate-900' : 'font-normal text-slate-400'
                }`}
              >
                {goalText || EMPTY_GOAL}
              </p>
            </button>
            {briefText ? (
              <button type="button" onClick={startEdit} className="mt-8 block w-full text-left">
                <p className="whitespace-pre-wrap text-base leading-relaxed text-slate-700 md:text-lg">
                  {briefText}
                </p>
              </button>
            ) : (
              <button type="button" onClick={startEdit} className="mt-8 block text-left text-sm text-slate-400">
                說明
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenSchedule}
          className="mt-14 inline-flex items-center gap-2 border-b border-slate-900 pb-0.5 text-sm font-medium text-slate-900 hover:border-slate-600 hover:text-slate-600"
        >
          接下來看時程
        </button>
      </div>
    </section>
  );
}
