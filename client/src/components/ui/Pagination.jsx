import { Button } from './Button';

/** Count and page controls for a server-paged table. */
export const Pagination = ({ page, limit, total, hasMore, onPage }) => {
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-5 py-3">
      <p className="text-[11.5px] tabular-nums text-ink/45">
        {total === 0 ? 'No records' : `${from}–${to} of ${total}`}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={!hasMore} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
};

export default Pagination;
