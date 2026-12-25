// The still pictures for phones and for browsers without 3D: the same door as on the page,
// drawn once at every stop, from a little further away, and cut to a square around its middle.
import '@fontsource-variable/archivo/wdth.css';
import { BOOKINGS, COUNT, SERVERS } from '../src/home/day.js';
import { createDoor } from '../src/home/door.js';
import { findTimes, WORK } from '../src/home/finder.js';
import { BOLT_COUNT } from '../src/home/shapes.js';
import { STOPS, UNLOCKED } from '../src/home/stops.js';

const SIDE = 900;
const FURTHER = 1.16; // so that the whole door fits in the square
const EXAMPLE_ENTRY = 16; // the same one as on the page, counted from 0
const teeth = (count) => Array.from({ length: COUNT }, (_, box) => (box < count ? 1 : 0));

await Promise.all(['700 28px', '450 22px', '760 68px'].map((size) => document.fonts.load(`${size} "Archivo Variable"`)));
const canvas = document.querySelector('canvas');
const door = await createDoor(canvas);
const { pose, chosen } = door;
door.resize();
door.showBoard();
door.warmUp();

// Each one prepares the door and returns the stop. Where the visitor's own time would show, the
// picture leaves it out, because it can't know that time.
const POSES = {
  door: () => STOPS.door,
  key: () => {
    pose.teeth = teeth(5);
    return STOPS.key;
  },
  taken: () => {
    Object.assign(pose, { insert: door.stopsAt(1), red: 1 });
    return { ...STOPS.lock, plan: 0 };
  },
  free: () => ({ ...UNLOCKED, open: 1, away: 1, plan: 0 }),
  board: () => STOPS.board,
  allowed: () => {
    Object.assign(pose.guard, { insert: 1, turn: 1, teeth: teeth(5) });
    return STOPS.guard;
  },
  stopped: () => {
    Object.assign(pose.guard, { insert: 0.2, turn: 0, red: 1, teeth: teeth(0) });
    return STOPS.guard;
  },
  usage: () => STOPS.usage,
  log: () => {
    pose.checked = BOLT_COUNT;
    return STOPS.log;
  },
  broken: () => {
    Object.assign(pose, { checked: EXAMPLE_ENTRY + 1, rest: 0.15 });
    chosen.changed = EXAMPLE_ENTRY;
    return STOPS.log;
  },
};
SERVERS.forEach(({ radius }, i) => {
  POSES[`ring-${i + 1}`] = () => {
    pose.ring = radius;
    return STOPS.how;
  };
});
WORK.forEach((work, i) => {
  POSES[`times-${i + 1}`] = () => {
    door.setTimes(findTimes(work, BOOKINGS));
    pose.found = 1;
    return STOPS.finder;
  };
});

const square = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
const pen = square.getContext('2d');
pen.imageSmoothingQuality = 'high';

/** Returns every still picture by its file name. */
window.drawStills = () => Object.fromEntries(Object.entries(POSES).map(([name, prepare]) => {
  const stop = prepare();
  const { view } = stop;
  const position = name === 'board' ? view.position : view.position.map((value) => value * FURTHER);
  door.draw({ ...stop, view: { ...view, position } }, true);
  const side = canvas.height;
  const middle = (0.5 + view.shift) * canvas.width;
  pen.drawImage(canvas, middle - side / 2, 0, side, side, 0, 0, SIDE, SIDE);
  return [`${name}.webp`, square.toDataURL('image/webp', 0.82)];
}));
window.ready = true;
