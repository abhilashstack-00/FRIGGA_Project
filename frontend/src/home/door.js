// The vault as the visitor sees it: the door, the key and the room behind the door.
// "pose" holds everything that moves by itself, such as the key in the lock. The walk changes it
// and then calls draw() with the stop where the visitor is.
import {
  Box3, CanvasTexture, Color, DataTexture, DataUtils, Euler, EquirectangularReflectionMapping, Group,
  HalfFloatType, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster, RGBAFormat, Scene,
  SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBoard } from './board.js';
import { COLOURS } from './colours.js';
import { COUNT, FIRST, SERVERS } from './day.js';
import { createKey, NECK, TIP, TOOTH_WIDTH, toothAt } from './key.js';
import { createLights } from './lights.js';
import { limit, mix, smooth } from './numbers.js';
import { createPainted, loadPicture } from './painted.js';
import { BOARD, BOLT_COUNT, BOLT_RADIUS, BOLT_TIME, BOLTS_IN, HINGE, OPEN_ANGLE, vaultParts } from './shapes.js';
import { STOPS } from './stops.js';
import { BRIGHTEST, LENS, PICTURE, pictureMatrix, VIEWS } from './views.js';

const SHARPEST = 1.5; // more dots per centimetre than this cost time and are hard to see
const MOST_DOTS = 8.3e6; // for the fine picture that is drawn when nothing moves
const HALF_HOUR = Math.PI / 24;
const FACE = 0.86; // the front of the lock
const KEY_SIZE = 0.82;

/** The light of the studio, which the key and other small moving parts reflect. */
async function loadStudio(renderer) {
  const file = await fetch('/light/studio.webp');
  const image = await createImageBitmap(await file.blob(), { colorSpaceConversion: 'none' });
  const { width, height } = image;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const dots = pen.getImageData(0, 0, width, height).data;
  const light = new Uint16Array(width * height * 4).fill(DataUtils.toHalfFloat(1));
  for (let i = 0; i < width * height; i += 1) {
    const row = height - 1 - Math.floor(i / width);
    const to = (row * width + (i % width)) * 4;
    for (let c = 0; c < 3; c += 1) {
      light[to + c] = DataUtils.toHalfFloat(BRIGHTEST * (dots[i * 4 + c] / 255) ** 3);
    }
  }
  const picture = new DataTexture(light, width, height, RGBAFormat, HalfFloatType);
  picture.mapping = EquirectangularReflectionMapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearFilter;
  picture.needsUpdate = true;
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromEquirectangular(picture);
  picture.dispose();
  generator.dispose();
  return texture;
}

