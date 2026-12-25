// The key. Each of the ten boxes in the time strip has its own place on the shaft,
// and a chosen half hour stands there as a tooth.
import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLOURS } from './colours.js';
import { COUNT } from './day.js';

const HEIGHTS = [0.4, 0.58, 0.34, 0.5, 0.6, 0.42, 0.56, 0.36, 0.6, 0.46];

/** The place of a tooth along the shaft. The key points to the right. */
export const toothAt = (box) => -0.6 + box * 0.245;
export const TOOTH_WIDTH = 0.2;
export const TIP = 1.92;
export const NECK = -0.74; // everything right of this goes into the lock

export function gradient(bands, isUpright = false) {
  const canvas = document.createElement('canvas');
  canvas.width = isUpright ? 8 : 256;
  canvas.height = isUpright ? 256 : 8;
  const pen = canvas.getContext('2d');
  const fill = pen.createLinearGradient(0, 0, isUpright ? 0 : 256, isUpright ? 256 : 0);
  for (const [place, colour] of bands) fill.addColorStop(place, colour);
  pen.fillStyle = fill;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const shine = (map, power) => ({
  map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: power, metalness: 1,
});

export function createKey() {
  const key = new Group();
  const shaftPart = new Group(); // the part that disappears in the lock
  key.add(shaftPart);

  const steel = new MeshStandardMaterial({ color: 0xd6e1e6, metalness: 1, roughness: 0.22 });
  const heated = new MeshStandardMaterial({
    roughness: 0.26,
    ...shine(gradient([
      [0, '#ffc75e'], [0.36, '#ffc75e'], [0.44, '#fbb23c'], [0.5, '#ee9440'], [0.57, '#cc6c3a'],
      [0.64, '#b8653f'], [0.7, '#a9836f'], [0.77, '#b3bdc3'], [1, '#f0f5f8'],
    ], true), 0.22),
  });
  const gold = new MeshStandardMaterial({
    roughness: 0.2,
    envMapIntensity: 1.7,
    ...shine(gradient([[0, '#ffe3a0'], [0.2, '#ffd06a'], [0.6, '#f4b340'], [1, '#e0962a']], true), 0.62),
  });
  const red = new MeshStandardMaterial({
    roughness: 0.5,
    ...shine(gradient([[0, '#ff5200'], [0.5, '#f44400'], [1, '#e03400']], true), 0.62),
  });
  const label = (colour) =>
    new MeshStandardMaterial({ color: 0x000000, emissive: colour, roughness: 0.5, envMapIntensity: 0.25 });

  const add = (parent, geometry, material, x = 0, y = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, 0);
    parent.add(mesh);
    return mesh;
  };
  const rod = (radius, length) => new CylinderGeometry(radius, radius, length, 40).rotateZ(Math.PI / 2);

  add(key, new TorusGeometry(0.52, 0.125, 24, 90), steel, -1.68).scale.z = 0.72;
  add(key, new RoundedBoxGeometry(0.36, 0.17, 0.1, 3, 0.02), label(COLOURS.silver), -1.76, 0.12);
  add(key, new RoundedBoxGeometry(0.36, 0.17, 0.1, 3, 0.02), label(COLOURS.gold), -1.6, -0.12);
  add(key, rod(0.2, 0.15), steel, -1);
  add(key, rod(0.165, 0.09), steel, -0.8);

  // The gradient runs up the cylinder, so it is turned the other way round before use.
  add(shaftPart, new CylinderGeometry(0.115, 0.115, 2.9, 40).rotateZ(-Math.PI / 2), heated, 0.38);
  add(shaftPart, rod(0.15, 0.09), steel, 1.86);

  const teeth = HEIGHTS.slice(0, COUNT).map((height, box) => {
    const geometry = new RoundedBoxGeometry(TOOTH_WIDTH, height, 0.13, 3, 0.02).translate(0, -height / 2, 0);
    const tooth = add(shaftPart, geometry, gold, toothAt(box), -0.08);
    tooth.visible = false;
    return tooth;
  });

  return {
    key,
    shaftPart,
    /** size: from 0 (no tooth) to 1. */
    setTooth(box, size, isBlocked) {
      teeth[box].visible = size > 0.01;
      teeth[box].scale.y = size;
      teeth[box].material = isBlocked ? red : gold;
    },
  };
}
