/** Row-shaped placeholders for a loading table. Widths vary so it reads as data. */
export const SkeletonRows = ({ rows = 5, columns = 4, columnWidths }) => (
  <>
    {Array.from({ length: rows }).map((_, rowIndex) => (
      <tr key={rowIndex} aria-hidden="true">
        {Array.from({ length: columns }).map((__, columnIndex) => (
          <td key={columnIndex} className="px-5 py-3.5">
            <span
              className="skeleton-bar block h-3"
              style={{ width: columnWidths?.[columnIndex] ?? (columnIndex === 0 ? '70%' : '52%') }}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const SkeletonBlock = ({ className = '' }) => (
  <span className={`skeleton-bar block h-3 ${className}`} aria-hidden="true" />
);

export default SkeletonRows;