export async function createDoor(canvas) {
  // Without a graphics chip every picture would take seconds. Then this fails, and the page
  // shows its still pictures.
  const renderer = new WebGLRenderer({
    canvas, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
  });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  scene.background = new Color(COLOURS.black);
  const camera = new PerspectiveCamera(LENS, 1, 0.1, 80);

  const [front, soft, lock, open, back, inside, studio] = await Promise.all([
    ...['front', 'front-soft', 'lock', 'open', 'door', 'inside'].map(loadPicture),
    loadStudio(renderer),
  ]);
  scene.environment = studio;
  scene.environmentIntensity = 0.62;

  // ---- The painted parts ------------------------------------------------------------------

  const shared = { torch: { value: new Vector3() }, focus: { value: new Vector4() }, level: { value: 0 } };
  const swung = new Matrix4().makeTranslation(HINGE, 0, 0)
    .multiply(new Matrix4().makeRotationY(OPEN_ANGLE))
    .multiply(new Matrix4().makeTranslation(-HINGE, 0, 0));
  const atDoor = pictureMatrix(VIEWS.open).multiply(swung);
  const atFar = pictureMatrix(VIEWS.far);
  const fromFar = { picture: front, matrix: atFar };
  const fromFarSoft = { picture: soft, matrix: atFar };
  const fromLock = { picture: lock, matrix: pictureMatrix(VIEWS.lock) };
  const fromOpen = { picture: open, matrix: pictureMatrix(VIEWS.open) };
  const skins = {
    wall: createPainted([fromFar, fromFarSoft, fromLock, fromOpen], shared),
    leaf: createPainted([fromFar, fromFarSoft, fromLock], shared),
    back: createPainted([{ picture: back, matrix: atDoor }, fromFar, fromFarSoft, fromLock], shared),
    bolts: createPainted([
      { picture: back, matrix: atDoor.clone().scale(new Vector3(BOLTS_IN, BOLTS_IN, BOLTS_IN)) },
      fromFar, fromFarSoft, fromLock,
    ], shared),
    room: createPainted([fromOpen, { picture: inside, matrix: pictureMatrix(VIEWS.inside) }], shared),
  };
  skins.plug = skins.leaf;

  const shapes = {};
  for (const { place, geometry } of vaultParts({ isPainted: true })) {
    geometry.deleteAttribute('normal');
    geometry.deleteAttribute('uv');
    if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
    (shapes[place] ??= []).push(geometry);
  }
  const parts = Object.fromEntries(
    Object.entries(shapes).map(([place, list]) => [place, new Mesh(mergeGeometries(list), skins[place])]),
  );

  const hinge = new Group();
  hinge.position.x = HINGE;
  const leaf = new Group();
  leaf.position.x = -HINGE;
  hinge.add(leaf);
  leaf.add(parts.leaf, parts.plug, parts.back, parts.bolts);
  scene.add(parts.wall, parts.room, hinge);

  const board = createBoard();
  const boardPicture = new CanvasTexture(board.canvas);
  boardPicture.colorSpace = SRGBColorSpace;
  boardPicture.anisotropy = 8;
  const boardSheet = new Mesh(
    new PlaneGeometry(BOARD.width, BOARD.height),
    new MeshBasicMaterial({ map: boardPicture, toneMapped: false }),
  );
  boardSheet.position.set(0, BOARD.y, BOARD.z);
  parts.room.add(boardSheet);

  // ---- The parts that change ----------------------------------------------------------------

  const lights = createLights();
  leaf.add(lights.onDoor);
  scene.add(lights.onWall);

  const { key, shaftPart, setTooth } = createKey();
  key.scale.setScalar(KEY_SIZE);
  leaf.add(key);

  const pose = {
    lookX: 0, lookY: 0, // the mouse, from -1 to 1
    carryX: 0, carryY: 0, carried: 0, // the key while the visitor drags it
    teeth: Array(COUNT).fill(0),
    insert: 0, turn: 0, red: 0, // the visitor's key in the lock
    booked: 0, open: 0, // what happens when it fits
    guard: { insert: 0, turn: 0, red: 0, teeth: Array(COUNT).fill(0) }, // the key of a deployment
    ring: SERVERS[0].radius, // the ring that the text talks about
    found: 0, // the slot finder's times: 1 when they have reached their place
    checked: 0, rest: 0.35, // the log entries that are checked, and the light of the others
  };
  // What the lights show besides that: an hour of the usage page, and a log entry somebody changed.
  const chosen = { hour: undefined, changed: undefined };
  let conflicts = [];
  let size = { width: 1, height: 1, isWide: true, zoom: 1, boardZoom: 1 };

  // ---- Where the key goes -------------------------------------------------------------------

  const turnTo = (x, y, z, order) => new Quaternion().setFromEuler(new Euler(x, y, z, order));
  const KEY_AWAY = { place: new Vector3(3, -5.4, 7.6), turn: turnTo(1.2, -0.5, -1.1) };
  const KEY_SHOWN = { place: new Vector3(0.18, 0.1, 7.2), turn: turnTo(0.28, 0.34, -0.2) };
  const KEY_CARRIED = { place: new Vector3(0, 0, 4.6), turn: turnTo(0, Math.PI / 2 - 0.25, 0, 'ZYX') };
  const KEY_READY = { place: new Vector3(0, 0, FACE + (TIP + 0.3) * KEY_SIZE), turn: turnTo(0, Math.PI / 2, 0, 'ZYX') };
  const IN_LOCK = FACE + NECK * KEY_SIZE;
  const KEY_BOX = new Box3(new Vector3(-2.35, -0.75, -0.3), new Vector3(1.95, 0.66, 0.3));
  const FORWARD = new Vector3(0, 0, 1);

  /** How far the key gets in, from 0 to 1, when one of its teeth is refused. */
  function stopsAt(box) {
    const z = FACE + (toothAt(box) + TOOTH_WIDTH / 2) * KEY_SIZE;
    return (KEY_READY.place.z - z) / (KEY_READY.place.z - IN_LOCK);
  }

  const spot = new Vector3();
  const spin = new Quaternion();

  function placeKey(stop) {
    const isGuard = stop.guard > 0;
    const { insert, turn, teeth, red } = isGuard ? pose.guard : pose;
    const inHand = 1 - stop.away;
    key.visible = inHand > 0;
    key.position.copy(KEY_SHOWN.place).add(spot.set(pose.carryX, pose.carryY, 0));
    key.position.lerp(KEY_CARRIED.place, pose.carried);
    key.quaternion.slerpQuaternions(KEY_SHOWN.turn, KEY_CARRIED.turn, pose.carried);
    spot.copy(KEY_READY.place);
    if (stop.atLock === 1) spot.z = mix(KEY_READY.place.z, IN_LOCK, insert * inHand);
    key.position.lerp(spot, stop.atLock);
    key.quaternion.slerp(KEY_READY.turn, stop.atLock);
    key.position.lerp(KEY_AWAY.place, stop.away);
    key.quaternion.slerp(KEY_AWAY.turn, stop.away);
    spin.setFromAxisAngle(FORWARD, (-turn * inHand * Math.PI) / 2);
    key.quaternion.premultiply(spin);
    shaftPart.visible = insert < 0.995 || inHand < 1; // it is inside the door now
    parts.plug.quaternion.copy(spin);
    teeth.forEach((height, box) => {
      const halfHour = FIRST + box;
      const isBlocked = !isGuard && red > 0.5 &&
        conflicts.some(({ start, length }) => halfHour >= start && halfHour < start + length);
      setTooth(box, height, isBlocked);
    });
  }

  function placeCamera({ view, inside: isInside }) {
    const reach = mix(0.55, 0.2, isInside);
    const [x, y, z] = view.position;
    camera.position.set(x + pose.lookX * reach, y + pose.lookY * reach * 0.6, z);
    camera.lookAt(...view.target);
    camera.zoom = mix(size.zoom, size.boardZoom, isInside);
    camera.setViewOffset(
      size.width, size.height,
      size.isWide ? -view.shift * size.width : 0, size.isWide ? 0 : 0.2 * size.height,
      size.width, size.height,
    );
    camera.updateMatrixWorld();
  }

  /**
   * Smooth edges cost more than half of the drawing time. So a moving picture is drawn without
   * them, and once everything stands still one picture is drawn with four times as many dots.
   */
  function setSharpness(isStill) {
    const normal = Math.min(window.devicePixelRatio, SHARPEST);
    const fine = Math.min(2, Math.sqrt(MOST_DOTS / (size.width * size.height * normal ** 2)));
    const sharpness = normal * (isStill ? Math.max(1, fine) : 1);
    if (renderer.getPixelRatio() !== sharpness) renderer.setPixelRatio(sharpness);
    const shown = PICTURE.margin * size.height * camera.zoom * sharpness;
    shared.level.value = Math.max(0, Math.log2(front.image.height / shown) - 0.5);
  }

  function draw(stop, isStill = false) {
    setSharpness(isStill);
    const { near } = stop;
    const softShare = stop.soft * (1 - pose.carried);
    const roomLight = smooth(stop.open / 0.45);
    skins.wall.show(softShare, near * (1 - roomLight), near * roomLight);
    skins.leaf.show(softShare, near);
    for (const skin of [skins.back, skins.bolts]) {
      if (stop.open === 0) skin.show(1 - near - softShare, softShare, near);
      else skin.show(0, 0, 0);
    }
    skins.room.show(stop.inside);
    shared.focus.value.set(
      mix(stop.inner, pose.ring - 0.24, stop.ring), mix(stop.outer, pose.ring + 0.24, stop.ring), stop.dim, stop.night,
    );

    hinge.rotation.y = limit((stop.open - BOLT_TIME) / (1 - BOLT_TIME)) * OPEN_ANGLE;
    parts.room.visible = stop.open > 0;
    parts.bolts.scale.setScalar(mix(1, BOLTS_IN, limit(stop.open / BOLT_TIME)));
    placeKey(stop);
    placeCamera(stop);
    lights.show(stop, pose, chosen);
    renderer.render(scene, camera);
  }

  /** Draws every part once, so that the graphics chip has prepared all of them before the start. */
  function warmUp() {
    scene.traverse((part) => {
      part.visible = true;
      part.frustumCulled = false; // or the key would be left out, which is still beside the window
    });
    renderer.render(scene, camera);
    draw(STOPS.door);
  }

  // ---- What the walk can ask ------------------------------------------------------------------

  const ray = new Raycaster();
  const aim = (x, y) => {
    ray.setFromCamera(new Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera);
    return ray.ray;
  };
  /** The place under the mouse, on a flat sheet at depth z. */
  const placeUnder = (x, y, z) => {
    const { origin, direction } = aim(x, y);
    const far = (z - origin.z) / direction.z;
    return { x: origin.x + direction.x * far, y: origin.y + direction.y * far };
  };
  /** The same place as on a clock: how far from the middle, and at which half hour. */
  const clockUnder = (x, y, z) => {
    const place = placeUnder(x, y, z);
    const passed = (-Math.PI / 2 - Math.atan2(place.y, place.x)) / HALF_HOUR;
    return { radius: Math.hypot(place.x, place.y), halfHour: ((passed % 48) + 48) % 48 };
  };

  return {
    pose,
    chosen,
    draw,
    warmUp,
    torch: shared.torch.value,
    stopsAt,
    placeUnder,
    setTimes: lights.setTimes,

    setPlan(plan, newConflicts) {
      conflicts = newConflicts;
      lights.setPlan(plan, conflicts);
    },

    /** Draws the board again, with the visitor's new booking if there is one. */
    showBoard(newBooking) {
      board.draw(newBooking);
      boardPicture.needsUpdate = true;
    },

    resize() {
      const { clientWidth: width, clientHeight: height } = canvas;
      const ratio = width / height;
      const isWide = ratio > 1.25;
      // In a tall window the door stands above the text, so it has to be smaller.
      const boardZoom = isWide ? Math.min(1, ratio / 1.6) : ratio * 0.96;
      size = { width, height, isWide, boardZoom, zoom: isWide ? boardZoom : Math.min(boardZoom, 0.66) };
      camera.aspect = ratio;
      renderer.setSize(width, height, false);
    },

    /** The server and the half hour under the mouse while the door is shut. */
    slotUnder(x, y) {
      const { radius, halfHour } = clockUnder(x, y, 0.55);
      const server = SERVERS.findIndex((one) => Math.abs(one.radius - radius) < 0.2);
      return server === -1 ? undefined : { server, halfHour: Math.floor(halfHour) };
    },

    /** The hour of the day under the mouse, around the door. */
    hourUnder(x, y) {
      const { radius, halfHour } = clockUnder(x, y, 0.3);
      return radius > 3.4 && radius < 5.6 ? Math.floor(halfHour / 2) : undefined;
    },

    /** The log entry under the mouse: a bolt on the frame of the door. */
    entryUnder(x, y) {
      const { radius, halfHour } = clockUnder(x, y, 0.68);
      // The entries start at the top, which is noon.
      const entry = Math.round((((halfHour + 24) % 48) / 48) * BOLT_COUNT) % BOLT_COUNT;
      return Math.abs(radius - BOLT_RADIUS) < 0.3 ? entry : undefined;
    },

    isOnKey(x, y) {
      const local = aim(x, y).clone().applyMatrix4(key.matrixWorld.clone().invert());
      return key.visible && local.intersectsBox(KEY_BOX);
    },

    /** Where the keyhole is in the window. */
    lockOnScreen() {
      const { x, y } = spot.set(0, 0, FACE).project(camera);
      return { x: ((x + 1) / 2) * size.width, y: ((1 - y) / 2) * size.height };
    },

    /** Gives the memory of the graphics chip back. */
    remove() {
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
