import CompanyLogo from './CompanyLogo';

/**
 * 每一頁共用的頁首：大標題＋數量＋一句說明，右下是這頁唯一的主要按鈕。
 * 只有字和留白，沒有裝飾。
 */
export default function PageHeader({ title, count, note, children }) {
  return (
    <header className="pt-2 pb-6 md:pt-6 md:pb-10">
      <CompanyLogo variant="full" size={18} className="mb-5 sm:hidden" />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="min-w-0">
          <h1 className="page-title flex items-start">
            {title}
            {count != null ? (
              <span className="ml-2 mt-[0.1em] text-[15px] font-medium leading-none tracking-normal text-[var(--mist)] tabular-nums">
                {count}
              </span>
            ) : null}
          </h1>
          {note ? <p className="mt-3 max-w-[46ch] text-[14px] text-[var(--mist)]">{note}</p> : null}
        </div>
        {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
    </header>
  );
}

/** 一排數字：第一個最大，其他用細線隔開。取代三張一樣大的卡片。 */
export function StatStrip({ items }) {
  return (
    <dl className="mb-7 grid grid-cols-2 gap-y-5 sm:flex sm:items-end">
      {items.map((it, i) => (
        <div
          key={it.label}
          className={
            i === 0
              ? 'col-span-2 sm:min-w-[300px] sm:pr-12'
              : `${i === 1 ? '' : 'border-l'} border-[var(--line-strong)] sm:border-l sm:px-8 ${i === 2 ? 'pl-5' : ''}`
          }
        >
          <dt className="text-[13px] text-[var(--mist)]">{it.label}</dt>
          <dd className={`display-num mt-2 truncate ${i === 0 ? 'text-[40px] md:text-[48px]' : 'text-[24px]'}`}>
            {it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
