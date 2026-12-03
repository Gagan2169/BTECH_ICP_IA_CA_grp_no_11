/**
 * Empty and filtered-empty states. A filtered empty result keeps its filters
 * visible and offers a way back; a genuinely empty list offers the action that
 * would fill it.
 */
export const EmptyState = ({ label, hint, action, minHeight = 'min-h-[168px]' }) => (
  <div className={`flex flex-col items-start justify-center gap-2 px-5 py-8 ${minHeight}`}>
    <p className="text-[13.5px] font-semibold text-ink/75">{label}</p>
    {hint ? <p className="max-w-md text-[12px] leading-relaxed text-ink/45">{hint}</p> : null}
    {action ? <div className="mt-1">{action}</div> : null}
  </div>
);

export default EmptyState;
