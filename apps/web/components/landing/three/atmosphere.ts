import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Mesh, NormalBlending, PlaneGeometry, Points, ShaderMaterial, Vector3 } from "three";
import { rng } from "./noise";
import { TIME } from "./materials";

export interface SnowOptions {
  count: number;
  /** The box the snow falls through: centre and size. */
  center: Vector3;
  size: Vector3;
  /** Distance from the camera that is in focus; flakes nearer or further blur. */
  focus: number;
  color?: string;
  /** Flake size in world units at the focus distance. */
  flake?: number;
  speed?: number;
  opacity?: number;
}

/**
 * Falling snow with a lens: flakes at the focus distance are small and crisp,
 * nearer and further ones grow soft and faint, like a shallow depth of field.
 * They tumble on a gentle wind and wrap round the box, so the fall never ends.
 */
export function snowfall({ count, center, size, focus, color = "#ffffff", flake = 0.05, speed = 0.45, opacity = 0.95 }: SnowOptions): Points {
  const r = rng(77 + count);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const scale = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = r.range(-0.5, 0.5) * size.x;
    pos[i * 3 + 1] = r.range(-0.5, 0.5) * size.y;
    pos[i * 3 + 2] = r.range(-0.5, 0.5) * size.z;
    seed[i] = r.next();
    // Mostly small flakes, the odd large clump.
    scale[i] = 0.55 + Math.pow(r.next(), 3) * 1.4;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new Float32BufferAttribute(seed, 1));
  g.setAttribute("aScale", new Float32BufferAttribute(scale, 1));
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: {
      uTime: TIME,
      uSize: { value: size },
      uFocus: { value: focus },
      uFlake: { value: flake },
      uSpeed: { value: speed },
      uColor: { value: new Color(color) },
      uOpacity: { value: opacity },
      uViewport: { value: 800 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed; attribute float aScale;
      uniform float uTime; uniform vec3 uSize; uniform float uFocus; uniform float uFlake; uniform float uSpeed; uniform float uViewport;
      varying float vAlpha; varying float vBlur;
      void main() {
        vec3 p = position;
        float t = uTime * uSpeed * (0.7 + aSeed * 0.6);
        p.y = mod(p.y - t + uSize.y * 0.5, uSize.y) - uSize.y * 0.5;
        // Wind and tumble: a slow drift plus a small spiral per flake.
        float ph = aSeed * 6.2831;
        p.x += sin(uTime * 0.35 + ph) * 0.35 + sin(uTime * 1.7 + ph * 3.0) * 0.06 + uTime * 0.04;
        p.x = mod(p.x + uSize.x * 0.5, uSize.x) - uSize.x * 0.5;
        p.z += cos(uTime * 1.3 + ph * 2.0) * 0.06;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        float coc = clamp(abs(dist - uFocus) / uFocus, 0.0, 2.5);
        vBlur = clamp(coc * 0.7, 0.0, 0.85);
        // Fade out at the top and bottom of the box, so flakes never pop.
        float edge = smoothstep(0.5, 0.38, abs(p.y / uSize.y)) * smoothstep(0.5, 0.42, abs(p.x / uSize.x));
        vAlpha = edge / (1.0 + coc * coc * 2.2);
        gl_PointSize = max(1.5, uFlake * aScale * (1.0 + coc * 2.2) * uViewport / dist);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity;
      varying float vAlpha; varying float vBlur;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float soft = 1.0 - smoothstep(0.5 - 0.48 * vBlur - 0.04, 0.5, d);
        float core = smoothstep(0.22, 0.0, d) * (1.0 - vBlur);
        float a = (soft * 0.85 + core * 0.4) * vAlpha * uOpacity;
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(g, mat);
  points.position.copy(center);
  points.frustumCulled = false;
  points.renderOrder = 10;
  return points;
}

/** Keep flake sizes right as the canvas resizes: pass the drawing buffer height. */
export function setSnowViewport(points: Points, heightPx: number, fovDeg: number) {
  const mat = points.material as ShaderMaterial;
  mat.uniforms.uViewport!.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
}

/**
 * A drifting bank of mist: a big soft plane whose density is layered noise,
 * fading at every edge. Several at different depths read as volume.
 */
export function mistLayer(opts: { width: number; height: number; color: string; opacity: number; seed: number; speed?: number; additive?: boolean }): Mesh {
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? AdditiveBlending : NormalBlending,
    uniforms: {
      uTime: TIME,
      uColor: { value: new Color(opts.color) },
      uOpacity: { value: opts.opacity },
      uSeed: { value: opts.seed },
      uSpeed: { value: opts.speed ?? 0.012 },
      uAspect: { value: opts.width / opts.height },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uOpacity; uniform float uSeed; uniform float uSpeed; uniform float uAspect;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
      void main() {
        vec2 p = vec2(vUv.x * uAspect, vUv.y) * 2.4;
        vec2 drift = vec2(uTime * uSpeed, uTime * uSpeed * 0.15);
        // Domain warp: the mist curls instead of just sliding.
        vec2 q = vec2(fbm(p + drift), fbm(p - drift + 4.2));
        float d = fbm(p + q * 1.6 + drift * 0.6);
        d = smoothstep(0.32, 0.78, d);
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float a = d * edge * uOpacity;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
  const m = new Mesh(new PlaneGeometry(opts.width, opts.height), mat);
  m.renderOrder = 5;
  return m;
}

/**
 * A full-screen sky of slow, layered cloud, dithered so the gradients never
 * band. Used behind the hero and as the backdrop of the landscape.
 */
export function skyMaterial(colors: { top: string; horizon: string; cloud: string; shade: string }, opaque = true) {
  return new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    transparent: !opaque,
    uniforms: {
      uTime: TIME,
      uTop: { value: new Color(colors.top) },
      uHorizon: { value: new Color(colors.horizon) },
      uCloud: { value: new Color(colors.cloud) },
      uShade: { value: new Color(colors.shade) },
      uAspect: { value: 1.6 },
      uOffset: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uCloud; uniform vec3 uShade; uniform float uAspect; uniform float uOffset;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; mat2 r = mat2(0.8, -0.6, 0.6, 0.8); for (int i = 0; i < 6; i++) { s += a * vn(p); p = r * p * 2.02 + 3.1; a *= 0.5; } return s; }
      void main() {
        vec2 uv = vUv;
        vec3 col = mix(uHorizon, uTop, smoothstep(0.15, 1.0, uv.y));
        vec2 p = vec2(uv.x * uAspect, uv.y + uOffset) * vec2(1.6, 2.6);
        float t = uTime * 0.008;
        // Two cloud layers moving at different speeds, lit from the upper left.
        vec2 w = vec2(fbm(p * 0.7 + t), fbm(p * 0.7 - t + 5.3));
        float c1 = fbm(p + w * 1.4 + vec2(t * 1.6, 0.0));
        float c2 = fbm(p * 1.9 + w * 0.8 + vec2(t * 2.6, 1.7));
        float lit = fbm(p + w * 1.4 + vec2(t * 1.6, 0.0) + vec2(-0.06, 0.05));
        float cover = smoothstep(0.42, 0.86, c1 * 0.7 + c2 * 0.4) * smoothstep(-0.1, 0.55, uv.y);
        vec3 cloud = mix(uShade, uCloud, clamp(0.55 + (c1 - lit) * 6.0, 0.0, 1.0));
        col = mix(col, cloud, cover * 0.9);
        // Haze near the horizon.
        col = mix(col, uHorizon, smoothstep(0.32, 0.0, uv.y) * 0.85);
        // Blue-noise-ish dither: one 8-bit step, breaks up banding.
        col += (h(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
