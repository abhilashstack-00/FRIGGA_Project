export const limit = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

export const mix = (a, b, part) => a + (b - a) * part;

/** Starts and ends gently, like a real movement. */
export const smooth = (value) => {
  const v = limit(value);
  return v * v * (3 - 2 * v);
};
