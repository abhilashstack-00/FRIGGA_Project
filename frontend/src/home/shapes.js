// Every part of the vault, described once. The light painter and the page both build the
// door from this file, so the painted light always fits the shapes.
import {
  BoxGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path,
  PlaneGeometry, RingGeometry, Shape, ShapeGeometry, TorusGeometry, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOOKINGS, SERVERS } from './day.js';

const TURN = Math.PI * 2;
const HALF_HOUR = TURN / 48;

export const HINGE = 3.6; // the door turns around this line, right of its middle
export const OPEN_ANGLE = 1.47; // how far the door swings, in radians
export const BOLTS_IN = 0.91; // the bolts shrink towards the middle to unlock
export const BOLT_TIME = 0.08; // the first part of the opening, when they do that
const RING_FRONT = 0.455; // how far the rings stand out
export const BOLT_COUNT = 28; // on the frame around the door
export const BOLT_RADIUS = 3.76;
export const BOARD = { width: 5.15, height: 1.904, y: 0.12, z: -6.02 };

/** The door is a 24-hour clock with noon at the top. */
export const angleAt = (halfHour) => -Math.PI / 2 - halfHour * HALF_HOUR;

const disc = (radius, height, sides = 128) =>
  new CylinderGeometry(radius, radius, height, sides).rotateX(Math.PI / 2);

/** Spins an outline of [radius, depth] points, from the outside in, around the middle of the door. */
const turned = (outline) =>
  new LatheGeometry(outline.map(([r, z]) => new Vector2(r, z)), 160).rotateX(Math.PI / 2);

/** A round bar that points from the middle of the door outwards. */
const spoke = (thickness, length, radius, angle, z) =>
  new CylinderGeometry(thickness, thickness, length, 24)
    .rotateZ(angle - Math.PI / 2)
    .translate(Math.cos(angle) * radius, Math.sin(angle) * radius, z);

/** A curved bar on a ring, from one time to another. */
export function slab({ radius, start, length, width = 0.35, depth = 0.13, gap = 0.02, bevelSegments = 2 }) {
  const from = angleAt(start + length) + gap;
  const to = angleAt(start) - gap;
  const inner = radius - width / 2;
  const shape = new Shape();
  shape.absarc(0, 0, radius + width / 2, from, to, false);
  shape.absarc(0, 0, inner, to, from, true);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments,
    curveSegments: Math.max(3, Math.ceil((to - from) / 0.03)),
  });

  // Lay the light and dark bands along the time, not across it.
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    let past = (Math.atan2(y, x) - from) % TURN;
    if (past < -0.2) past += TURN;
    const along = 1 - past / (to - from);
    uv.setXY(i, Math.min(1, Math.max(0, along)), (Math.hypot(x, y) - inner) / width);
  }
  return geometry.translate(0, 0, RING_FRONT);
}

/** A thin flat frame around some half hours on a ring. */
export function outline({ radius, start, length, line = 0.036 }) {
  const loop = (inset) => {
    const from = angleAt(start + length) + inset / radius;
    const to = angleAt(start) - inset / radius;
    const path = new Path();
    path.absarc(0, 0, radius + 0.21 - inset, from, to, false);
    path.absarc(0, 0, radius - 0.21 + inset, to, from, true);
    path.closePath();
    return path;
  };
  const shape = new Shape(loop(0).getPoints(24));
  shape.holes.push(loop(line));
  return new ShapeGeometry(shape, 24).translate(0, 0, RING_FRONT + 0.18);
}

/**
 * All parts, already at their place in the closed vault.
 * place: 'wall' never moves, 'leaf' is the front of the door, 'back' is its edge and back,
 *        'bolts' slide out of the edge, 'plug' turns with the key, 'room' is behind the door.
 * skin:  which material the painter gives it.
 *
 * Small round edges only matter for the painter, because they catch the light.
 * With isPainted they are left out, and the page has less to draw.
 */
