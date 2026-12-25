// The light painter. It draws the vault with real lamps, reflections and glow, which is too
// slow for a moving page, and turns the result into pictures. The page lays these pictures
// on the same shapes, so it looks the same but is easy to show.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { COLOURS, DAY, GOLD_BAR, SILVER_BAR } from '../src/home/colours.js';
import { BOLTS_IN, HINGE, OPEN_ANGLE, vaultParts } from '../src/home/shapes.js';
import { BRIGHTEST, PICTURE, pictureCamera, VIEWS } from '../src/home/views.js';

// The pictures and what each one shows. An open door needs less light, because the room is lit too.
const DOOR = ['leaf', 'plug', 'back', 'bolts'];
const PICTURES = {
  front: { view: VIEWS.far, shows: ['wall', ...DOOR], lamp: 400, studio: 0.52, glow: 0.2 },
  lock: { view: VIEWS.lock, shows: ['wall', ...DOOR], lamp: 280, studio: 0.52, glow: 0.2 },
  open: { view: VIEWS.open, shows: ['wall', 'room'], lamp: 168, studio: 0.39, glow: 0.08 },
  door: { view: VIEWS.open, shows: DOOR, lamp: 168, studio: 0.39, glow: 0.08, isOpen: true },
  inside: { view: VIEWS.inside, shows: ['wall', 'room'], lamp: 168, studio: 0.39, glow: 0.08 },
};
const SHARPNESS = 1.4; // picture dots for one dot of a normal screen
const POLY_HAVEN = 'https://dl.polyhaven.org/file/ph-assets';
const LAMP = new THREE.Vector3(-6, 7.5, 12);
const EDGE_LAMP = new THREE.Vector3(6.4, -2.2, 5.2);

// ---- Drawing surfaces -------------------------------------------------------------------

const width = PICTURE.width * PICTURE.margin;
const height = PICTURE.height * PICTURE.margin;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(SHARPNESS);
renderer.setSize(width, height);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLOURS.black);

// ---- Pictures of real materials, from Poly Haven (free to use, CC0) -------------------------

async function photo(name, kind, repeat) {
  const url = `${POLY_HAVEN}/Textures/jpg/1k/${name}/${name}_${kind}_1k.jpg`;
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 8;
  if (kind === 'diff') texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const [studio, wallColour, wallRough, wallBumps, floorColour, floorRough, floorBumps, plateRough, plateBumps] =
  await Promise.all([
    new HDRLoader().loadAsync(`${POLY_HAVEN}/HDRIs/hdr/1k/studio_small_09_1k.hdr`),
    photo('concrete_wall_008', 'diff', 0.16), photo('concrete_wall_008', 'rough', 0.16), photo('concrete_wall_008', 'nor_gl', 0.16),
    photo('concrete_floor_02', 'diff', 6), photo('concrete_floor_02', 'rough', 6), photo('concrete_floor_02', 'nor_gl', 6),
    photo('metal_plate_02', 'rough', 2), photo('metal_plate_02', 'nor_gl', 2),
  ]);
studio.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = studio;

// ---- Drawn textures ---------------------------------------------------------------------

function drawn(w, h, draw, isColour = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  if (isColour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

const between = (value, low, high) => Math.min(high, Math.max(low, value));

/** The colour at a place from 0 to 1 in a list of [place, colour]. */
function colourAt(list, place) {
  const at = between(place, 0, 1);
  const next = Math.max(1, list.findIndex(([p]) => p >= at));
  const [fromPlace, from] = list[next - 1];
  const [toPlace, to] = list[next];
  const part = between((at - fromPlace) / (toPlace - fromPlace), 0, 1);
  return [1, 3, 5].map((i) => {
    const a = parseInt(from.slice(i, i + 2), 16);
    return a + (parseInt(to.slice(i, i + 2), 16) - a) * part;
  });
}

// Soft random clouds, so that the metal does not look like plastic.
const random = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (f) => f * f * (3 - 2 * f);
function noise(x, y, wrap) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const fx = smooth(x - column);
  const fy = smooth(y - row);
  const at = (a, b) => random(((a % wrap) + wrap) % wrap, b);
  return (at(column, row) * (1 - fx) + at(column + 1, row) * fx) * (1 - fy) +
    (at(column, row + 1) * (1 - fx) + at(column + 1, row + 1) * fx) * fy;
}
const cloud = (u, v, n, m) =>
  noise(u * n, v * m, n) * 0.5 + noise(u * n * 2, v * m * 2 + 7, n * 2) * 0.27 +
  noise(u * n * 4, v * m * 4 + 19, n * 4) * 0.15 + noise(u * n * 9, v * m * 9 + 31, n * 9) * 0.08 - 0.5;

// The outer ring: gold at noon, copper at sunrise and sunset, silver at night.
function dayMetal() {
  const w = 1536;
  const h = 256;
  const age = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const day = (((0.5 - u) % 1) + 1) % 1; // 0 and 1 are noon
      const sun = smooth(0.5 + 0.5 * Math.cos(day * Math.PI * 2));
      age[y * w + x] = 1 - sun + cloud(u, 1 - y / h, 20, 2) * 0.05;
    }
  }
  const fill = (colour) => (pen) => {
    const image = pen.createImageData(w, h);
    age.forEach((t, i) => image.data.set([...colour(t), 255], i * 4));
    pen.putImageData(image, 0, 0);
  };
  const map = drawn(w, h, fill((t) => colourAt(DAY, t)));
  const surface = drawn(w, h, fill((t) => {
    const old = between((t - 0.5) / 0.16, 0, 1);
    return [0, 255 * (0.27 + 0.05 * old), 255 * (1 - 0.18 * old)];
  }), false);
  return new THREE.MeshStandardMaterial({
    map, metalness: 1, roughness: 1, metalnessMap: surface, roughnessMap: surface,
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22, side: THREE.DoubleSide,
  });
}

