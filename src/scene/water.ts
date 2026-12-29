import { Color, ShaderMaterial, Vector3 } from 'three'
import { LANES, POOL, trackX } from '../../shared/motion'

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const waves = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  vec2 ripple(vec2 p) {
    return vec2(
      sin(p.y * 1.7 + uTime * 0.9) + 0.6 * sin(p.x * 2.9 + p.y * 1.3 - uTime * 1.3),
      sin(p.x * 1.9 - uTime * 0.8) + 0.6 * sin(p.y * 3.1 - p.x * 1.1 + uTime * 1.1)
    );
  }
`

/** Everything under water, floor and walls: tiles, lane lines, moving light, and depth. */
export const floorMaterial = new ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uTile: { value: new Color('#86e3e6') },
    uGrout: { value: new Color('#4fb8c6') },
    uLine: { value: new Color('#174f78') },
    uDeep: { value: new Color('#1c93b4') },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform vec3 uTile, uGrout, uLine, uDeep;
    ${waves}
    float caustic(vec2 p) {
      float sum = 0.0;
      for (int i = 0; i < 3; i++) {
        p += ripple(p * 1.1 + float(i) * 2.3) * 0.22;
        sum += abs(sin(p.x * 2.2) * cos(p.y * 2.0));
      }
      return pow(1.0 - sum / 3.0, 5.0);
    }
    void main() {
      float isFloor = step(0.5, abs(vNormalW.y));
      vec2 flatPos = mix(vec2(vWorld.x + vWorld.z, vWorld.y), vWorld.xz, isFloor);
      vec2 p = flatPos + ripple(flatPos) * 0.045;
      vec2 cell = abs(fract(p * 2.0) - 0.5);
      float grout = smoothstep(0.45, 0.49, max(cell.x, cell.y));
      // A little shading inside each tile makes it read as raised.
      float bevel = smoothstep(0.36, 0.45, max(cell.x, cell.y)) * (1.0 - grout);
      vec3 color = mix(uTile * (1.0 + bevel * 0.12), uGrout, grout * 0.7);
      float fromCentre = abs(mod(p.x + ${POOL.halfWidth.toFixed(1)}, ${((POOL.halfWidth * 2) / LANES).toFixed(1)}) - ${(trackX(0, 2) + POOL.halfWidth).toFixed(2)});
      float line = step(fromCentre, 0.13) * step(2.0, p.y) * step(p.y, 23.0);
      float ends = step(fromCentre, 0.5) * (step(abs(p.y - 2.0), 0.13) + step(abs(p.y - 23.0), 0.13));
      color = mix(color, uLine, clamp(line + ends, 0.0, 1.0) * 0.8 * isFloor);
      // Corners and depth fall into shade.
      vec2 toWall = vec2(${POOL.halfWidth.toFixed(1)} - abs(vWorld.x), min(vWorld.z, ${POOL.length.toFixed(1)} - vWorld.z));
      float corner = isFloor * (1.0 - smoothstep(0.0, 1.1, min(toWall.x, toWall.y)));
      float depth = smoothstep(0.0, 1.0, -vWorld.y / 1.5) * 0.3 + corner * 0.35;
      color = mix(color, uDeep, depth);
      color += caustic(flatPos) * vec3(0.5, 0.56, 0.48) * (1.0 - corner * 0.7);
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
})

/** Water surface: rolling highlights, a mirrored sky and window glow at low angles, and sun sparkle. */
export const surfaceMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: floorMaterial.uniforms.uTime,
    uTint: { value: new Color('#1fa9c0') },
    uSky: { value: new Color('#fff3df') },
    uZenith: { value: new Color('#9fdcf2') },
    uSun: { value: new Vector3(-0.68, 0.64, 0.36).normalize() },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform vec3 uTint, uSky, uZenith, uSun;
    ${waves}
    void main() {
      vec2 slope = ripple(vWorld.xz * 1.3) * 0.05 + ripple(vWorld.zx * 3.7 + 1.7) * 0.03;
      vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
      vec3 view = normalize(cameraPosition - vWorld);
      vec3 bounce = reflect(-view, normal);
      float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(view, normal), 0.0), 4.0);
      vec3 sky = mix(uSky, uZenith, smoothstep(0.05, 0.8, bounce.y));
      float sun = max(dot(bounce, uSun), 0.0);
      float sparkle = pow(sun, 1400.0) * 0.55 + pow(sun, 40.0) * 0.1;
      float relief = dot(normal, uSun) - uSun.y;
      vec3 color = mix(uTint, sky, clamp(fresnel * 1.2, 0.0, 1.0)) + relief * 1.6 + sparkle;
      gl_FragColor = vec4(color, clamp(0.26 + fresnel * 0.7 + abs(relief) * 1.2 + sparkle, 0.0, 0.94));
      #include <colorspace_fragment>
    }
  `,
})
