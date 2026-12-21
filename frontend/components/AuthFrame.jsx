import CompanyLogo from './CompanyLogo';
import LightStage from './LightStage';

/** 登入、設定密碼等頁共用的外框：一邊是品牌和光，一邊是表單。手機上品牌在上面。 */
export default function AuthFrame({ title, note, children, onSubmit }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-white lg:flex-row">
      <section className="stage-night flex h-[34vh] min-h-[210px] shrink-0 flex-col justify-between !rounded-none p-6 lg:h-auto lg:w-[58%] lg:p-12">
        <LightStage />
        <CompanyLogo variant="full" size={26} className="lg:hidden" />
        <CompanyLogo variant="full" size={64} className="hidden lg:block xl:hidden" />
        <CompanyLogo variant="full" size={84} className="hidden xl:block" />
      </section>
      <div className="flex flex-1 items-start justify-center px-6 py-10 lg:items-center lg:px-12">
        <form onSubmit={onSubmit} className="auth-form w-full max-w-[360px]">
          <h1 className="text-[34px] font-medium leading-tight tracking-[-0.035em] text-[var(--ink)]">{title}</h1>
          {note ? <p className="mt-2 text-[14px] text-[var(--mist)]">{note}</p> : null}
          <div className="mt-8">{children}</div>
        </form>
      </div>
    </div>
  );
}
