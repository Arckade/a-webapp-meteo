import Link from "next/link";

export default function LocationNotFound() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
        Città non trovata
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Lo slug richiesto non esiste tra le città sincronizzate.
      </p>
      <Link
        href="/"
        className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
      >
        Torna alla dashboard
      </Link>
    </div>
  );
}
