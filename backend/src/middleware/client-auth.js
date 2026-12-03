const { sha256Base64Url } = require('../lib/auth');

async function loadClientSession(db, sessionToken) {
  const sessionHash = sha256Base64Url(sessionToken);
  const { rows } = await db.query(
    `SELECT s.client_user_id, s.expires_at, s.revoked_at,
            u.email, u.display_name, u.client_id, u.disabled_at, u.must_change_password,
            c.name AS client_name
       FROM client_sessions s
       JOIN client_users u ON u.id = s.client_user_id
       JOIN clients c ON c.id = u.client_id
      WHERE s.session_hash = $1
      LIMIT 1`,
    [sessionHash]
  );
  return rows[0] || null;
}

function clientAuthMiddleware() {
  return async (req, res, next) => {
    try {
      const token = req.cookies?.sp_client_sess;
      if (!token) return next();
      const db = req.app.locals.db;
      const sess = await loadClientSession(db, token);
      if (!sess) return next();
      if (sess.revoked_at || sess.disabled_at) return next();
      if (sess.expires_at && new Date(sess.expires_at).getTime() < Date.now()) return next();

      req.clientUser = {
        id: sess.client_user_id,
        email: sess.email,
        display_name: sess.display_name,
        client_id: sess.client_id,
        client_name: sess.client_name,
        must_change_password: !!sess.must_change_password,
      };

      db.query(
        `UPDATE client_sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE session_hash = $1`,
        [sha256Base64Url(token)]
      ).catch(() => {});

      next();
    } catch (e) {
      next(e);
    }
  };
}

function requireClientAuth() {
  return (req, res, next) => {
    if (!req.clientUser) return res.status(401).json({ error: 'Unauthorized' });
    next();
  };
}

module.exports = { clientAuthMiddleware, requireClientAuth, loadClientSession };
