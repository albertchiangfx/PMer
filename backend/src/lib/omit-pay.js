/** 時薪只留給管理員。回傳前拿掉，避免其他角色從成員或分配看到薪資。 */
function omitPay(row) {
  if (!row || typeof row !== 'object') return row;
  const copy = { ...row };
  delete copy.hourly_rate;
  return copy;
}

function presentRows(rows, isAdmin) {
  const list = Array.isArray(rows) ? rows : [];
  if (isAdmin) return list;
  return list.map(omitPay);
}

module.exports = { omitPay, presentRows };
