/** API / 表單用的 YYYY-MM-DD */
export function sliceYmd(v) {
  if (v == null || v === '') return '';
  return String(v).slice(0, 10);
}

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 * 僅在專案同時有開始與結束時檢查；缺其一則不限制（與舊資料相容）。
 */
export function validateIntervalWithinProject(startYmd, endYmd, projStartYmd, projEndYmd) {
  const a = sliceYmd(startYmd);
  const b = sliceYmd(endYmd);
  if (a && b && b < a) {
    return { ok: false, message: '結束日不能早於開始日。' };
  }
  const pS = sliceYmd(projStartYmd);
  const pE = sliceYmd(projEndYmd);
  if (!pS || !pE) return { ok: true };
  if (!a || !b) return { ok: true };
  if (a < pS || b > pE) {
    return { ok: false, message: `起訖須在專案範圍內（${pS}～${pE}）。` };
  }
  return { ok: true };
}
