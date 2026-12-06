import {
  BackSide,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from "three";

/** Shared time uniform, so every material that sways or twinkles stays in step. */
export const TIME = { value: 0 };

export type Mood = "day" | "night";

/**
 * A studio sky to light and reflect from: a soft gradient dome plus a few
 * bright panels, so glass and metal baubles get crisp, believable highlights.
 */
export function makeEnvironment(renderer: WebGLRenderer, mood: Mood): Texture {
  const scene = new Scene();
  const night = mood === "night";
  const dome = new Mesh(
    new SphereGeometry(50, 64, 32),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new Color(night ? "#1a2630" : "#dde7ee") },
        uHorizon: { value: new Color(night ? "#33414b" : "#f7f4ee") },
        uGround: { value: new Color(night ? "#0c1114" : "#a9b1b6") },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 sky = mix(uHorizon, uTop, smoothstep(0.0, 0.65, y));
          vec3 ground = mix(uHorizon, uGround, smoothstep(0.0, -0.35, y));
          gl_FragColor = vec4(y > 0.0 ? sky : ground, 1.0);
        }`,
    }),
  );
  scene.add(dome);

  // Soft boxes: a big key light above-front and a thin strip at the side.
  const panel = (w: number, h: number, intensity: number, color: string, x: number, y: number, z: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  if (night) {
    panel(14, 8, 2.2, "#bcd2ff", -12, 18, 8); // moonlight
    panel(3, 10, 5.5, "#ffc98a", 16, 4, 10); // a warm window
    panel(20, 2, 0.8, "#8fa5c0", 0, 6, -22);
  } else {
    panel(18, 10, 4.5, "#fffaf2", -10, 20, 12); // the sun through cloud
    panel(4, 16, 3.2, "#ffffff", 20, 6, 6);
    panel(24, 3, 1.4, "#e7eef5", 0, 5, -24);
  }

  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  return env;
}

const HASH = /* glsl */ `
  float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 wHash3(vec3 p) { return vec3(wHash(p), wHash(p + 19.19), wHash(p + 47.47)); }`;

interface SurfaceOptions {
  /** How strongly the surface sways in the wind (trees). 0 for stone. */
  wind?: number;
  /** Colour shown on back faces, for single-sided tree skirts seen from below. */
  underside?: string;
  /** Sparkle density: higher means fewer, brighter glints. */
  glint?: number;
  roughness?: number;
}

/**
 * Stone, snow and needles share one material: colours come from the mesh,
 * and a per-vertex `aSnow` amount makes snow smoother and lets it glint as
 * the light catches individual crystals.
 */
export function surfaceMaterial({ wind = 0, underside, glint = 0.965, roughness = 0.92 }: SurfaceOptions = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 });
  if (underside) m.side = DoubleSide;
  const uniforms = {
    uTime: TIME,
    uWind: { value: wind },
    uUnderside: { value: new Color(underside ?? "#000000") },
    uGlint: { value: glint },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute float aSnow;
        uniform float uTime; uniform float uWind;
        varying float vSnow; varying vec3 vWPos;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vSnow = aSnow;
        if (uWind > 0.0) {
          vec4 base = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            base = instanceMatrix * base;
          #endif
          base = modelMatrix * base;
          float h = max(transformed.y, 0.0);
          float sway = sin(uTime * 0.9 + base.x * 0.7 + base.z * 0.4) * 0.6 + sin(uTime * 2.3 + base.x * 1.9) * 0.25;
          transformed.x += sway * uWind * h * h;
          transformed.z += cos(uTime * 0.7 + base.z) * uWind * 0.4 * h * h;
        }`,
      )
      .replace(
        "#include <project_vertex>",
        /* glsl */ `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWPos = (modelMatrix * wp).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform vec3 uUnderside; uniform float uGlint; uniform float uTime;
        varying float vSnow; varying vec3 vWPos;
        ${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float snowAmt = vSnow;
        if (!gl_FrontFacing) { diffuseColor.rgb = mix(diffuseColor.rgb, uUnderside, 0.8); snowAmt = 0.0; }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.58, snowAmt);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
        if (snowAmt > 0.2) {
          // Each tiny cell of snow is a crystal facing a random way; it flashes
          // when it mirrors the sun into the camera.
          vec3 cell = floor(vWPos * 70.0);
          vec3 h = wHash3(cell);
          if (h.x > uGlint) {
            vec3 facet = normalize(normal + (h - 0.5) * 1.1);
            vec3 viewDir = normalize(vViewPosition);
            vec3 r = reflect(-viewDir, facet);
            float spark = pow(max(dot(r, directionalLights[0].direction), 0.0), 900.0);
            float dotMask = smoothstep(0.38, 0.05, length(fract(vWPos * 70.0) - 0.5));
            float ndl = max(dot(normal, directionalLights[0].direction), 0.0);
            totalEmissiveRadiance += vec3(0.92, 0.96, 1.0) * spark * dotMask * ndl * snowAmt * 14.0;
          }
        }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `surface-${underside ? 1 : 0}-${wind > 0 ? 1 : 0}`;
  return m;
}

/** Bauble finishes, from lacquered glass to mirror silver. */
export function baubleMaterials() {
  return {
    berry: new MeshPhysicalMaterial({ color: "#8c1a25", roughness: 0.14, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.035, sheen: 0.25, sheenColor: new Color("#ff9a9a"), sheenRoughness: 0.4 }),
    gold: new MeshPhysicalMaterial({ color: "#d9a84c", roughness: 0.2, metalness: 1, clearcoat: 0.4, clearcoatRoughness: 0.12 }),
    silver: new MeshPhysicalMaterial({ color: "#e6ebef", roughness: 0.05, metalness: 1 }),
    pine: new MeshPhysicalMaterial({ color: "#1d4a38", roughness: 0.3, metalness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    // Clear glass without a transmission pass: thin, tinted, mostly reflection, with a soap-film sheen.
    frost: new MeshPhysicalMaterial({
      color: "#dfeaf2",
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      iridescence: 0.7,
      iridescenceIOR: 1.32,
      iridescenceThicknessMinimum: 180,
      iridescenceThicknessMaximum: 520,
      envMapIntensity: 1.6,
      depthWrite: false,
    }),
    satin: new MeshPhysicalMaterial({ color: "#f1e9dd", roughness: 0.42, metalness: 0, sheen: 1, sheenColor: new Color("#ffffff"), sheenRoughness: 0.5, clearcoat: 0.3 }),
    cap: new MeshPhysicalMaterial({ color: "#c9a25a", roughness: 0.32, metalness: 1, anisotropy: 0.6 }),
  };
}
export type BaubleFinish = Exclude<keyof ReturnType<typeof baubleMaterials>, "cap">;

export function hollyMaterials() {
  return {
    leaf: new MeshPhysicalMaterial({ color: "#14402c", roughness: 0.32, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.18, side: DoubleSide }),
    berry: new MeshPhysicalMaterial({ color: "#a3121d", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.4, sheenColor: new Color("#ff6d6d") }),
  };
}

/** Warm fairy-light bulbs: emissive, flickering a touch, bright enough to read as light. */
export function bulbMaterial() {
  const m = new MeshStandardMaterial({ color: "#ffd9a0", emissive: new Color("#ffb55e"), emissiveIntensity: 5, roughness: 0.3 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vSeed;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvSeed = instanceMatrix[3].x * 13.1 + instanceMatrix[3].y * 7.7;\n#else\nvSeed = 0.0;\n#endif");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; varying float vSeed;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.75 + 0.25 * sin(uTime * (1.3 + fract(vSeed) * 1.7) + vSeed * 6.2831);",
      );
  };
  m.customProgramCacheKey = () => "bulb";
  return m;
}
