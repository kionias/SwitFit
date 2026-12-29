import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { DepthTexture, HalfFloatType, type PerspectiveCamera, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { focus } from './kit'

/** Photographs the scene like a close-up of a miniature: sharp around me, softly blurred in front and behind. */
export function Lens() {
  const { gl, scene, camera, size, viewport } = useThree()
  const { target, material, quad } = useMemo(() => {
    const target = new WebGLRenderTarget(1, 1, { samples: 4, type: HalfFloatType, depthTexture: new DepthTexture(1, 1) })
    const material = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: target.texture }, tDepth: { value: target.depthTexture },
        uTexel: { value: new Vector2() }, uRange: { value: new Vector2() }, uFocus: { value: 10 }, uMax: { value: 6 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tColor, tDepth;
        uniform vec2 uTexel, uRange;
        uniform float uFocus, uMax;
        float away(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
        }
        // Blur radius in pixels: nothing within reach of the subject, then growing like a real lens.
        float blur(float z) { return clamp((abs(z - uFocus) - uFocus * 0.28) / z * 1.5, 0.0, 1.0) * uMax; }
        void main() {
          float z = away(vUv);
          float mine = blur(z);
          vec3 sum = texture2D(tColor, vUv).rgb;
          float total = 1.0;
          for (int i = 1; i <= 24; i++) {
            float r = sqrt(float(i) / 24.0) * uMax;
            float a = float(i) * 2.39996;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
            float other = away(uv);
            float reach = blur(other);
            // Sharp things must not smear over the blurred background behind them.
            if (other > z) reach = min(reach, mine);
            float w = smoothstep(r - 1.0, r + 1.0, reach);
            sum += texture2D(tColor, uv).rgb * w;
            total += w;
          }
          vec2 edge = vUv - 0.5;
          gl_FragColor = vec4(sum / total * (1.0 - dot(edge, edge) * 0.22), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { target, material, quad: new FullScreenQuad(material) }
  }, [])
  useEffect(() => () => {
    target.depthTexture?.dispose()
    target.dispose()
    material.dispose()
    quad.dispose()
  }, [target, material, quad])
  useEffect(() => {
    const px = gl.getDrawingBufferSize(new Vector2())
    target.setSize(px.x, px.y)
    material.uniforms.uTexel.value.set(1 / px.x, 1 / px.y)
    material.uniforms.uMax.value = px.y * 0.0075
  }, [gl, size, viewport.dpr, target, material])
  // A positive priority takes over drawing from React Three Fiber.
  useFrame(() => {
    const cam = camera as PerspectiveCamera
    material.uniforms.uRange.value.set(cam.near, cam.far)
    material.uniforms.uFocus.value = cam.position.distanceTo(focus)
    gl.setRenderTarget(target)
    gl.render(scene, cam)
    gl.setRenderTarget(null)
    quad.render(gl)
  }, 1)
  return null
}
