// The booking board at the end of the room. It uses the same bookings as the door,
// so the visitor finds the time that they have just chosen on it.
import { COLOURS, GOLD_BAR, SILVER_BAR } from './colours.js';
import { bookingAt, BOOKINGS, hourText, NOW, SERVERS, statusText } from './day.js';

const SIZE = { width: 1400, height: 517.6 };
const SHARPNESS = 1.5;
const NAMES = 372; // width of the column with the server names
const HEADER = 65;
const ROW = 113;
const HALF_HOUR = 56;
const START = 19; // the first half hour on the board, 9:30 am
const LINES = '#272c2f';
const COPPER = [[0, '#98482a'], [0.5, '#b05832'], [1, '#98482a']];

export function createBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE.width * SHARPNESS;
  canvas.height = Math.round(SIZE.height * SHARPNESS);
  const pen = canvas.getContext('2d');
  pen.scale(SHARPNESS, SHARPNESS);

  const box = (colour, x, y, w, h) => {
    pen.fillStyle = colour;
    pen.fillRect(x, y, w, h);
  };
  const metal = (bands, x, y, w, h) => {
    const fill = pen.createLinearGradient(x, 0, x + w, 0);
    for (const [place, colour] of bands) fill.addColorStop(place, colour);
    box(fill, x, y, w, h);
  };
  const write = (text, x, y, colour, { size = 22, weight = 450, isWide = false } = {}) => {
    pen.font = `${weight} ${size}px "Archivo Variable", sans-serif`;
    pen.fontStretch = isWide ? 'expanded' : 'normal';
    pen.fillStyle = colour;
    pen.fillText(text, x, y);
  };
  const xAt = (halfHour) => NAMES + (halfHour - START) * HALF_HOUR;

  /** Draws the board again, with the visitor's new booking if there is one. */
  function draw(newBooking) {
    const bookings = newBooking ? [...BOOKINGS, newBooking] : BOOKINGS;
    box(COLOURS.black, 0, 0, SIZE.width, SIZE.height);

    metal(GOLD_BAR, 62, 16, 76, 32);
    write('Yours', 72, 39, COLOURS.black, { weight: 650 });
    metal(SILVER_BAR, 148, 16, 79, 32);
    write('Taken', 158, 39, COLOURS.black, { weight: 650 });
    box(COLOURS.white, 236, 16, 4, 32);
    write('Now', 250, 39, COLOURS.white, { weight: 650 });
    for (let halfHour = START + 1; xAt(halfHour) < SIZE.width - 40; halfHour += 2) {
      write(hourText(halfHour), xAt(halfHour) + 6, 37, COLOURS.white);
    }

    const rows = SERVERS.map(({ name }, server) => ({ name, server })).sort((a, b) => a.name.localeCompare(b.name));
    rows.forEach(({ name, server }, row) => {
      const top = HEADER + row * ROW;
      const isBusy = bookingAt(server, NOW) !== undefined;
      if (isBusy) metal(COPPER, 0, top, NAMES, ROW);
      write(name, 62, top + 48, COLOURS.white, { size: 28, weight: 700, isWide: true });
      write(statusText(server, bookings), 62, top + 84, COLOURS.white);

      for (let halfHour = START; xAt(halfHour) < SIZE.width; halfHour += 1) {
        box(halfHour + 1 <= NOW ? '#1a1d1f' : '#363d41', xAt(halfHour) + 4, top + ROW - 13, HALF_HOUR - 4, 12);
        if (halfHour > START && (halfHour - START) % 2 === 1) box(LINES, xAt(halfHour), top, 1.5, ROW);
      }
      for (const { server: owner, start, length, who, what } of bookings) {
        if (owner !== server || start + length <= START || xAt(start) > SIZE.width) continue;
        const x = Math.max(NAMES, xAt(start)) + 4;
        const w = xAt(start + length) - x;
        metal(who === 'You' ? GOLD_BAR : SILVER_BAR, x, top + 9, w, ROW - 10);
        for (let i = 1; i < length; i += 1) box(COLOURS.black, xAt(start + i) - 1, top + ROW - 13, 4, 12);
        pen.save();
        pen.beginPath();
        pen.rect(x, top, w - 8, ROW);
        pen.clip();
        write(who, x + 10, top + 49, COLOURS.black, { size: 23, weight: 700 });
        write(what, x + 10, top + 77, COLOURS.black);
        pen.restore();
      }
      box(LINES, 0, top - 1, SIZE.width, 2);
    });
    box(LINES, NAMES - 1, 0, 2, SIZE.height);
    box(COLOURS.black, xAt(NOW) - 3.5, HEADER, 9, SIZE.height);
    box(COLOURS.white, xAt(NOW) - 1, HEADER, 4, SIZE.height);
  }

  return { canvas, draw };
}
