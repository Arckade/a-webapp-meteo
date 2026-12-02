import Link from "next/link";

import { OBSERVATION_ORDERS, type Location } from "@/lib/api";

type FilterValues = {
  location: string;
  from: string;
  to: string;
  minTemp: string;
  maxTemp: string;
  order: string;
};

export default function FiltersForm({
  locations,
  values,
}: {
  locations: Location[];
  values: FilterValues;
}) {
  return (
    <form
      key={`${values.location}|${values.from}|${values.to}|${values.minTemp}|${values.maxTemp}|${values.order}`}
      method="get"
      action="/"
      className="grid gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Città</span>
        <select
          name="location"
          defaultValue={values.location}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        >
          <option value="">Tutte</option>
          {locations.map((location) => (
            <option key={location.slug} value={location.slug}>
              {location.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Dal</span>
        <input
          type="date"
          name="from"
          defaultValue={values.from}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Al</span>
        <input
          type="date"
          name="to"
          defaultValue={values.to}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Temp. minima (°C)</span>
        <input
          type="number"
          name="min_temp_c"
          step="0.5"
          defaultValue={values.minTemp}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Temp. massima (°C)</span>
        <input
          type="number"
          name="max_temp_c"
          step="0.5"
          defaultValue={values.maxTemp}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Ordinamento</span>
        <select
          name="order"
          defaultValue={values.order}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
        >
          {OBSERVATION_ORDERS.map((order) => (
            <option key={order.value} value={order.value}>
              {order.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-3">
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          Filtra
        </button>
        <Link
          href="/"
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
        >
          Azzera
        </Link>
      </div>
    </form>
  );
}
