/**
 * Exact fixed-point decimal arithmetic helpers using BigInt scaling.
 * Eliminates IEEE-754 floating-point errors (e.g. 0.1 + 0.2, 19.99 * 2.5 -> 49.98).
 * Rounding policy: Half-Up at 2 decimal places (paise) only at line/invoice output boundaries.
 */

function parseDecimal(val) {
  if (val === null || val === undefined || val === "") return { int: 0n, scale: 0 };
  const s = String(val).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(val);
    if (!Number.isFinite(n)) return { int: 0n, scale: 0 };
    return parseDecimal(n.toString());
  }
  const neg = s.startsWith("-");
  const clean = neg ? s.slice(1) : s;
  const dot = clean.indexOf(".");
  if (dot === -1) {
    const int = BigInt(clean);
    return { int: neg ? -int : int, scale: 0 };
  }
  const frac = clean.slice(dot + 1);
  const int = BigInt(clean.slice(0, dot) + frac);
  return { int: neg ? -int : int, scale: frac.length };
}

function roundScaledTo2({ int, scale }) {
  if (scale <= 2) {
    const factor = 10n ** BigInt(2 - scale);
    return Number(int * factor) / 100;
  }
  const div = 10n ** BigInt(scale - 2);
  const half = div / 2n;
  const neg = int < 0n;
  const abs = neg ? -int : int;
  const q = abs / div;
  const r = abs % div;
  const rounded = r >= half ? q + 1n : q;
  return Number(neg ? -rounded : rounded) / 100;
}

export function round2Exact(val) {
  return roundScaledTo2(parseDecimal(val));
}

export function addMoney(a, b) {
  const pa = parseDecimal(a);
  const pb = parseDecimal(b);
  const maxScale = Math.max(pa.scale, pb.scale);
  const va = pa.int * 10n ** BigInt(maxScale - pa.scale);
  const vb = pb.int * 10n ** BigInt(maxScale - pb.scale);
  return roundScaledTo2({ int: va + vb, scale: maxScale });
}

export function subMoney(a, b) {
  const pb = parseDecimal(b);
  const pa = parseDecimal(a);
  const maxScale = Math.max(pa.scale, pb.scale);
  const va = pa.int * 10n ** BigInt(maxScale - pa.scale);
  const vb = pb.int * 10n ** BigInt(maxScale - pb.scale);
  return roundScaledTo2({ int: va - vb, scale: maxScale });
}

export function mulMoney(a, b) {
  const pa = parseDecimal(a);
  const pb = parseDecimal(b);
  return roundScaledTo2({ int: pa.int * pb.int, scale: pa.scale + pb.scale });
}

export function calcGstLineExact({ qty, rate, discountPct = 0, taxRate = 0, inclusive = false }) {
  const gross = mulMoney(qty, rate);
  const discount = discountPct ? mulMoney(gross, Number(discountPct) / 100) : 0;
  const net = subMoney(gross, discount);
  if (inclusive) {
    const divisor = 1 + (Number(taxRate) || 0) / 100;
    const taxable = round2Exact(net / divisor);
    const gst = subMoney(net, taxable);
    return { gross, discount, taxable, gst, total: net };
  }
  const gst = taxRate ? mulMoney(net, Number(taxRate) / 100) : 0;
  const total = addMoney(net, gst);
  return { gross, discount, taxable: net, gst, total };
}
