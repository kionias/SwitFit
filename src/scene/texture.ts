import type { MeshStandardMaterial } from 'three'

const COMMON = /* glsl */ `
  varying vec3 vSpot;
  float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`
/** Each gives `h` (0..1 height) and `tone` (brightness) from the point `p`; `depth` is how far the relief sticks out. */
const KINDS = {
  /** Needle-felted wool: clumps with fine curls, and a soft light edge. */
  felt: { depth: 0.05, body: 'float n = noise3(p); float c = noise3(p * 4.3 + n * 5.0); h = n * 0.5 + c * 0.5; tone = 0.74 + n * 0.3 + c * 0.22;', fuzz: 0.45 },
  /** Short wool, seen mostly from afar. */
  lawn: { depth: 0.012, body: 'float n = noise3(p); float c = noise3(p * 3.7 + n * 3.0); h = n * 0.4 + c * 0.6; tone = 0.8 + n * 0.22 + c * 0.16;', fuzz: 0 },
  /** Boards running along z. */
  wood: { depth: 0.012, body: 'float g = noise3(p * vec3(9.0, 9.0, 0.55)); float f = noise3(p * vec3(34.0, 34.0, 1.6)); h = g * 0.4 + f * 0.6; tone = 0.66 + g * 0.36 + f * 0.26;', fuzz: 0 },
  /** Columns of knitted V stitches around the body. */
  knit: { depth: 0.006, body: 'float a = atan(p.x, p.z) * 9.0; float v = abs(fract(a) - 0.5); h = (1.0 - v * 1.4) * (0.6 + 0.4 * sin(p.y * 6.2832 * 1.6 + v * 6.0)); tone = 0.74 + h * 0.38;', fuzz: 0.3 },
  plaster: { depth: 0.016, body: 'float n = noise3(p); float c = noise3(p * 5.0); h = n * 0.6 + c * 0.4; tone = 0.92 + n * 0.1 + c * 0.05;', fuzz: 0 },
}

/** Gives a material a handmade surface computed from the shape itself, so merged models need no image files or UVs. */
export function textured<T extends MeshStandardMaterial>(material: T, kind: keyof typeof KINDS, scale: number): T {
  const { depth, body, fuzz } = KINDS[kind]
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float h = 0.5; float tone = 1.0;
        // Far away the pattern is finer than a pixel and would only flicker.
        float near = 1.0 - smoothstep(0.25, 0.9, length(fwidth(vSpot)) * ${scale.toFixed(1)});
        { vec3 p = vSpot * ${kind === 'knit' ? `vec3(1.0, ${scale.toFixed(1)}, 1.0)` : scale.toFixed(1)}; ${body} }
        diffuseColor.rgb *= mix(1.0, tone, near);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1) * faceDirection;
          float lift = h * near * ${depth.toFixed(4)};
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(lift) * r1 + dFdy(lift) * r2));
        }
        ${fuzz ? `totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5) * ${fuzz.toFixed(2)};` : ''}`)
  }
  material.customProgramCacheKey = () => `${kind}${scale}`
  return material
}
