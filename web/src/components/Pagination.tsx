import Link from "next/link";

function pageHref(page: number, filters: Record<string, string>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export default function Pagination({
  total,
  limit,
  offset,
  filters,
}: {
  total: number;
  limit: number;
  offset: number;
  filters: Record<string, string>;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(totalPages, Math.floor(offset / limit) + 1);

  return (
    <nav
      aria-label="Paginazione"
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <span className="text-slate-600 dark:text-slate-400">
        Pagina {current} di {totalPages} · {total} righe
      </span>
      <div className="flex gap-2">
        {current > 1 ? (
          <Link
            href={pageHref(current - 1, filters)}
            className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Precedente
          </Link>
        ) : (
          <span className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-400 dark:border-slate-800 dark:text-slate-600">
            Precedente
          </span>
        )}
        {current < totalPages ? (
          <Link
            href={pageHref(current + 1, filters)}
            className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Successiva
          </Link>
        ) : (
          <span className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-400 dark:border-slate-800 dark:text-slate-600">
            Successiva
          </span>
        )}
      </div>
    </nav>
  );
}
