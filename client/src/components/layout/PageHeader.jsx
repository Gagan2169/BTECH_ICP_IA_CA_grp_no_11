export const PageHeader = ({ title, description, actions }) => (
  <header className="border-b border-rule pb-4">
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] leading-[1.05] tracking-[-0.02em] text-ink sm:text-[36px] lg:text-[42px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-ink/50">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  </header>
);

export default PageHeader;
