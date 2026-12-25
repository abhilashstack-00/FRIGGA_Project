// Everything on the vault that changes while the visitor watches: the time now, the light around
// the keyhole, the bars of the bookings, and the lights of the stops that explain the project.
// The rest of the vault is painted.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLOURS, GOLD_BAR, RED_BAR } from './colours.js';
import { BOOKINGS, HOURS_USED, NOW, SERVERS } from './day.js';
import { gradient } from './key.js';
import { limit, mix, smooth } from './numbers.js';
import { angleAt, BOLT_COUNT, BOLT_RADIUS, outline, slab } from './shapes.js';

const GOLD_LIGHT = new Color('#ffc95c');
const RED_LIGHT = new Color(COLOURS.red);
const SILVER_LIGHT = new Color(COLOURS.silver);
const GOLD = new Color(COLOURS.gold);
const GOLD_GLOW = new Color('#ff9a2e'); // on gold metal, a glow with less orange looks yellow

const MOST_USED = Math.max(...HOURS_USED);
const RAY_START = 4.3; // just outside the frame of the door
const RAY_LENGTH = 1.05;

const bright = (options) => new MeshBasicMaterial({ toneMapped: false, transparent: true, ...options });
/** A light that is added to the picture. Black adds nothing, so it is the same as "off". */
const added = (options) => bright({ blending: AdditiveBlending, depthWrite: false, ...options });

/** A soft white copy of a drawing, for the glow around a light. */
function softPicture(size, blur, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const texture = new CanvasTexture(canvas);
  texture.redraw = (...details) => {
    const pen = canvas.getContext('2d');
    pen.clearRect(0, 0, size, size);
    pen.shadowColor = '#fff';
    pen.shadowBlur = blur;
    pen.shadowOffsetX = size * 2; // only the shadow lands inside the canvas
    pen.lineCap = 'round';
    draw(pen, -size * 2, ...details);
    texture.needsUpdate = true;
  };
  texture.redraw();
  return texture;
}

function glow(picture, width, height, z, colour = 0xffffff) {
  const mesh = new Mesh(new PlaneGeometry(width, height), added({ map: picture, color: colour }));
  mesh.position.z = z;
  return mesh;
}

/** The glow along one or more times on the rings. */
const ringGlow = (z, colour) => {
  const picture = softPicture(512, 46, (pen, x, times = []) => {
    pen.lineCap = 'butt';
    pen.lineWidth = 26;
    for (const { server, start, length } of times) {
      pen.beginPath();
      pen.arc(x + 256, 256, SERVERS[server].radius * 77.6, -angleAt(start), -angleAt(start + length));
      pen.stroke();
    }
  });
  return { mesh: glow(picture, 6.6, 6.6, z, colour), redraw: picture.redraw };
};

const barOf = ({ server, start, length }, size) => slab({ radius: SERVERS[server].radius, start, length, ...size });

