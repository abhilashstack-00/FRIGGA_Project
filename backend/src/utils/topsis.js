// TOPSIS (Hwang and Yoon, 1981) scores options that are good at different things, such as a
// server that is free now and another one that suits the work better. It measures how far an
// option is from the best possible one and from the worst possible one. A score of 1 means it
// is the best possible option, and 0 the worst.
//
// The textbook version takes the best and worst values from the options in the list. Then a wait
// of 30 minutes can count as much as one of 8 hours, just because it is the longest in the list,
// and adding a server can change the order of the others. Fixed limits prevent both.
export function scoreOption(option, criteria) {
  const parts = criteria.map(({ name, weight, best, worst }) => {
    const share = (option[name] - worst) / (best - worst); // 1 at the best limit, 0 at the worst
    return { weight, goodness: Math.min(1, Math.max(0, share)) };
  });
  const toBest = Math.hypot(...parts.map(({ weight, goodness }) => weight * (1 - goodness)));
  const toWorst = Math.hypot(...parts.map(({ weight, goodness }) => weight * goodness));
  return toWorst / (toBest + toWorst);
}