// Fine circles, as on a turned piece of steel.
const brushed = drawn(1024, 1024, (pen) => {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  pen.fillStyle = '#8c8c8c';
  pen.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 3000; i += 1) {
    const shade = chance() < 0.5 ? 0 : 255;
    pen.strokeStyle = `rgba(${shade},${shade},${shade},${chance() * 0.12})`;
    pen.lineWidth = chance() * 1.8;
    pen.beginPath();
    pen.arc(512, 512, chance() * 512, 0, Math.PI * 2);
    pen.stroke();
  }
}, false);

// ---- Materials --------------------------------------------------------------------------

const metal = (options) => new THREE.MeshStandardMaterial({ metalness: 1, ...options });
const glowing = (colour, power) =>
  new THREE.MeshStandardMaterial({ color: 0x000000, emissive: colour, emissiveIntensity: power, roughness: 0.5, envMapIntensity: 0.25 });
const light = (colour, power = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power) });

function bar(bands, roughness, power) {
  const map = drawn(512, 32, (pen) => {
    const gradient = pen.createLinearGradient(0, 0, 512, 0);
    for (const [place, colour] of bands) gradient.addColorStop(place, colour);
    pen.fillStyle = gradient;
    pen.fillRect(0, 0, 512, 32);
  });
  return new THREE.MeshPhysicalMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: power,
    metalness: 1, roughness, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.2,
  });
}

const SKINS = {
  concrete: new THREE.MeshStandardMaterial({ map: wallColour, roughnessMap: wallRough, normalMap: wallBumps, color: 0x3d444b, envMapIntensity: 0.5 }),
  floor: new THREE.MeshStandardMaterial({ map: floorColour, roughnessMap: floorRough, normalMap: floorBumps, color: 0x383e44, roughness: 0.7, metalness: 0.15 }),
  frame: dayMetal(),
  rim: metal({ color: 0xc6d2d9, roughness: 0.28 }),
  steel: metal({ color: 0x98a4ab, roughness: 0.6, roughnessMap: brushed, bumpMap: brushed, bumpScale: 0.5 }),
  side: metal({ color: 0x9aabb5, roughness: 0.3 }),
  dark: metal({ color: 0x15191c, roughness: 0.42 }),
  empty: metal({ color: 0x414a4f, roughness: 0.5, metalness: 0.85 }),
  taken: bar(SILVER_BAR, 0.16, 0.62),
  yours: bar(GOLD_BAR, 0.2, 0.74),
  hole: light(0x000000),
  line: glowing(0xffe2b0, 1.3),
  lamp: glowing(0xfff4e2, 1.25),
  plate: metal({ color: 0xc3cdd2, roughness: 0.75, roughnessMap: plateRough, normalMap: plateBumps }),
  end: metal({ color: 0xaeb9bf, roughness: 0.55, metalness: 0.7 }),
  doorway: metal({ color: 0x9aabb5, roughness: 0.42 }),
  locker: metal({ color: 0x98a4ab, roughness: 0.4 }),
  'silver light': light(COLOURS.silver, 1.5),
  'gold light': light(COLOURS.gold),
  'no light': light(0x363d41),
};

const vault = new THREE.Group();
const door = new THREE.Group(); // turns around the hinge
for (const { place, skin, geometry } of vaultParts()) {
  const mesh = new THREE.Mesh(geometry, SKINS[skin]);
  mesh.castShadow = mesh.receiveShadow = true;
  if (skin === 'end') mesh.receiveShadow = false;
  mesh.userData.place = place;
  if (DOOR.includes(place)) {
    mesh.position.x = -HINGE;
    door.add(mesh);
  } else {
    vault.add(mesh);
  }
}
door.position.x = HINGE;
scene.add(vault, door);

