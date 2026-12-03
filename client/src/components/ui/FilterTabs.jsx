/**
 * Underline filter tabs with counts. Counts are real totals from the response,
 * so the tab row doubles as a summary.
 */
export const FilterTabs = ({ options, value, onChange, counts, label = 'Filter' }) => (
  <div
    role="tablist"
    aria-label={label}
    className="flex flex-wrap gap-x-5 gap-y-0 border-b border-rule"
  >
    {options.map((option) => {
      const isActive = value === option.value;
      const count = counts?.[option.value];

      return (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(option.value)}
          className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-0.5 pb-2 text-[12.5px] font-semibold transition-colors ${
            isActive
              ? 'border-ink text-ink'
              : 'border-transparent text-ink/45 hover:text-ink'
          }`}
        >
          {option.label}
          {typeof count === 'number' ? (
            <span className={`tabular-nums text-[11px] ${isActive ? 'text-ink/50' : 'text-ink/35'}`}>
              {count}
            </span>
          ) : null}
        </button>
      );
    })}
  </div>
);

export default FilterTabs;
