const ROME = "Europe/Rome";

const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: ROME,
  dateStyle: "short",
  timeStyle: "short",
});

const WEATHER_LABELS: Record<number, string> = {
  0: "Sereno",
  1: "Prevalentemente sereno",
  2: "Parzialmente nuvoloso",
  3: "Coperto",
  45: "Nebbia",
  48: "Nebbia con brina",
  51: "Pioviggine debole",
  53: "Pioviggine",
  55: "Pioviggine intensa",
  56: "Pioviggine gelata",
  57: "Pioviggine gelata intensa",
  61: "Pioggia debole",
  63: "Pioggia",
  65: "Pioggia intensa",
  66: "Pioggia gelata",
  67: "Pioggia gelata intensa",
  71: "Neve debole",
  73: "Neve",
  75: "Neve intensa",
  77: "Granelli di neve",
  80: "Rovesci deboli",
  81: "Rovesci",
  82: "Rovesci violenti",
  85: "Rovesci di neve",
  86: "Rovesci di neve intensi",
  95: "Temporale",
  96: "Temporale con grandine",
  99: "Temporale con grandine intensa",
};

export function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

export function formatNumber(
  value: number | null | undefined,
  digits = 1,
): string {
  return value == null ? "—" : value.toFixed(digits);
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
}

export function isoDateInRome(offsetDays = 0): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", { timeZone: ROME }).format(date);
}

export function weatherLabel(code: number | null): string {
  if (code == null) return "—";
  return WEATHER_LABELS[code] ?? `Codice ${code}`;
}

export function formatRunStatus(status: string): string {
  if (status === "ok") return "ok";
  if (status === "error") return "errore";
  return "in corso";
}