// ---- Lamps ------------------------------------------------------------------------------

const lamp = new THREE.SpotLight(0xf4f7ff, 400, 40, 0.62, 0.7, 2);
lamp.position.copy(LAMP);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
lamp.shadow.bias = -0.0004;
lamp.shadow.normalBias = 0.03;
const edgeLamp = new THREE.PointLight(0xcfe2ec, 46, 26, 2);
edgeLamp.position.copy(EDGE_LAMP);
const warmLamp = new THREE.PointLight(0xffdca6, 4, 9, 2);
warmLamp.position.set(-0.6, -1, 3.2);
scene.add(lamp, lamp.target, edgeLamp, warmLamp);

const roomLamps = [-2.2, -4.6].map((z) => {
  const roomLamp = new THREE.PointLight(0xffe6c4, 11, 9, 1.6);
  roomLamp.position.set(0, 1.5, z);
  scene.add(roomLamp);
  return roomLamp;
});

// ---- Painting ---------------------------------------------------------------------------

const camera = new THREE.PerspectiveCamera();
const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
const glow = new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.5, 0.98);
composer.setPixelRatio(SHARPNESS);
composer.setSize(width, height);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(glow);
composer.addPass(new OutputPass());
glow.setSize(width * 1.25, height * 1.25); // the glow keeps its size when the picture gets sharper

/** A small blurred copy, for the moment when the key is in front. */
function soften(canvas) {
  const small = document.createElement('canvas');
  small.width = 960;
  small.height = 540;
  const pen = small.getContext('2d');
  pen.fillStyle = COLOURS.black;
  pen.fillRect(0, 0, 960, 540);
  pen.filter = 'blur(2.6px)';
  pen.drawImage(canvas, 0, 0, 960, 540);
  return small.toDataURL('image/webp', 0.9);
}

window.paint = (name) => {
  const settings = PICTURES[name];
  for (const mesh of [...vault.children, ...door.children]) {
    const { place } = mesh.userData;
    mesh.visible = settings.shows.includes(place);
    if (place === 'bolts') mesh.scale.setScalar(settings.isOpen ? BOLTS_IN : 1);
  }
  door.rotation.y = settings.isOpen ? OPEN_ANGLE : 0;
  for (const roomLamp of roomLamps) roomLamp.visible = settings.shows.includes('room');
  lamp.intensity = settings.lamp;
  scene.environmentIntensity = settings.studio;
  glow.strength = settings.glow;
  camera.copy(pictureCamera(settings.view));
  composer.render();
  composer.render();
  const files = { [`${name}.webp`]: renderer.domElement.toDataURL('image/webp', 0.93) };
  if (name === 'front') files['front-soft.webp'] = soften(renderer.domElement);
  return files;
};

/**
 * A small picture of the studio with its lamps, for the few parts that really move,
 * such as the key. Brightness is stored as a cube root, so 8 bits are enough.
 */
window.paintStudio = () => {
  const w = 512;
  const h = 256;
  const { data, width: fullWidth } = studio.image;
  const step = fullWidth / w;
  const lamps = [[LAMP, 0xf4f7ff, 23], [EDGE_LAMP, 0xcfe2ec, 9]].map(([place, colour, power]) => ({
    direction: place.clone().normalize(), colour: new THREE.Color(colour).toArray(), power,
  }));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext('2d');
  const image = pen.createImageData(w, h);
  const direction = new THREE.Vector3();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const round = ((x + 0.5) / w - 0.5) * Math.PI * 2;
      const up = (0.5 - (y + 0.5) / h) * Math.PI;
      direction.set(Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round));
      for (let c = 0; c < 3; c += 1) {
        let sum = 0;
        for (let j = 0; j < step; j += 1) {
          for (let i = 0; i < step; i += 1) {
            sum += THREE.DataUtils.fromHalfFloat(data[((y * step + j) * fullWidth + x * step + i) * 4 + c]);
          }
        }
        let value = sum / (step * step);
        for (const { direction: to, colour, power } of lamps) {
          const degrees = THREE.MathUtils.radToDeg(direction.angleTo(to));
          value += power * colour[c] * (1 - THREE.MathUtils.smoothstep(degrees, 9, 14));
        }
        image.data[(y * w + x) * 4 + c] = Math.round(255 * Math.cbrt(Math.min(1, value / BRIGHTEST)));
      }
      image.data[(y * w + x) * 4 + 3] = 255;
    }
  }
  pen.putImageData(image, 0, 0);
  return { 'studio.webp': canvas.toDataURL('image/webp', 0.95) };
};

window.ready = true;
