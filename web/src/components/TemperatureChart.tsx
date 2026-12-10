import type { Observation } from "@/lib/api";
import {
  formatChartTick,
  formatDateTime,
  formatNumber,
  romeHourMinute,
} from "@/lib/format";

const WIDTH = 720;
const HEIGHT = 260;
const PADDING = { top: 16, right: 24, bottom: 40, left: 48 };
const INNER_WIDTH = WIDTH - PADDING.left - PADDING.right;
const INNER_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;
const Y_TICKS = 4;
const MAX_GAP_MS = 90 * 60 * 1000;

type ChartPoint = { time: number; value: number };

function toPoints(items: Observation[]): ChartPoint[] {
  return items
    .filter(
      (item): item is Observation & { temperature_c: number } =>
        item.temperature_c != null,
    )
    .map((item) => ({
      time: Date.parse(item.observed_at),
      value: item.temperature_c,
    }))
    .filter((point) => Number.isFinite(point.time))
    .sort((a, b) => a.time - b.time);
}

function buildSegments(points: ChartPoint[]): ChartPoint[][] {
  const segments: ChartPoint[][] = [];
  for (const point of points) {
    const current = segments[segments.length - 1];
    const previous = current?.[current.length - 1];
    if (current && previous && point.time - previous.time <= MAX_GAP_MS) {
      current.push(point);
    } else {
      segments.push([point]);
    }
  }
  return segments;
}

export default function TemperatureChart({
  items,
  locationName,
}: {
  items: Observation[];
  locationName: string;
}) {
  const points = toPoints(items);

  if (points.length < 2) {
    return (
      <section className="rounded-lg border border-dashed border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Andamento della temperatura
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Servono almeno due valori orari per disegnare il grafico.
        </p>
      </section>
    );
  }

  const first = points[0];
  const last = points[points.length - 1];
  const values = points.map((point) => point.value);
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const spread = Math.max(dataMax - dataMin, 2);
  const yMin = dataMin - spread * 0.15;
  const yMax = dataMax + spread * 0.15;
  const timeSpan = Math.max(last.time - first.time, 1);

  const x = (time: number) =>
    PADDING.left + ((time - first.time) / timeSpan) * INNER_WIDTH;
  const y = (value: number) =>
    PADDING.top + ((yMax - value) / (yMax - yMin)) * INNER_HEIGHT;

  const yTicks = Array.from(
    { length: Y_TICKS + 1 },
    (_, index) => yMax - (index * (yMax - yMin)) / Y_TICKS,
  );

  const hourTicks = points.filter((point) => {
    const { hour, minute } = romeHourMinute(point.time);
    return minute === 0 && (hour === 0 || hour === 12);
  });
  const xTicks = hourTicks.length >= 2 ? [...hourTicks] : [first, last];
  if (hourTicks.length >= 2) {
    const minGap = 4 * 60 * 60 * 1000;
    if (first.time < xTicks[0].time - minGap) {
      xTicks.unshift(first);
    }
    if (last.time > xTicks[xTicks.length - 1].time + minGap) {
      xTicks.push(last);
    }
  }

  const segments = buildSegments(points);
  const delta = last.value - first.value;
  const deltaLabel = `${delta > 0 ? "+" : ""}${formatNumber(delta)} °C`;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Andamento della temperatura
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ultime 48 ore · orari Europe/Rome
          </p>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          min {formatNumber(dataMin)} °C · max {formatNumber(dataMax)} °C ·
          variazione {deltaLabel}
        </p>
      </header>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Andamento della temperatura a ${locationName}`}
          aria-describedby="temperature-chart-desc"
          className="h-auto w-full min-w-[640px]"
        >
          <desc id="temperature-chart-desc">
            Grafico a linea delle temperature orarie dal{" "}
            {formatChartTick(first.time)} al {formatChartTick(last.time)}.
            Minima {formatNumber(dataMin)} °C, massima {formatNumber(dataMax)}{" "}
            °C, variazione {deltaLabel}.
          </desc>

          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={PADDING.left}
                x2={WIDTH - PADDING.right}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeWidth={1}
              />
              <text
                x={PADDING.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}

          {xTicks.map((tick) => (
            <g key={tick.time}>
              <line
                x1={x(tick.time)}
                x2={x(tick.time)}
                y1={HEIGHT - PADDING.bottom}
                y2={HEIGHT - PADDING.bottom + 4}
                className="stroke-slate-300 dark:stroke-slate-600"
                strokeWidth={1}
              />
              <text
                x={x(tick.time)}
                y={HEIGHT - PADDING.bottom + 18}
                textAnchor={
                  tick.time === first.time
                    ? "start"
                    : tick.time === last.time
                      ? "end"
                      : "middle"
                }
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {formatChartTick(tick.time)}
              </text>
            </g>
          ))}

          {segments
            .filter((segment) => segment.length >= 2)
            .map((segment) => (
              <path
                key={`${segment[0].time}-${segment.length}`}
                d={segment
                  .map(
                    (point, index) =>
                      `${index === 0 ? "M" : "L"}${x(point.time).toFixed(1)},${y(point.value).toFixed(1)}`,
                  )
                  .join(" ")}
                fill="none"
                className="stroke-sky-600 dark:stroke-sky-400"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

          {points.map((point) => (
            <circle
              key={point.time}
              cx={x(point.time)}
              cy={y(point.value)}
              r={2.5}
              className="fill-sky-600 dark:fill-sky-400"
            />
          ))}
        </svg>
      </div>

      <table className="sr-only">
        <caption>Temperature orarie a {locationName}</caption>
        <thead>
          <tr>
            <th scope="col">Ora</th>
            <th scope="col">Temperatura (°C)</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.time}>
              <td>{formatDateTime(new Date(point.time).toISOString())}</td>
              <td>{formatNumber(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
