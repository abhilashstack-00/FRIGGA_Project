// What the vault looks like at each stop of the walk. Between two stops everything is mixed,
// so the place on the page alone decides what the visitor sees.
import { mix, smooth } from './numbers.js';
import { VIEWS } from './views.js';

const SHUT_DOOR = {
  view: VIEWS.far,
  near: 0, // 1: the light was painted from close by. 0: from far away
  soft: 0, // 1: the door is blurred, because the key is right in front of the visitor
  open: 0, // 1: the door is open
  inside: 0, // 1: the visitor stands in the room, in front of the board
  away: 1, // 1: the key is out of sight
  atLock: 1, // 1: the key belongs in front of the lock. 0: in front of the visitor
  plan: 0, // 1: the ring shows the time that the visitor chose
  dim: 0, // how dark the vault gets, except between "inner" and "outer"
  inner: 0,
  outer: 0,
  ring: 0, // 1: the server that the text talks about stays bright instead
  night: 0, // 1: the wall around the door is black
  finder: 0, // 1: the lights of the slot finder are on, and so on
  guard: 0,
  usage: 0,
  log: 0,
};

export const STOPS = {
  door: { ...SHUT_DOOR, atLock: 0 },
  key: { ...SHUT_DOOR, view: VIEWS.key, soft: 1, away: 0, atLock: 0 },
  lock: { ...SHUT_DOOR, view: VIEWS.lock, near: 1, away: 0, plan: 1 },
  board: { ...SHUT_DOOR, view: VIEWS.inside, near: 1, open: 1, inside: 1 },
  how: { ...SHUT_DOOR, view: VIEWS.rings, dim: 0.66, ring: 1 },
  finder: { ...SHUT_DOOR, view: VIEWS.times, dim: 0.35, finder: 1 },
  guard: { ...SHUT_DOOR, view: VIEWS.lock, near: 1, away: 0, dim: 0.5, outer: 0.95, guard: 1 },
  usage: { ...SHUT_DOOR, view: VIEWS.sun, dim: 0.6, inner: 3.45, outer: 4.2, night: 1, usage: 1 },
  log: { ...SHUT_DOOR, view: VIEWS.chain, dim: 0.62, log: 1 },
  end: { ...SHUT_DOOR, view: VIEWS.open, near: 1, open: 1 },
};

/** The stop at the lock once the key has fitted. */
export const UNLOCKED = { ...STOPS.lock, view: VIEWS.open };

const mixView = (a, b, part) => ({
  position: a.position.map((v, i) => mix(v, b.position[i], part)),
  target: a.target.map((v, i) => mix(v, b.target[i], part)),
  shift: mix(a.shift, b.shift, part),
});

export function mixStops(from, to, part) {
  const eased = smooth(part);
  const mixed = {};
  for (const name of Object.keys(from)) {
    mixed[name] = name === 'view' ? mixView(from.view, to.view, eased) : mix(from[name], to[name], eased);
  }
  // The key follows a moment after the visitor sets off, and the door only shuts behind a
  // visitor who has left the room.
  if (to.away < from.away) mixed.away = mix(from.away, to.away, smooth((part - 0.3) / 0.7));
  if (to.open < from.open) mixed.open = mix(from.open, to.open, smooth((part - 0.35) / 0.65));
  return mixed;
}
