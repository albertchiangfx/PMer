/** MULTI 商標的向量路徑（由原始 195×67 圖檔反推幾何重建）。改這裡，前後端兩份要一起改。 */
const LOGO_MARK = 'M11.56 20.33L23.13 8.76L27.44 13.07L15.87 24.64ZM10.04 34.43L29.41 15.06L33.72 19.37L14.35 38.74ZM16.32 40.73L27.89 29.16L32.2 33.47L20.63 45.04ZM14.8 54.83L34.17 35.46L38.48 39.77L19.11 59.14Z';
const LOGO_WORD = 'M54.2 17.4H65.5L71.82 38.96L78.14 17.4H89.44V49.7H82.42V25.4L74.95 49.7H68.69L61.22 25.4V49.7H54.2ZM93.92 17.4H101.65V37.98A6.35 5.87 0 0 0 114.35 37.98V17.4H122.08V37.98A14.08 12.61 0 0 1 93.92 37.98ZM126.3 17.4H134V42.7H148.9V49.7H126.3ZM145 17.4H172.4V24.4H162.52V49.7H154.8V24.4H145ZM175.2 17.4H182.8V49.7H175.2Z';
const LOGO_MARK_BOX = '9.9 8.7 28.7 50.5';
const LOGO_FULL_BOX = '9.9 8.7 173 50.5';

/** 給 HTML → PDF 用的完整商標字串；height 可帶單位（例 '18pt'） */
function logoSvg({ height = '18pt', color = '#111' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_FULL_BOX}" role="img" aria-label="MULTI" fill="${color}" style="display:block;height:${height};width:auto"><path d="${LOGO_MARK}${LOGO_WORD}"/></svg>`;
}

module.exports = { LOGO_MARK, LOGO_WORD, LOGO_MARK_BOX, LOGO_FULL_BOX, logoSvg };
