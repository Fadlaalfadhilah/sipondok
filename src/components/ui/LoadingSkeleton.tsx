export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="bento-ledger">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bento-cell col-span-12 h-32 p-5 sm:col-span-6 xl:col-span-3"
        >
          <div className="flex items-center justify-between">
            <div className="luxury-skeleton h-3 w-24 rounded-sm" />
            <div className="luxury-skeleton h-8 w-8 rounded-md" />
          </div>
          <div className="luxury-skeleton mt-4 h-7 w-36 rounded-sm" />
          <div className="luxury-skeleton mt-2.5 h-3 w-28 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function TableRowsSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx}>
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="px-4 py-3.5">
              <div className="luxury-skeleton h-4 w-full max-w-[160px] rounded" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
