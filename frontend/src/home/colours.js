// The Envault colours. One colour, one job. The pages have the same ones in styles.css.
export const COLOURS = {
  black: '#0a0a0a', // the page behind everything
  silver: '#bfccd3', // time that someone else has, the door, small text
  copper: '#ae5530', // a server that is in use right now
  gold: '#f6bd45', // your time, your key, the main button
  white: '#fff6e6', // the time now, headings
  red: '#ff5b30', // stopped: that time is taken
};

// Metal looks polished when light and dark bands follow each other.
// Each entry is [place from 0 to 1, colour].
export const SILVER_BAR = [
  [0, '#93a0a8'], [0.24, '#eef4f7'], [0.5, '#b7c4cb'], [0.76, '#f8fbfc'], [1, '#9ba8b0'],
];
export const GOLD_BAR = [
  [0, '#eda32c'], [0.28, '#ffd471'], [0.52, '#f6b73d'], [0.78, '#ffde8c'], [1, '#eda32c'],
];
export const RED_BAR = [
  [0, '#f0491f'], [0.5, '#ff5b30'], [1, '#ff6b42'],
];

// The outer ring shows the day: gold at noon, copper at sunrise and sunset, silver at night.
export const DAY = [
  [0, '#ffc75e'], [0.18, '#fbb23c'], [0.3, '#ee9440'], [0.42, '#cc6c3a'],
  [0.58, '#b8653f'], [0.68, '#a9836f'], [0.78, '#b3bdc3'], [1, '#f0f5f8'],
];
