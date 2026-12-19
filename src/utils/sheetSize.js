const RANGES = {
  width: [1, 400],
  length: [1, 400],
  height: [0, 100],
  tuck: [0, 100],
};

function toWholeCm(value, [min, max]) {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < min || value > max) return null;
    return value;
  }
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export function flatSheetSize(input) {
  if (!input || typeof input !== 'object') return null;
  const values = {};
  for (const key of Object.keys(RANGES)) {
    const value = toWholeCm(input[key], RANGES[key]);
    if (value === null) return null;
    values[key] = value;
  }
  const extra = 2 * (values.height + values.tuck);
  return {
    width: values.width + extra,
    length: values.length + extra,
  };
}
