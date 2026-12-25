// The places where the visitor stands. "shift" moves the door to the right of the text,
// as a part of the window's width. The light is painted from far, lock, open and inside. The
// other places are close enough to one of these to use its picture.
import { Matrix4, PerspectiveCamera } from 'three';

export const LENS = 32;

export const VIEWS = {
  far: { position: [-2.2, -0.5, 14.4], target: [0, 0, 0], shift: 0.2156 },
  key: { position: [0, 0, 14.5], target: [0, 0, 0], shift: 0.2062 },
  lock: { position: [-5.6, 1.9, 10.8], target: [0, 0, 0.7], shift: 0.25 },
  open: { position: [0, 0, 13.4], target: [0, 0, 0], shift: 0.1638 },
  inside: { position: [0, 0.12, 3.4], target: [0, 0.12, -6], shift: 0.17 },
  rings: { position: [-1.4, 0.5, 13], target: [0, 0, 0], shift: 0.2156 },
  times: { position: [1.6, 0.9, 13.4], target: [0, 0.2, 0], shift: 0.2156 },
  sun: { position: [-0.6, 0.4, 17.2], target: [0, 0.55, 0], shift: 0.2156 },
  chain: { position: [1.4, -0.8, 14.6], target: [0, 0, 0], shift: 0.2156 },
};

// The painted pictures show a little more than the window, so nothing is missing
// when the visitor moves.
export const PICTURE = { width: 1600, height: 900, margin: 1.16 };

// The brightest light that the small picture of the studio can store.
export const BRIGHTEST = 32;

/** The camera that a picture of the light is painted with. */
export function pictureCamera({ position, target, shift }) {
  const { width, height, margin } = PICTURE;
  const camera = new PerspectiveCamera(LENS, width / height, 0.1, 80);
  camera.position.set(...position);
  camera.lookAt(...target);
  const extraWidth = width * (margin - 1);
  const extraHeight = height * (margin - 1);
  camera.setViewOffset(
    width, height,
    -shift * width - extraWidth / 2, -extraHeight / 2,
    width + extraWidth, height + extraHeight,
  );
  camera.updateMatrixWorld();
  return camera;
}

/** Tells which dot of the picture belongs to which place on the door. */
export function pictureMatrix(view) {
  const camera = pictureCamera(view);
  return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}
