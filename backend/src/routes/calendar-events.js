const express = require('express');
const router = express.Router();

/**
 * 月曆一般事項／提醒。
 * - 看得到：自己的（personal）＋所有人的 team。
 * - 改／刪：只有建立者或 admin。
 */
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}(:\d{2})?$/;

function clean(body, partial = false) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const t = String(body.title || '').trim();
    if (!t) return { error: '請寫事項名稱' };
    if (t.length > 255) return { error: '名稱太長了' };
    out.title = t;
  }
  if (!partial || body.start_date !== undefined) {
    if (!YMD.test(String(body.start_date || ''))) return { error: '日期格式不對' };
    out.start_date = body.start_date;
  }
  if (!partial || body.end_date !== undefined) {
    const e = body.end_date || body.start_date;
    if (!YMD.test(String(e || ''))) return { error: '日期格式不對' };
    out.end_date = e;
  }
  if (out.start_date && out.end_date && out.end_date < out.start_date) {
    return { error: '結束日不能早於開始日' };
  }
  if (body.start_time !== undefined) {
    if (body.start_time && !HM.test(String(body.start_time))) return { error: '時間格式不對' };
    out.start_time = body.start_time || null;
  }
  if (body.scope !== undefined) {
    out.scope = body.scope === 'team' ? 'team' : 'personal';
  }
  if (body.note !== undefined) out.note = body.note ? String(body.note).slice(0, 2000) : null;
  return { data: out };
}

router.get('/', async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const params = [req.user.id];
    let q = `
      SELECT e.*, e.start_date::text AS start_date, e.end_date::text AS end_date,
        to_char(e.start_time, 'HH24:MI') AS start_time, COALESCE(u.display_name, u.username) AS owner_name
      FROM calendar_events e
      JOIN users u ON u.id = e.user_id
      WHERE (e.user_id = $1 OR e.scope = 'team')
    `;
    if (from && YMD.test(from)) {
      params.push(from);
      q += ` AND e.end_date >= $${params.length}`;
    }
    if (to && YMD.test(to)) {
      params.push(to);
      q += ` AND e.start_date <= $${params.length}`;
    }
    q += ' ORDER BY e.start_date, e.start_time NULLS FIRST, e.created_at';
    const { rows } = await req.app.locals.db.query(q, params);
    res.json(rows.map((r) => ({ ...r, mine: String(r.user_id) === String(req.user.id) })));
  } catch (e) {
    next(e);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { data, error } = clean(req.body || {});
    if (error) return res.status(400).json({ error });
    const { rows } = await req.app.locals.db.query(
      `INSERT INTO calendar_events (user_id, title, start_date, end_date, start_time, scope, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *, start_date::text AS start_date, end_date::text AS end_date, to_char(start_time, 'HH24:MI') AS start_time`,
      [
        req.user.id,
        data.title,
        data.start_date,
        data.end_date,
        data.start_time ?? null,
        data.scope || 'personal',
        data.note ?? null,
      ]
    );
    res.status(201).json({ ...rows[0], mine: true });
  } catch (e) {
    next(e);
  }
});

async function loadOwned(req, res) {
  const { rows } = await req.app.locals.db.query(`SELECT * FROM calendar_events WHERE id = $1`, [
    req.params.id,
  ]);
  const row = rows[0];
  const visible = row && (String(row.user_id) === String(req.user.id) || row.scope === 'team');
  if (!visible) {
    res.status(404).json({ error: '找不到這個事項' });
    return null;
  }
  if (String(row.user_id) !== String(req.user.id) && req.user.role !== 'admin') {
    res.status(403).json({ error: '只有建立的人可以修改' });
    return null;
  }
  return row;
}

router.patch('/:id', async (req, res, next) => {
  try {
    const row = await loadOwned(req, res);
    if (!row) return;
    const { data, error } = clean(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    const merged = { ...row, ...data };
    const s = String(merged.start_date instanceof Date ? merged.start_date.toISOString() : merged.start_date).slice(0, 10);
    const e = String(merged.end_date instanceof Date ? merged.end_date.toISOString() : merged.end_date).slice(0, 10);
    if (e < s) return res.status(400).json({ error: '結束日不能早於開始日' });
    const keys = Object.keys(data);
    if (!keys.length) return res.status(400).json({ error: 'no updates' });
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    sets.push('updated_at = CURRENT_TIMESTAMP');
    const { rows } = await req.app.locals.db.query(
      `UPDATE calendar_events SET ${sets.join(', ')} WHERE id = $${keys.length + 1} RETURNING *, start_date::text AS start_date, end_date::text AS end_date, to_char(start_time, 'HH24:MI') AS start_time`,
      [...keys.map((k) => data[k]), req.params.id]
    );
    res.json({ ...rows[0], mine: String(rows[0].user_id) === String(req.user.id) });
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const row = await loadOwned(req, res);
    if (!row) return;
    await req.app.locals.db.query(`DELETE FROM calendar_events WHERE id = $1`, [req.params.id]);
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

module.exports = router;
