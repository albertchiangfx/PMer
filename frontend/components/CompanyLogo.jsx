import { LOGO_FULL_BOX, LOGO_MARK, LOGO_MARK_BOX, LOGO_WORD } from '../lib/brand-logo';

/**
 * MULTI 商標（向量）。顏色跟著 --logo：亮底黑、暗底（.stage-night）白，不用另外指定。
 * - variant="full" 圖形＋字；"mark" 只有圖形
 * - size：高度（px）
 */
export default function CompanyLogo({ size = 24, variant = 'mark', className = '' }) {
  const full = variant === 'full';
  const box = full ? LOGO_FULL_BOX : LOGO_MARK_BOX;
  const [, , w, h] = box.split(' ').map(Number);
  return (
    <svg
      viewBox={box}
      width={Math.round(((size * w) / h) * 100) / 100}
      height={size}
      className={`shrink-0 ${className}`}
      fill="var(--logo)"
      role="img"
      aria-label="MULTI"
    >
      <path d={full ? LOGO_MARK + LOGO_WORD : LOGO_MARK} />
    </svg>
  );
}
