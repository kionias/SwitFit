import { Color, ShaderMaterial, Vector3 } from 'three'
import { LANES, POOL, trackX } from '../../shared/motion'

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const waves = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  vec2 ripple(vec2 p) {
    return vec2(
      sin(p.y * 1.7 + uTime * 0.9) + 0.6 * sin(p.x * 2.9 + p.y * 1.3 - uTime * 1.3),
      sin(p.x * 1.9 - uTime * 0.8) + 0.6 * sin(p.y * 3.1 - p.x * 1.1 + uTime * 1.1)
    );
  }
`

/** Pool bottom: tiles, lane lines, and moving light. */
export const floorMaterial = new ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uTile: { value: new Color('#7fdce0') },
    uGrout: { value: new Color('#5cc4cd') },
    uLine: { value: new Color('#1f5f86') },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform vec3 uTile, uGrout, uLine;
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
      vec2 p = vWorld.xz + ripple(vWorld.xz) * 0.045;
      vec2 cell = abs(fract(p * 2.0) - 0.5);
      float grout = smoothstep(0.455, 0.49, max(cell.x, cell.y));
      vec3 color = mix(uTile, uGrout, grout * 0.6);
      float fromCentre = abs(mod(p.x + ${POOL.halfWidth.toFixed(1)}, ${((POOL.halfWidth * 2) / LANES).toFixed(1)}) - ${(trackX(0, 2) + POOL.halfWidth).toFixed(2)});
      float line = step(fromCentre, 0.13) * step(2.0, p.y) * step(p.y, 23.0);
      float ends = step(fromCentre, 0.5) * (step(abs(p.y - 2.0), 0.13) + step(abs(p.y - 23.0), 0.13));
      color = mix(color, uLine, clamp(line + ends, 0.0, 1.0) * 0.75);
      color += caustic(vWorld.xz) * vec3(0.55, 0.6, 0.5);
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
})

/** Water surface: tint, sky reflection at low angles, and sun sparkle. */
export const surfaceMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: floorMaterial.uniforms.uTime,
    uTint: { value: new Color('#2fb9c8') },
    uSky: { value: new Color('#fff1dc') },
    uSun: { value: new Vector3(-0.62, 0.55, 0.56).normalize() },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform vec3 uTint, uSky, uSun;
    ${waves}
    void main() {
      vec2 slope = ripple(vWorld.xz * 1.6) * 0.035 + ripple(vWorld.zx * 4.1) * 0.02;
      vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
      vec3 view = normalize(cameraPosition - vWorld);
      float fresnel = pow(1.0 - max(dot(view, normal), 0.0), 3.0);
      float sparkle = pow(max(dot(reflect(-uSun, normal), view), 0.0), 700.0);
      vec3 color = mix(uTint, uSky, clamp(fresnel * 1.3, 0.0, 1.0)) + sparkle * 0.6;
      gl_FragColor = vec4(color, clamp(0.30 + fresnel * 0.55 + sparkle * 0.6, 0.0, 0.92));
      #include <colorspace_fragment>
    }
  `,
})
