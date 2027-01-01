const NBSP = "\u202F";

export function toNum(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "number" ? v : Number(v);
}

/** 1500000000000 -> "1 500 000 000 000" */
export function groupDigits(v: string | number | null | undefined): string {
  const raw = String(v ?? 0);
  const neg = raw.trim().startsWith("-");
  const digits = raw.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
  const grouped = (digits || "0").replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return (neg ? "-" : "") + grouped;
}

const BILLION = 1_000_000_000;

export function roundMoneyToBillion(v: string | number | null | undefined): number {
  return Math.round(toNum(v) / BILLION) * BILLION;
}

export function kr(v: string | number | null | undefined): string {
  return fmtKRCompact(v);
}

/** Zawsze pokazuje pełną wartość liczbową z separatorami tysięcy — bez skrótów typu k, M, mld lub bln. */
export function fmtNum(v: string | number | bigint | null | undefined): string {
  return groupDigits(big(v).toString());
}

/** Skrócony zapis wszystkich kwot KR w całej aplikacji. */
export function fmtKR(v: string | number | bigint | null | undefined): string {
  return fmtKRCompact(v);
}

/** Skrócony zapis kwot KR używany w panelu Państwo i widoku wypłat. */
export function fmtKRCompact(v: string | number | bigint | null | undefined): string {
  const value = big(v);
  const abs = value < 0n ? -value : value;
  const scales: [bigint, string][] = [
    [1_000_000_000_000n, "bln"],
    [1_000_000_000n, "mld"],
    [1_000_000n, "mln"],
    [1_000n, "k"],
  ];
  const scale = scales.find(([limit]) => abs >= limit);
  if (!scale) return `${fmtNum(value)}${NBSP}KR`;
  const [divisor, suffix] = scale;
  const precision = suffix === "bln" ? 3n : 1n;
  const factor = 10n ** precision;
  const rounded = (abs * factor + divisor / 2n) / divisor;
  const whole = rounded / factor;
  const fractionRaw = (rounded % factor).toString().padStart(Number(precision), "0");
  const fraction = suffix === "bln" ? fractionRaw : fractionRaw.replace(/0+$/, "");
  const number = fraction ? `${whole},${fraction}` : whole.toString();
  return `${value < 0n ? "-" : ""}${number}${NBSP}${suffix}${NBSP}KR`;
}


/** Alias historyczny */
export function krShort(v: string | number | null | undefined): string {
  return fmtKR(v);
}

export function units(v: string | number | null | undefined): string {
  return fmtNum(v);
}

export const BUILDING_LABELS: Record<string, string> = {
  factory_1: "Fabryka I",
  factory_2: "Fabryka II",
  factory_3: "Fabryka III",
  factory_4: "Fabryka IV",
  factory_5: "Fabryka V",
  factory_6: "Fabryka VI",
  mine_coal: "Wytwórnia węgla",
  mine_oil: "Wytwórnia ropy",
  mine_copper: "Wytwórnia miedzi",
  mine_iron: "Wytwórnia żelaza",
  mine_uranium: "Wytwórnia uranu",
  fort_1: "Fortyfikacja I",
  fort_2: "Fortyfikacja II",
  fort_3: "Fortyfikacja III",
};

export const RESOURCE_LABELS: Record<string, string> = {
  coal: "Węgiel",
  oil: "Ropa",
  copper: "Miedź",
  iron: "Żelazo",
  uranium: "Uran",
};

export const MISSILE_LABELS: Record<string, string> = {
  missile_1: "Rakieta I",
  missile_2: "Rakieta II",
  missile_3: "Rakieta III",
};

export const ROLE_LABELS: Record<string, string> = {
  PLAYER: "Gracz",
  ADMIN: "Administrator",
  MAIN_ADMIN: "Główny administrator",
};

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Ile zostało do najbliższej 20:00 czasu warszawskiego, jako "04:12:33" */
export function timeToDailyCycle(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const secondsNow = get("hour") * 3600 + get("minute") * 60 + get("second");
  const target = 20 * 3600;
  let diff = target - secondsNow;
  if (diff <= 0) diff += 24 * 3600;
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return [h, m, s].map((x) => String(x).padStart(2, "0")).join(":");
}

/** Bezpieczna konwersja do BigInt; obsługuje też notację wykładniczą JS (np. 1e+30). */
export function big(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (v === null || v === undefined || v === "") return 0n;

  const s = (typeof v === "number"
    ? (Number.isFinite(v) ? String(Math.trunc(v)) : "0")
    : String(v).trim());

  if (/^-?\d+$/.test(s)) return BigInt(s);

  // Zachowaj dokładność całkowitej części zapisanej jako tekst.
  const decimal = /^(-?)(\d+)\.\d+$/.exec(s);
  if (decimal) return BigInt(decimal[1] + decimal[2]);

  // Rozwiń zapis wykładniczy bez przekazywania go bezpośrednio do BigInt.
  const scientific = /^(-?)(\d+)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(s);
  if (scientific) {
    const sign = scientific[1];
    const integer = scientific[2];
    const fraction = scientific[3] ?? "";
    const exponent = Number(scientific[4]);
    const digits = integer + fraction;
    const decimalPosition = integer.length + exponent;
    if (decimalPosition <= 0) return 0n;
    const expanded = decimalPosition >= digits.length
      ? digits + "0".repeat(decimalPosition - digits.length)
      : digits.slice(0, decimalPosition);
    return BigInt(sign + (expanded.replace(/^0+(?=\d)/, "") || "0"));
  }

  return 0n;
}