export function createLights() {
  const onDoor = new Group(); // turns with the door
  const onWall = new Group();

  // ---- The time now ----------------------------------------------------------------------

  const hand = new Mesh(new BoxGeometry(0.035, 1.95, 0.03).translate(0, 1.9, 0), bright());
  const handGlow = glow(softPicture(256, 26, (pen, x) => pen.fillRect(x + 124, 40, 8, 176)), 0.9, 2.9, 0.02, 0xffe9c8);
  handGlow.position.y = 1.9;
  handGlow.material.opacity = 0.75;
  const needle = new Group();
  needle.rotation.z = angleAt(NOW) - Math.PI / 2;
  needle.position.z = 0.68;
  needle.add(hand, handGlow);

  // ---- The light around the keyhole: gold, or red when a key is refused ----------------------

  const halo = new Mesh(new TorusGeometry(0.66, 0.026, 10, 90), bright());
  halo.position.z = 0.85;
  const haloGlow = glow(softPicture(256, 24, (pen, x) => {
    pen.lineWidth = 7;
    pen.beginPath();
    pen.arc(x + 128, 128, 77, 0, Math.PI * 2);
    pen.stroke();
  }), 2.2, 2.2, 0.87);

  // ---- The time that the visitor chose ---------------------------------------------------------

  // A thin frame first, and a full gold bar once it is booked.
  const chosen = new Mesh(undefined, bright({ color: COLOURS.gold }));
  const booked = new Mesh(undefined, new MeshStandardMaterial({
    map: gradient(GOLD_BAR), emissiveMap: gradient(GOLD_BAR), emissive: 0xffffff, emissiveIntensity: 0.74,
    metalness: 1, roughness: 0.2,
  }));
  let plan;
  let bookedShown;

  // The bookings that are in the way.
  const WIDER = { width: 0.356, depth: 0.142 }; // covers the painted bar
  const blocked = new Mesh(undefined, bright({ map: gradient(RED_BAR) }));
  const blockedGlow = ringGlow(0.64, COLOURS.red);

  // ---- The deployment guard: the booking that somebody else's deployment runs into ---------------

  const guarded = new Mesh(barOf(BOOKINGS[0], WIDER), blocked.material.clone());
  const guardedGlow = ringGlow(0.64, COLOURS.red);
  guardedGlow.redraw([BOOKINGS[0]]);

  // ---- The slot finder: its three best times, each with its score ----------------------------------

  const times = [0, 1, 2].map((place) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 96 });
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const label = new Mesh(new PlaneGeometry(0.44, 0.33), bright({ map: texture }));
    const bar = new Mesh(undefined, place === 0 ? bright({ map: gradient(GOLD_BAR) }) : bright({ color: COLOURS.silver }));
    const group = new Group().add(bar, label);
    let isFound = false; // a full day has fewer than three free times
    return {
      group,
      set(time) {
        isFound = Boolean(time);
        if (!isFound) return;
        const { radius } = SERVERS[time.server];
        const middle = angleAt(time.start + time.length / 2);
        bar.geometry.dispose();
        bar.geometry = place === 0 ? barOf(time, WIDER) : outline({ ...time, radius });
        label.position.set(Math.cos(middle) * radius, Math.sin(middle) * radius, 0.66);
        // The boxes of the inner rings are narrower, so the number gets smaller there.
        label.scale.setScalar(Math.min(1, radius / 1.6));
        const pen = canvas.getContext('2d');
        pen.clearRect(0, 0, 128, 96);
        pen.font = '760 68px "Archivo Variable", sans-serif';
        pen.textAlign = 'center';
        pen.fillStyle = place === 0 ? COLOURS.black : COLOURS.white;
        pen.fillText(time.score, 64, 72);
        texture.needsUpdate = true;
      },
      // The times slide along their rings to their place, like the dial of a safe.
      show(power, arrived) {
        group.visible = isFound && power > 0;
        bar.material.opacity = label.material.opacity = power * smooth(arrived * 2);
        group.rotation.z = (1 - arrived) * (0.8 + place * 0.35);
      },
    };
  });
  const bestGlow = ringGlow(0.64, GOLD_GLOW);

  // ---- The usage page: a ray for every half hour, like a sun behind the door ------------------------

  const place = new Object3D();
  const rays = new InstancedMesh(new BoxGeometry(0.3, 1, 0.03).translate(0, 0.5, 0), bright(), 48);
  const rayGlow = new InstancedMesh(
    new PlaneGeometry(1, 1.25).translate(0, 0.5, 0),
    added({ map: softPicture(128, 16, (pen, x) => pen.fillRect(x + 50, 22, 28, 84)), opacity: 0.5 }),
    48,
  );
  function showRays(size, hour) {
    for (let half = 0; half < 48; half += 1) {
      const share = HOURS_USED[Math.floor(half / 2)] / MOST_USED;
      const angle = angleAt(half + 0.5);
      place.position.set(Math.cos(angle) * RAY_START, Math.sin(angle) * RAY_START, 0.3);
      place.rotation.z = angle - Math.PI / 2;
      place.scale.set(1, 0.03 + RAY_LENGTH * share * size, 1);
      place.updateMatrix();
      const colour = Math.floor(half / 2) === hour ? GOLD : SILVER_LIGHT;
      rays.setMatrixAt(half, place.matrix);
      rays.setColorAt(half, colour);
      place.scale.y *= share > 0.05 ? 1 : 0;
      place.updateMatrix();
      rayGlow.setMatrixAt(half, place.matrix);
      rayGlow.setColorAt(half, colour);
    }
    for (const mesh of [rays, rayGlow]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  // ---- The activity log: every bolt of the frame is one entry, linked to the one before ---------------

  const STEP = (Math.PI * 2) / BOLT_COUNT;
  const angleOf = (entry) => Math.PI / 2 - entry * STEP; // entry 0 is at the top, the others follow clockwise
  const cap = (radius, z) => new CylinderGeometry(radius, radius, 0.03, 6).rotateX(Math.PI / 2).translate(BOLT_RADIUS, 0, z);
  const boltPicture = softPicture(128, 18, (pen, x) => {
    pen.beginPath();
    pen.arc(x + 64, 64, 13, 0, Math.PI * 2);
    pen.fill();
  });
  const bolts = new InstancedMesh(cap(0.1, 0.7), bright(), BOLT_COUNT);
  const boltGlow = new InstancedMesh(
    new PlaneGeometry(0.95, 0.95).translate(BOLT_RADIUS, 0, 0.66), added({ map: boltPicture }), BOLT_COUNT,
  );
  // Each link leads to the entry before it, so the first entry has none.
  const links = new InstancedMesh(
    new TorusGeometry(BOLT_RADIUS, 0.024, 6, 8, STEP - 0.07).rotateZ(0.035).translate(0, 0, 0.66), bright(), BOLT_COUNT - 1,
  );
  place.position.set(0, 0, 0);
  place.scale.set(1, 1, 1);
  for (let entry = 0; entry < BOLT_COUNT; entry += 1) {
    place.rotation.z = angleOf(entry);
    place.updateMatrix();
    bolts.setMatrixAt(entry, place.matrix);
    boltGlow.setMatrixAt(entry, place.matrix);
    if (entry > 0) links.setMatrixAt(entry - 1, place.matrix);
  }
  // The entry that somebody changed, once the check has reached it.
  const brokenBolt = new Mesh(cap(0.16, 0.72), bright({ color: COLOURS.red }));
  const brokenGlow = glow(boltPicture, 2.2, 2.2, 0.66, COLOURS.red);
  brokenGlow.position.x = BOLT_RADIUS;
  // The glows come first, so that they lie around the bolts and not on them.
  boltGlow.renderOrder = brokenGlow.renderOrder = -1;
  const broken = new Group().add(brokenBolt, brokenGlow);

  const colour = new Color();
  function showChain(checked, rest, changed) {
    for (let entry = 0; entry < BOLT_COUNT; entry += 1) {
      const isChecked = limit(checked - entry);
      bolts.setColorAt(entry, colour.copy(GOLD).multiplyScalar(mix(rest, 1, isChecked)));
      if (entry > 0) links.setColorAt(entry - 1, entry === changed && isChecked ? RED_LIGHT : colour);
      boltGlow.setColorAt(entry, colour.copy(GOLD_GLOW).multiplyScalar(isChecked * 0.7));
    }
    for (const mesh of [bolts, links, boltGlow]) mesh.instanceColor.needsUpdate = true;
  }

  onDoor.add(
    needle, halo, haloGlow, chosen, booked, blocked, blockedGlow.mesh, guarded, guardedGlow.mesh,
    bestGlow.mesh, ...times.map(({ group }) => group),
  );
  onWall.add(rays, rayGlow, bolts, links, boltGlow, broken);

  return {
    onDoor,
    onWall,

    /** Marks the chosen time on its ring, and the bookings that are in the way. */
    setPlan(newPlan, conflicts) {
      plan = newPlan;
      bookedShown = undefined;
      chosen.geometry.dispose();
      chosen.geometry = outline({ ...plan, radius: SERVERS[plan.server].radius });
      if (!conflicts.length) return;
      blocked.geometry.dispose();
      blocked.geometry = mergeGeometries(conflicts.map((booking) => barOf(booking, WIDER)));
      blockedGlow.redraw(conflicts);
    },

    setTimes(list) {
      times.forEach(({ set }, i) => set(list[i]));
      bestGlow.redraw(list.slice(0, 1));
    },

    show(stop, pose, { hour, changed }) {
      // Thin bright lines would look sharp in front of a blurred door, so they step back a little.
      const strength = 1 - stop.soft * 0.45;
      const haloStrength = strength * (1 - stop.dim * 0.6 * (1 - stop.guard));
      const { red } = stop.guard > 0 ? pose.guard : pose;
      const isRed = red * (1 - stop.away);
      hand.material.color.set(COLOURS.white).multiplyScalar(strength);
      halo.material.color.lerpColors(GOLD_LIGHT, RED_LIGHT, isRed).multiplyScalar(haloStrength);
      haloGlow.material.color.copy(halo.material.color);
      haloGlow.material.opacity = 0.5 + 0.4 * Math.max(isRed, pose.carried);

      const blockedPower = pose.red * stop.plan;
      blocked.visible = blockedGlow.mesh.visible = blockedPower > 0;
      blocked.material.opacity = blockedPower;
      blockedGlow.mesh.material.opacity = blockedPower * 0.9;
      chosen.visible = stop.plan > 0 && pose.booked === 0;
      chosen.material.opacity = stop.plan;
      booked.visible = pose.booked > 0;
      if (booked.visible && bookedShown !== pose.booked) {
        bookedShown = pose.booked;
        booked.geometry.dispose();
        // It grows from a thin line, because a bar shorter than the gaps at its ends can't be drawn.
        booked.geometry = barOf({ ...plan, length: mix(0.4, plan.length, pose.booked) });
      }

      const guardedPower = pose.guard.red * stop.guard;
      guarded.visible = guardedGlow.mesh.visible = guardedPower > 0;
      guarded.material.opacity = guardedPower;
      guardedGlow.mesh.material.opacity = guardedPower * 0.9;

      for (const time of times) time.show(stop.finder, pose.found);
      bestGlow.mesh.visible = stop.finder > 0;
      bestGlow.mesh.material.opacity = 0.75 * stop.finder * smooth(pose.found * 2 - 1);

      rays.visible = rayGlow.visible = stop.usage > 0;
      if (rays.visible) {
        rays.material.opacity = stop.usage;
        rayGlow.material.opacity = 0.5 * stop.usage;
        showRays(smooth(stop.usage), hour);
      }

      bolts.visible = links.visible = boltGlow.visible = stop.log > 0;
      if (bolts.visible) {
        for (const mesh of [bolts, links, boltGlow]) mesh.material.opacity = stop.log;
        showChain(pose.checked, pose.rest, changed);
      }
      const brokenPower = changed === undefined ? 0 : stop.log * limit(pose.checked - changed);
      broken.visible = brokenPower > 0;
      if (broken.visible) broken.rotation.z = angleOf(changed);
      brokenBolt.material.opacity = brokenGlow.material.opacity = brokenPower;
    },
  };
}
