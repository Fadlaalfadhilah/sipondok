import { ChevronLeft, ChevronRight } from 'lucide-react';

interface DataPaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function DataPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
}: DataPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:px-5 dark:border-slate-800 dark:text-slate-400">
      <p className="tabular-nums">
        <span className="font-semibold text-slate-900 dark:text-slate-200">
          {start}–{end}
        </span>{' '}
        dari{' '}
        <span className="font-semibold text-slate-900 dark:text-slate-200">
          {totalItems}
        </span>{' '}
        data
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sebelumnya</span>
          <span className="sm:hidden">Prev</span>
        </button>

        <span className="px-1.5 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
          {page}/{totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <span className="sm:hidden">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
