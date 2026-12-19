const NUMERIC_CUT_NUMBER = /^\d+$/;

export function isNumericCutNumber(value) {
  return NUMERIC_CUT_NUMBER.test(String(value ?? "").trim());
}

function toNonNegativeBigInt(value) {
  try {
    const parsed = BigInt(value);
    return parsed < 0n ? 0n : parsed;
  } catch {
    return 0n;
  }
}

export function formatIncrementedDigitString(digits, minWidth) {
  const next = (toNonNegativeBigInt(digits) + 1n).toString();
  const width = Math.max(Number(minWidth) || 0, next.length);
  return next.padStart(width, "0");
}

export function firstUnusedIntegerString(start, usedExact, minWidth = 0) {
  const used = usedExact instanceof Set ? usedExact : new Set(usedExact ?? []);
  let value = toNonNegativeBigInt(start);
  if (value < 1n) {
    value = 1n;
  }
  const width = Math.max(0, Number(minWidth) || 0);
  while (true) {
    const raw = value.toString();
    const candidate = raw.length >= width ? raw : raw.padStart(width, "0");
    if (!used.has(candidate)) {
      return candidate;
    }
    value += 1n;
  }
}

export function proposeNextCutNumber({
  cutNumbers = [],
  lastCreatedNumeric = null,
} = {}) {
  const numbers = (cutNumbers ?? [])
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);
  const used = new Set(numbers);
  const last = String(lastCreatedNumeric ?? "").trim();
  if (isNumericCutNumber(last) && used.has(last)) {
    return firstUnusedIntegerString(toNonNegativeBigInt(last) + 1n, used, last.length);
  }

  // Live-store fallback: successor of the greatest numeric value, using that
  // Cut's own string width as the minimum width. No project-wide format guess.
  // Tie (same numeric value, different strings, e.g. "10" and "010"): widest
  // representation. Store order is not a stable "most recently created" after reload.
  const numericCuts = numbers.filter((value) => isNumericCutNumber(value));
  if (numericCuts.length === 0) {
    return numbers.length === 0 ? "1" : "";
  }
  let maxDigits = numericCuts[0];
  let maxValue = toNonNegativeBigInt(maxDigits);
  for (const digits of numericCuts) {
    const value = toNonNegativeBigInt(digits);
    if (value > maxValue || (value === maxValue && digits.length > maxDigits.length)) {
      maxDigits = digits;
      maxValue = value;
    }
  }
  return firstUnusedIntegerString(maxValue + 1n, used, maxDigits.length);
}
