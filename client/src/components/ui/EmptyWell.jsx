export const EmptyWell = ({ label, hint, minHeight = 'min-h-[184px]' }) => (
  <div className={`flex flex-col items-start gap-1.5 px-5 pt-8 ${minHeight}`}>
    <p className="text-[14px] font-semibold text-ink/75">{label}</p>
    {hint ? <p className="max-w-md text-[12.5px] leading-relaxed text-ink/45">{hint}</p> : null}
  </div>
);

export default EmptyWell;
