/**
 * Single write-point for allocation date / member changes (drag or form).
 * @see .design/pmer-redesign/DRAG_CONTRACT.md
 */
import { api } from '../api';

/**
 * @param {string} allocationId
 * @param {{ start_date: string, end_date: string, notes?: string|null, member_id?: string, project_id?: string }} patch
 * @param {{ checkConflicts?: boolean }} [opts]
 */
export async function commitAllocationDates(allocationId, patch, opts = {}) {
  const start_date = String(patch.start_date || '').slice(0, 10);
  const end_date = String(patch.end_date || '').slice(0, 10);
  if (!allocationId || !start_date || !end_date) {
    throw new Error('缺少分配或日期');
  }
  if (start_date > end_date) {
    throw new Error('結束日不可早於開始日');
  }

  const member_id = patch.member_id;
  if (opts.checkConflicts && member_id) {
    const conflicts = await api.checkConflicts({
      member_id,
      start_date,
      end_date,
      exclude_id: allocationId,
      project_id: patch.project_id || undefined,
    });
    const list = Array.isArray(conflicts) ? conflicts : conflicts?.conflicts;
    if (list?.length) {
      const err = new Error('時程衝突');
      err.data = { conflicts: list };
      throw err;
    }
  }

  const body = {
    start_date,
    end_date,
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(member_id ? { member_id } : {}),
    ...(patch.project_id ? { project_id: patch.project_id } : {}),
  };

  return api.updateAllocation(allocationId, body);
}
