const express = require('express');
const router = express.Router();

/** 日常任務（成員個人待辦）：可選專案、到期日、完成狀態。 */
router.get('/', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { member_id, project_id, include_done } = req.query;
    if (!member_id) return res.status(400).json({ error: 'member_id is required' });
    let q = `
      SELECT pt.*, p.name AS project_name, p.color AS project_color
      FROM member_personal_tasks pt
      LEFT JOIN projects p ON p.id = pt.project_id
      WHERE pt.team_member_id = $1
    `;
    const params = [member_id];
    if (project_id) {
      params.push(project_id);
      q += ` AND pt.project_id = $${params.length}`;
    }
    if (include_done !== '1') {
      // 已完成的只留最近 3 天，讓人看得到剛勾掉的
      q += ` AND (pt.done_at IS NULL OR pt.done_at > NOW() - INTERVAL '3 days')`;
    }
    q += ` ORDER BY (pt.done_at IS NOT NULL), pt.urgent DESC, pt.due_date ASC NULLS LAST, pt.created_at DESC`;
    const { rows } = await db.query(q, params);
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { team_member_id, project_id, title, due_date, urgent } = req.body;
    if (!team_member_id || !title || !String(title).trim()) {
      return res.status(400).json({ error: 'team_member_id and title are required' });
    }
    const { rows } = await db.query(
      `INSERT INTO member_personal_tasks (team_member_id, project_id, title, urgent, due_date)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [team_member_id, project_id || null, String(title).trim(), !!urgent, due_date || null]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { title, urgent, due_date, project_id, done } = req.body;
    const fields = [];
    const params = [];
    let i = 1;
    if (title !== undefined) {
      fields.push(`title = $${i++}`);
      params.push(String(title).trim());
    }
    if (urgent !== undefined) {
      fields.push(`urgent = $${i++}`);
      params.push(!!urgent);
    }
    if (due_date !== undefined) {
      fields.push(`due_date = $${i++}`);
      params.push(due_date || null);
    }
    if (project_id !== undefined) {
      fields.push(`project_id = $${i++}`);
      params.push(project_id || null);
    }
    if (done !== undefined) {
      fields.push(done ? 'done_at = CURRENT_TIMESTAMP' : 'done_at = NULL');
    }
    if (!fields.length) return res.status(400).json({ error: 'no updates' });
    fields.push('updated_at = CURRENT_TIMESTAMP');
    params.push(req.params.id);
    const { rows } = await db.query(
      `UPDATE member_personal_tasks SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: '找不到這筆任務' });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await req.app.locals.db.query(
      `DELETE FROM member_personal_tasks WHERE id = $1`,
      [req.params.id]
    );
    if (!rowCount) return res.status(404).json({ error: '找不到這筆任務' });
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

module.exports = router;
