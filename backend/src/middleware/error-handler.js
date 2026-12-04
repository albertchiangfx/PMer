/** 把 Postgres 錯誤碼翻成乾淨的 4xx，不把原始 DB 訊息丟給前端。 */
module.exports = (err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] ${err.stack || err.message}`);

  if (err.code === '23505') {
    return res.status(409).json({ error: '資料重複', detail: err.detail });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: '關聯的資料不存在' });
  }
  if (err.code === '23502') {
    return res.status(400).json({ error: '缺少必填欄位' });
  }
  if (err.code === '22P02') {
    // 例如 id 不是 UUID：讀取時視為找不到，寫入時視為格式錯誤
    if (req.method === 'GET') return res.status(404).json({ error: '找不到資料' });
    return res.status(400).json({ error: '資料格式不正確' });
  }
  if (err.code === '22001') {
    return res.status(400).json({ error: '文字太長' });
  }
  if (err.code === '22007' || err.code === '22008') {
    return res.status(400).json({ error: '日期格式不正確' });
  }
  if (err.code === '23514') {
    return res.status(400).json({ error: '資料不符合規則' });
  }

  const status = err.status || err.statusCode || 500;
  const expose = status < 500 || process.env.NODE_ENV !== 'production';
  res.status(status).json({ error: expose ? err.message || '伺服器錯誤' : '伺服器錯誤' });
};
