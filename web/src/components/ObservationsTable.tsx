import type { Observation } from "@/lib/api";
import {
  formatDateTime,
  formatNumber,
  weatherLabel,
} from "@/lib/format";

export default function ObservationsTable({
  items,
}: {
  items: Observation[];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Città</th>
            <th scope="col" className="px-4 py-3">Ora</th>
            <th scope="col" className="px-4 py-3">Temp.</th>
            <th scope="col" className="px-4 py-3">Umidità</th>
            <th scope="col" className="px-4 py-3">Precipitazioni</th>
            <th scope="col" className="px-4 py-3">Vento</th>
            <th scope="col" className="px-4 py-3">Cielo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => (
            <tr key={item.id} className="hover:bg-slate-50">
              <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                {item.location_name}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatDateTime(item.observed_at)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-900">
                {formatNumber(item.temperature_c)} °C
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {item.humidity_pct == null ? "—" : `${item.humidity_pct} %`}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(item.precipitation_mm)} mm
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(item.wind_kmh)} km/h
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {weatherLabel(item.weather_code)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
