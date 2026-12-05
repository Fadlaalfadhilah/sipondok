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
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5DCCB] bg-[#F8F5ED]/60 px-4 py-3.5 text-xs text-[#5A5C52] sm:px-5 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/60 dark:text-[#C9C2B0]">
      <p className="tabular-nums">
        Menampilkan{' '}
        <span className="font-bold text-[#252822] dark:text-[#F8F5ED]">
          {start}–{end}
        </span>{' '}
        dari{' '}
        <span className="font-bold text-[#252822] dark:text-[#F8F5ED]">
          {totalItems}
        </span>{' '}
        entri
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sebelumnya</span>
          <span className="sm:hidden">Prev</span>
        </button>

        <span className="rounded-lg border border-[#C6A66B]/30 bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#123D32] dark:bg-[#123D32] dark:text-[#C6A66B]">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
          className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <span className="sm:hidden">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
