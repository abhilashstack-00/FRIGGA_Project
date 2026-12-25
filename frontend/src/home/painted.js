// A material that only shows the painted pictures. The page does not calculate any lamps,
// shadows or glow for it, and that is what makes the door quick to draw.
import { ImageBitmapLoader, ShaderMaterial, Texture } from 'three';

const loader = new ImageBitmapLoader().setOptions({
  imageOrientation: 'flipY',
  colorSpaceConversion: 'none',
});

export async function loadPicture(name) {
  const texture = new Texture(await loader.loadAsync(`/light/${name}.webp`));
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * pictures: a list of { picture, matrix }. The matrix tells which dot of the picture belongs
 *           to which place on the shape. The first picture is the ground: it shows wherever
 *           the others do not.
 * shared:   uniforms for all parts together: the light at the mouse (torch), which size of the
 *           pictures fits the window (level), and one ring that stays bright while the rest of
 *           the vault gets darker (focus: inner radius, outer radius, how much darker, and
 *           how much the wall around the door turns black).
 */
export function createPainted(pictures, shared) {
  const each = (write) => pictures.map((_, i) => write(i)).join('\n');
  const uniforms = { ...shared };
  pictures.forEach(({ picture, matrix }, i) => {
    uniforms[`picture${i}`] = { value: picture };
    uniforms[`matrix${i}`] = { value: matrix };
    if (i > 0) uniforms[`share${i}`] = { value: 0 };
  });

  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 place;
      ${each((i) => `uniform mat4 matrix${i}; varying vec4 at${i};`)}
      void main() {
        ${each((i) => `at${i} = matrix${i} * vec4(position, 1.0);`)}
        vec4 world = modelMatrix * vec4(position, 1.0);
        place = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      const vec3 BLACK = vec3(0.0392); // the black of the page
      uniform vec3 torch;
      uniform float level;
      uniform vec4 focus;
      varying vec3 place;
      ${each((i) => `uniform sampler2D picture${i}; varying vec4 at${i};`)}
      ${each((i) => (i > 0 ? `uniform float share${i};` : ''))}

      // The colour, and how much of it counts: a picture fades out at its edges.
      vec4 look(sampler2D picture, vec4 at) {
        vec2 uv = at.xy / at.w * 0.5 + 0.5;
        vec2 edge = smoothstep(0.0, 0.05, uv) * smoothstep(0.0, 0.05, 1.0 - uv);
        return vec4(textureLod(picture, uv, level).rgb, edge.x * edge.y);
      }

      void main() {
        vec3 colour = vec3(0.0);
        float rest = 1.0;
        vec4 seen;
        ${each((i) => (i > 0 ? `if (share${i} > 0.0) {
          seen = look(picture${i}, at${i});
          seen.a *= share${i};
          colour += seen.a * seen.rgb;
          rest -= seen.a;
        }` : ''))}
        if (rest > 0.004) {
          seen = look(picture0, at0);
          colour += rest * mix(BLACK, seen.rgb, seen.a);
        }
        // The light at the mouse. Bright places gain less, so they never turn plain white.
        vec2 away = place.xy - torch.xy;
        colour += torch.z * exp(-0.4 * dot(away, away)) * colour * (1.0 - colour);
        float radius = length(place.xy);
        float bright = smoothstep(focus.x - 0.05, focus.x + 0.05, radius)
          - smoothstep(focus.y - 0.05, focus.y + 0.05, radius);
        colour *= 1.0 - focus.z * (1.0 - bright);
        // The wall and the floor turn black. The frame and the hinges stand out from the wall, so they stay.
        float isWall = 1.0 - step(0.25, place.z) * step(-4.2, place.y);
        colour = mix(colour, BLACK, focus.w * isWall * smoothstep(4.1, 4.9, radius));
        gl_FragColor = vec4(colour, 1.0);
      }`,
  });

  /** How much of the second and later pictures is visible, from 0 to 1. */
  material.show = (...shares) => shares.forEach((share, i) => {
    uniforms[`share${i + 1}`].value = share;
  });
  return material;
}