export function vaultParts({ isPainted = false } = {}) {
  const parts = [];
  const round = isPainted ? 1 : 3;
  const bevelSegments = isPainted ? 1 : 2;
  const tube = (radius, thickness, sides) => new TorusGeometry(radius, thickness, isPainted ? 6 : 12, sides);
  const put = (place, skin, geometry, x = 0, y = 0, z = 0) =>
    parts.push({ place, skin, geometry: geometry.translate(x, y, z) });
  const around = (count, make) => {
    for (let i = 0; i < count; i += 1) make((i / count) * TURN);
  };

  // The wall with its round hole, the floor and the frame.
  const wall = new Shape([[-30, -9], [30, -9], [30, 16], [-30, 16]].map((p) => new Vector2(...p)));
  wall.holes.push(new Path().absarc(0, 0, 3.9, 0, TURN));
  put('wall', 'concrete', new ShapeGeometry(wall, 96), 0, 0, 0.2);
  put('wall', 'floor', new PlaneGeometry(60, 30).rotateX(-Math.PI / 2), 0, -4.3, 15);
  put('wall', 'frame', turned([[4.12, 0.1], [4.08, 0.5], [3.98, 0.62], [3.5, 0.62], [3.42, 0.5], [3.42, -0.9]]));
  around(BOLT_COUNT, (a) =>
    put('wall', 'rim', disc(0.075, 0.09, 6), Math.cos(a) * BOLT_RADIUS, Math.sin(a) * BOLT_RADIUS, 0.64));
  put('wall', 'line', tube(3.4, 0.024, 200), 0, 0, 0.56);
  for (const y of [-1.5, 1.5]) {
    put('wall', 'rim', new CylinderGeometry(0.27, 0.27, 1.05, 40), 3.95, y, 0.86);
    put('leaf', 'dark', new RoundedBoxGeometry(1, 0.62, 0.3, round, 0.08), HINGE - 0.15, y, 0.72);
  }

  // The front of the door.
  put('leaf', 'steel', new CircleGeometry(3.3, 160), 0, 0, 0.45);
  around(24, (a) => put('leaf', 'rim', disc(0.07, 0.1, 6), Math.cos(a) * 3.09, Math.sin(a) * 3.09, 0.5));

  // One ring per server, with a small box for every half hour.
  for (const { radius } of SERVERS) {
    put('leaf', 'dark', new RingGeometry(radius - 0.225, radius + 0.225, 160), 0, 0, RING_FRONT + 0.004);
    put('leaf', 'rim', tube(radius + 0.24, 0.016, 160), 0, 0, 0.47);
    for (let start = 0; start < 48; start += 1) {
      put('leaf', 'empty', slab({ radius, start, length: 1, width: 0.34, depth: 0.07, gap: 0.022, bevelSegments }));
    }
  }
  for (const { server, start, length, who } of BOOKINGS) {
    const skin = who === 'You' ? 'yours' : 'taken';
    put('leaf', skin, slab({ radius: SERVERS[server].radius, start, length, bevelSegments }));
  }

  // The lock. Its middle part, the plug, turns with the key.
  put('leaf', 'steel', turned([[0.92, 0.45], [0.92, 0.74], [0.86, 0.82], [0.66, 0.84], [0.62, 0.78], [0, 0.78]]));
  around(52, (a) => put('leaf', 'rim',
    (isPainted ? new BoxGeometry(0.06, 0.045, 0.26) : new RoundedBoxGeometry(0.06, 0.045, 0.26, 2, 0.012)).rotateZ(a),
    Math.cos(a) * 0.935, Math.sin(a) * 0.935, 0.6));
  put('plug', 'rim', disc(0.58, 0.08), 0, 0, 0.81);
  put('plug', 'hole', new CircleGeometry(0.125, 40), 0, 0, 0.853);
  put('plug', 'hole', new PlaneGeometry(0.15, 0.555), 0, -0.2775, 0.853);

  // The edge and the back of the door. They can only be seen when it opens.
  put('back', 'side', new CylinderGeometry(3.3, 3.3, 0.9, 128, 1, true).rotateX(Math.PI / 2));
  put('back', 'steel', new CircleGeometry(3.3, 96).rotateY(Math.PI), 0, 0, -0.45);
  around(16, (a) => {
    put('bolts', 'rim', spoke(0.15, 0.62, 3.36, a, 0));
    put('back', 'rim', spoke(0.075, 2.1, 2, a, -0.53));
  });
  put('back', 'steel', disc(1, 0.34), 0, 0, -0.56);
  put('back', 'rim', tube(2.3, 0.07, 128), 0, 0, -0.56);
  put('back', 'line', tube(1, 0.03, 96), 0, 0, -0.72);

  // The room behind the door: lockers left and right, and the board at the end.
  const sides = [
    [5.4, 5.6, -2.85, 0, 0, Math.PI / 2], [5.4, 5.6, 2.85, 0, 0, -Math.PI / 2],
    [5.7, 5.4, 0, -2.35, -Math.PI / 2, 0], [5.7, 5.4, 0, 2.6, Math.PI / 2, 0],
  ];
  for (const [w, h, x, y, rx, ry] of sides) {
    put('room', 'plate', new PlaneGeometry(w, h).rotateX(rx).rotateY(ry), x, y, -3.6);
  }
  put('room', 'end', new PlaneGeometry(5.8, 5.2), 0, 0.1, -6.2);
  put('room', 'dark', new RoundedBoxGeometry(5.35, 2.2, 0.12, round, 0.05), 0, BOARD.y, -6.1);
  const doorway = new Shape().absarc(0, 0, 3.43, 0, TURN);
  doorway.holes.push(new Path([[-2.5, -2.1], [-2.5, 2.3], [2.5, 2.3], [2.5, -2.1]].map((p) => new Vector2(...p))));
  put('room', 'doorway', new ExtrudeGeometry(doorway, { depth: 0.2, bevelEnabled: false, curveSegments: 96 }), 0, 0, -0.95);
  // The page leaves the room out while the door is shut. This ring is what you see through the gap.
  if (isPainted) put('wall', 'doorway', new RingGeometry(3.25, 3.43, 96), 0, 0, -0.76);
  for (const [w, h, x, y] of [[5, 0.035, 0, 2.3], [5, 0.035, 0, -2.1], [0.035, 4.4, -2.5, 0.1], [0.035, 4.4, 2.5, 0.1]]) {
    put('room', 'line', new BoxGeometry(w, h, 0.03), x, y, -0.74);
  }
  for (const x of [-2.5, 2.5]) {
    put('room', 'line', new BoxGeometry(0.05, 0.05, 5.2), x, -2.3, -3.55);
    put('room', 'lamp', new BoxGeometry(0.12, 0.04, 5.2), x * 0.6, 2.56, -3.55);
  }
  let seed = 11;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row += 1) {
      for (let column = 0; column < 5; column += 1) {
        const y = -1.9 + row * 0.72;
        const z = -1.55 - column;
        const light = chance();
        put('room', 'locker', new RoundedBoxGeometry(0.1, 0.62, 0.92, round, 0.03), side * 2.8, y, z);
        put('room', light < 0.3 ? 'silver light' : light < 0.52 ? 'gold light' : 'no light',
          new BoxGeometry(0.03, 0.05, 0.3), side * 2.735, y + 0.17, z);
      }
    }
  }
  return parts;
}
