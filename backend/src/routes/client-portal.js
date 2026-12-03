/**
 * Client portal auth + project progress + feedback.
 * Mounted at /api/client-portal (public login; me/projects/feedback need session).
 */
const express = require('express');
const router = express.Router();
const { newToken, sha256Base64Url, hashPassword, verifyPassword } = require('../lib/auth');
const { requireClientAuth } = require('../middleware/client-auth');
const { requireAuth, requireRole } = require('../middleware/auth');

const SESSION_TTL_HOURS = parseInt(process.env.CLIENT_SESSION_TTL_HOURS || '168', 10);

function hoursFromNow(h) {
  return new Date(Date.now() + h * 60 * 60 * 1000);
}

function setClientCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production';
  res.cookie('sp_client_sess', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_HOURS * 60 * 60 * 1000,
  });
}

function clearClientCookie(res) {
  res.clearCookie('sp_client_sess', { path: '/' });
}

router.post('/login', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return res.status(400).json({ error: '缺少帳號或密碼' });

    const { rows } = await db.query(
      `SELECT * FROM client_users WHERE lower(email) = $1 LIMIT 1`,
      [email]
    );
    const user = rows[0];
    if (!user || user.disabled_at) return res.status(401).json({ error: '帳號或密碼錯誤' });
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: '帳號或密碼錯誤' });

    const token = newToken();
    await db.query(
      `INSERT INTO client_sessions (client_user_id, session_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, sha256Base64Url(token), hoursFromNow(SESSION_TTL_HOURS)]
    );
    setClientCookie(res, token);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        client_id: user.client_id,
        must_change_password: !!user.must_change_password,
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const token = req.cookies?.sp_client_sess;
    if (token) {
      await db.query(
        `UPDATE client_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_hash = $1`,
        [sha256Base64Url(token)]
      );
    }
    clearClientCookie(res);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/me', requireClientAuth(), async (req, res) => {
  res.json({ user: req.clientUser });
});

router.get('/projects', requireClientAuth(), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { rows } = await db.query(
      `SELECT p.id, p.name, p.status, p.color, p.start_date, p.end_date,
              h.public_token AS hub_token
         FROM projects p
         LEFT JOIN client_hubs h ON h.project_id = p.id AND h.is_active = TRUE
        WHERE p.client_id = $1
          AND p.status NOT IN ('cancelled')
        ORDER BY p.updated_at DESC NULLS LAST, p.created_at DESC`,
      [req.clientUser.client_id]
    );
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

router.get('/projects/:id/progress', requireClientAuth(), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { rows: proj } = await db.query(
      `SELECT id, name, status, color, start_date, end_date, client_id
         FROM projects WHERE id = $1`,
      [req.params.id]
    );
    if (!proj[0] || String(proj[0].client_id) !== String(req.clientUser.client_id)) {
      return res.status(404).json({ error: 'Not found' });
    }
    const { rows: milestones } = await db.query(
      `SELECT id, label, completed, timeline_start_date, timeline_end_date, sort_order
         FROM project_milestones
        WHERE project_id = $1
        ORDER BY sort_order ASC, created_at ASC`,
      [req.params.id]
    );
    const completed = milestones.filter((m) => m.completed).length;
    const total = milestones.length;
    const { rows: feedback } = await db.query(
      `SELECT id, body, author_label, milestone_id, created_at
         FROM client_feedback
        WHERE project_id = $1
        ORDER BY created_at DESC
        LIMIT 100`,
      [req.params.id]
    );
    res.json({
      project: proj[0],
      progress: {
        milestones,
        completed,
        total,
        percent: total ? Math.round((completed / total) * 100) : 0,
      },
      feedback,
    });
  } catch (e) {
    next(e);
  }
});

router.post('/projects/:id/feedback', requireClientAuth(), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: '請填寫內容' });
    const { rows: proj } = await db.query(`SELECT id, client_id FROM projects WHERE id = $1`, [
      req.params.id,
    ]);
    if (!proj[0] || String(proj[0].client_id) !== String(req.clientUser.client_id)) {
      return res.status(404).json({ error: 'Not found' });
    }
    const milestoneId = req.body?.milestone_id || null;
    const { rows: hubs } = await db.query(
      `SELECT id FROM client_hubs WHERE project_id = $1 LIMIT 1`,
      [req.params.id]
    );
    const { rows } = await db.query(
      `INSERT INTO client_feedback (project_id, hub_id, milestone_id, client_user_id, author_label, body)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        req.params.id,
        hubs[0]?.id || null,
        milestoneId,
        req.clientUser.id,
        req.clientUser.display_name || req.clientUser.email,
        body,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

/** Studio admin: invite / create client user */
router.post('/admin/users', requireAuth(), requireRole('admin'), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const client_id = req.body?.client_id;
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const display_name = String(req.body?.display_name || '').trim() || null;
    const password = String(req.body?.password || '');
    if (!client_id || !email) return res.status(400).json({ error: '缺少 client_id 或 email' });
    if (password.length < 10) return res.status(400).json({ error: '密碼至少 10 字元' });

    const password_hash = await hashPassword(password);
    const { rows } = await db.query(
      `INSERT INTO client_users (client_id, email, display_name, password_hash, must_change_password)
       VALUES ($1, $2, $3, $4, FALSE)
       ON CONFLICT (client_id, email) DO UPDATE SET
         display_name = COALESCE(EXCLUDED.display_name, client_users.display_name),
         password_hash = EXCLUDED.password_hash,
         disabled_at = NULL,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, client_id, email, display_name, created_at`,
      [client_id, email, display_name, password_hash]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

router.get('/admin/users', requireAuth(), requireRole('admin'), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const client_id = req.query.client_id;
    if (!client_id) return res.status(400).json({ error: '缺少 client_id' });
    const { rows } = await db.query(
      `SELECT id, client_id, email, display_name, disabled_at, created_at
         FROM client_users WHERE client_id = $1 ORDER BY created_at DESC`,
      [client_id]
    );
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

/** Internal: list feedback for a project */
router.get('/admin/feedback', requireAuth(), async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const project_id = req.query.project_id;
    if (!project_id) return res.status(400).json({ error: '缺少 project_id' });
    const { rows } = await db.query(
      `SELECT f.*, u.email AS client_email
         FROM client_feedback f
         LEFT JOIN client_users u ON u.id = f.client_user_id
        WHERE f.project_id = $1
        ORDER BY f.created_at DESC
        LIMIT 200`,
      [project_id]
    );
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
