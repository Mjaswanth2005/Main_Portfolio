"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { RefObject } from "react";
import { useFBO } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { folder, useControls } from "leva";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { usePointerPosition } from "@/components/providers/PointerProvider";
import { hyperspaceStore, useIsMobile } from "@/lib/hyperspace-store";
import { scrollController } from "@/lib/scroll-store";
import {
  anySectionInViewport,
  centerGeometry,
  createPointerLightTracker,
  findSection,
  frameSkipDivisor,
  getOverlayProgress,
  getSectionContentCenterDocY,
  hysteresisCheck,
  isSectionInViewport,
  normalizeOverlay01,
  readSectionContentLayout,
  scrollSyncedWorldYFromAnchorDocY,
} from "@/components/home/scene-helpers";
import type { SectionRectInfo } from "@/components/home/scene-helpers";

function useDracoGLTF(path: string) {
  return useLoader(GLTFLoader, path, (loader) => {
    const draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
    loader.setDRACOLoader(draco);
  });
}

function useMergedModelGeometry(path: string): THREE.BufferGeometry | null {
  const gltf = useDracoGLTF(path);
  const geometry = useMemo(() => {
    if (!gltf?.scene) return null;
    gltf.scene.updateMatrixWorld(true);
    const list: THREE.BufferGeometry[] = [];
    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        const cloned = obj.geometry.clone();
        cloned.applyMatrix4(obj.matrixWorld);
        list.push(cloned);
      }
    });
    if (list.length === 0) return null;
    try {
      const merged = mergeGeometries(list, true);
      if (merged) {
        centerGeometry(merged);
        return merged;
      }
    } catch {
      // fallback to first mesh
    }
    const first = list[0];
    centerGeometry(first);
    return first;
  }, [gltf]);

  useEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);

  return geometry;
}

const GLASS_CONTROLS_SCHEMA = {
  glassMaterial: folder(
    {
      optics: folder(
        {
          refractPower: { value: 0.72, min: 0, max: 1, step: 0.01, label: "Refract Power" },
          chromaticAberration: { value: 0.14, min: 0, max: 1.5, step: 0.01, label: "Chromatic Aberration" },
        },
        { collapsed: true }
      ),
      shading: folder(
        {
          specularStrength: { value: 1.2, min: 0, max: 2, step: 0.01 },
          loop: { value: 3, min: 1, max: 16, step: 1, label: "Loop Count" },
        },
        { collapsed: true }
      ),
      lightSource: folder(
        {
          lightZ: { value: 0.5, min: -20, max: 20, step: 0.1, label: "Light Z" },
        },
        { collapsed: true }
      ),
      themeAdaptation: folder(
        {
          dark: folder({
            darkShininess: { value: 100, min: 0, max: 120, step: 0.1 },
            darkDiffuseness: { value: 0.05, min: 0, max: 1, step: 0.01 },
            darkFresnelPower: { value: 3, min: 0, max: 20, step: 0.1 },
            darkFresnelStrength: { value: 0.72, min: 0, max: 3, step: 0.01 },
            darkBrightness: { value: 0.6, min: 0, max: 2, step: 0.01 },
            darkContrast: { value: 0.98, min: 0, max: 2, step: 0.01 },
            darkGamma: { value: 1, min: 0, max: 2, step: 0.01 },
            darkSaturation: { value: 1.2, min: 0.8, max: 1.5, step: 0.01 },
            tint: folder({
              darkTintMix: { value: 1, min: 0, max: 1, step: 0.01, label: "Tint Mix" },
              darkTintColorA: { value: "#64c3ff", label: "Tint Color A" },
              darkTintColorB: { value: "#8e9dc4", label: "Tint Color B" },
              darkTintThicknessMinAlpha: { value: 1, min: 0, max: 1, step: 0.01, label: "Tint Min Alpha" },
              darkTintThicknessMaxAlpha: { value: 0.4, min: 0, max: 1, step: 0.01, label: "Tint Max Alpha" },
            }),
          }),
          light: folder({
            lightShininess: { value: 120, min: 0, max: 120, step: 0.1 },
            lightDiffuseness: { value: 0.1, min: 0, max: 1, step: 0.01 },
            lightFresnelPower: { value: 1, min: 0, max: 20, step: 0.1 },
            lightFresnelStrength: { value: 0.24, min: 0, max: 3, step: 0.01 },
            lightBrightness: { value: 0.78, min: 0, max: 2, step: 0.01 },
            lightContrast: { value: 0.9, min: 0, max: 2, step: 0.01 },
            lightGamma: { value: 1, min: 0, max: 2, step: 0.01 },
            lightSaturation: { value: 1.2, min: 0.8, max: 1.5, step: 0.01 },
            tint: folder({
              lightTintMix: { value: 1, min: 0, max: 1, step: 0.01, label: "Tint Mix" },
              lightTintColorA: { value: "#009dff", label: "Tint Color A" },
              lightTintColorB: { value: "#ffffff", label: "Tint Color B" },
              lightTintThicknessMinAlpha: { value: 1, min: 0, max: 1, step: 0.01, label: "Tint Min Alpha" },
              lightTintThicknessMaxAlpha: { value: 0.92, min: 0, max: 1, step: 0.01, label: "Tint Max Alpha" },
            }),
          }),
        },
        { collapsed: true }
      ),
      fresnelSide: folder(
        {
          fresnelSideDirX: { value: -1, min: -1, max: 1, step: 0.01 },
          fresnelSideDirY: { value: 1, min: -1, max: 1, step: 0.01 },
          fresnelSideDirZ: { value: -1, min: -1, max: 1, step: 0.01 },
        },
        { collapsed: true }
      ),
    },
    { collapsed: true }
  ),
};

interface GlassSystemContextValue {
  controls: Record<string, unknown>;
  envMapBase: THREE.Texture;
  screenResolutionPx: THREE.Vector2;
  refractionResolutionPx: THREE.Vector2;
  glassLayer: number;
  sceneRefractionActiveRef: RefObject<boolean>;
}

const GlassSystemContext = createContext<GlassSystemContextValue | null>(null);

export function GlassMaterialControlsProvider({
  performancePolicy,
  sectionPosition,
  glassHostingSectionNames,
  children,
}: {
  performancePolicy?: {
    mode?: string;
    drivenByOverlay?: boolean;
    opaqueThreshold?: number;
    opaqueTolerance?: number;
    hysteresis?: number;
  };
  sectionPosition: SectionRectInfo[];
  glassHostingSectionNames: string[];
  children: React.ReactNode;
}) {
  const controls = useControls(GLASS_CONTROLS_SCHEMA);
  const { size, camera, scene, gl, viewport } = useThree();
  const isMobile = useIsMobile();

  const fboW = Math.max(1, Math.floor(0.5 * size.width * viewport.dpr));
  const fboH = Math.max(1, Math.floor(0.5 * size.height * viewport.dpr));

  const screenResolutionPx = useMemo(
    () => new THREE.Vector2(size.width, size.height).multiplyScalar(viewport.dpr).floor(),
    [size.width, size.height, viewport.dpr]
  );
  const refractionResolutionPx = useMemo(
    () => new THREE.Vector2(fboW, fboH),
    [fboW, fboH]
  );

  const fbo = useFBO(fboW, fboH, {
    stencilBuffer: false,
    depthBuffer: true,
    samples: 0,
  });

  useEffect(() => {
    camera.layers.enable(10);
  }, [camera]);

  const skipRef = useRef(false);
  const frameCounterRef = useRef(0);
  const sceneRefractionActiveRef = useRef(true);

  useEffect(() => {
    frameCounterRef.current = 0;
  }, [size.width, size.height]);

  useFrame(() => {
    const mode = performancePolicy?.mode ?? "none";
    const driven = performancePolicy?.drivenByOverlay ?? false;
    if (mode === "skip-fbo" && driven) {
      skipRef.current = hysteresisCheck(
        skipRef.current,
        getOverlayProgress(),
        performancePolicy
      );
    } else if (skipRef.current) {
      skipRef.current = false;
    }

    const visible = anySectionInViewport(
      sectionPosition,
      glassHostingSectionNames
    );
    if (skipRef.current || !visible) {
      sceneRefractionActiveRef.current = false;
      return;
    }

    sceneRefractionActiveRef.current = true;
    const ov = normalizeOverlay01(getOverlayProgress());
    if (frameCounterRef.current++ % frameSkipDivisor(ov, isMobile) !== 0) {
      return;
    }

    const prevMask = camera.layers.mask;
    const prevTarget = gl.getRenderTarget();
    const prevAutoClear = gl.autoClear;

    gl.setRenderTarget(fbo);
    gl.clear();
    camera.layers.mask = 1;
    gl.render(scene, camera);
    camera.layers.mask = prevMask;
    gl.setRenderTarget(prevTarget);
    gl.autoClear = prevAutoClear;
  }, -1);

  const value = useMemo<GlassSystemContextValue>(
    () => ({
      controls,
      envMapBase: fbo.texture,
      screenResolutionPx,
      refractionResolutionPx,
      glassLayer: 10,
      sceneRefractionActiveRef,
    }),
    [controls, fbo.texture, refractionResolutionPx, screenResolutionPx]
  );

  return (
    <GlassSystemContext.Provider value={value}>
      {children}
    </GlassSystemContext.Provider>
  );
}

function useGlassSystem() {
  const ctx = useContext(GlassSystemContext);
  if (!ctx) {
    throw new Error(
      "useGlassSystem must be used within GlassMaterialControlsProvider"
    );
  }
  return ctx;
}

function resolveGlassUniformParams(
  c: Record<string, unknown>,
  theme: "light" | "dark"
) {
  const isDark = theme === "dark";
  return {
    refractPower: c.refractPower as number,
    chromaticAberration: c.chromaticAberration as number,
    diffuseness: (isDark ? c.darkDiffuseness : c.lightDiffuseness) as number,
    shininess: (isDark ? c.darkShininess : c.lightShininess) as number,
    fresnelPower: (isDark ? c.darkFresnelPower : c.lightFresnelPower) as number,
    saturation: (isDark ? c.darkSaturation : c.lightSaturation) as number,
    brightness: (isDark ? c.darkBrightness : c.lightBrightness) as number,
    contrast: (isDark ? c.darkContrast : c.lightContrast) as number,
    gamma: (isDark ? c.darkGamma : c.lightGamma) as number,
    specularStrength: c.specularStrength as number,
    fresnelStrength: (isDark
      ? c.darkFresnelStrength
      : c.lightFresnelStrength) as number,
    fresnelSideDir: [
      c.fresnelSideDirX as number,
      c.fresnelSideDirY as number,
      c.fresnelSideDirZ as number,
    ] as [number, number, number],
    tintMix: (isDark ? c.darkTintMix : c.lightTintMix) as number,
    tintColorA: (isDark ? c.darkTintColorA : c.lightTintColorA) as string,
    tintColorB: (isDark ? c.darkTintColorB : c.lightTintColorB) as string,
    tintThicknessMinAlpha: (isDark
      ? c.darkTintThicknessMinAlpha
      : c.lightTintThicknessMinAlpha) as number,
    tintThicknessMaxAlpha: (isDark
      ? c.darkTintThicknessMaxAlpha
      : c.lightTintThicknessMaxAlpha) as number,
    loop: c.loop as number,
  };
}

function parseColorAndAlpha(input: string) {
  const color = new THREE.Color(input);
  let alpha = 1;
  const trimmed = input.trim();
  if (trimmed.startsWith("#")) {
    if (trimmed.length === 9) {
      alpha = parseInt(trimmed.slice(7, 9), 16) / 255;
    } else if (trimmed.length === 5) {
      const ch = trimmed.slice(4, 5);
      alpha = parseInt(ch + ch, 16) / 255;
    }
  } else {
    const m = trimmed.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const parts = m[1].split(",").map((s) => s.trim());
      if (parts.length === 4) {
        const a = parseFloat(parts[3]);
        if (!Number.isNaN(a)) alpha = Math.min(Math.max(a, 0), 1);
      }
    }
  }
  return { color, alpha };
}

const GLASS_VERTEX_SHADER = `varying vec3 worldNormal;
varying vec3 eyeVector;
varying float modelLocalY;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPos;

  gl_Position = projectionMatrix * mvPosition;

  worldNormal = normalize(modelMatrix * vec4(normal, 0.0)).xyz;
  eyeVector = normalize(worldPos.xyz - cameraPosition);
  modelLocalY = position.y;
}`;

const GLASS_FRAGMENT_SHADER = `uniform float uIorR;
uniform float uIorY;
uniform float uIorG;
uniform float uIorC;
uniform float uIorB;
uniform float uIorP;

uniform float uSaturation;
uniform float uChromaticAberration;
uniform float uRefractPower;
uniform float uFresnelPower;
uniform float uShininess;
uniform float uDiffuseness;
uniform vec3 uLight;
uniform float uBrightness;
uniform float uContrast;
uniform float uGamma;
uniform float uSpecularStrength;
uniform float uFresnelStrength;
uniform vec3 uFresnelSideDir;

uniform vec4 uTintColorA;
uniform vec4 uTintColorB;
uniform vec2 uTintLocalYRange;
uniform float uTintEnabled;
uniform float uTintMix;
uniform float uTintThicknessMinAlpha;
uniform float uTintThicknessMaxAlpha;

uniform vec2 uScreenResolutionPx;
uniform sampler2D uTexture;
uniform float uSceneRefractionEnabled;
uniform float uRgbRefraction;
uniform float uDark;

varying vec3 worldNormal;
varying vec3 eyeVector;
varying float modelLocalY;

float random(vec2 p){
  return fract(sin(dot(p.xy ,vec2(12.9898,78.233))) * 43758.5453);
}

vec3 sat(vec3 rgb, float adjustment) {
  const vec3 W = vec3(0.2125, 0.7154, 0.0721);
  vec3 intensity = vec3(dot(rgb, W));
  return mix(intensity, rgb, adjustment);
}

float fresnel(vec3 eyeDir, vec3 normal, float power) {
  float fresnelFactor = abs(dot(eyeDir, normal));
  float inversefresnelFactor = 1.0 - fresnelFactor;
  return pow(inversefresnelFactor, power);
}

float specular(vec3 light, vec3 normal, vec3 eyeDir, float shininess, float diffuseness) {
  vec3 lightVector = normalize(-light);
  vec3 halfVector = normalize(eyeDir + lightVector);

  float NdotL = dot(normal, lightVector);
  float NdotH = abs(dot(normal, halfVector));
  float kDiffuse = max(0.0, NdotL);

  float kSpecular = pow(NdotH, shininess);
  return kSpecular + kDiffuse * diffuseness;
}

uniform int uLoop;

void main() {
  vec2 uv = gl_FragCoord.xy / uScreenResolutionPx.xy;
  vec3 normal = normalize(worldNormal);
  vec3 eyeDir = normalize(eyeVector);
  vec3 color;

  if (uSceneRefractionEnabled > 0.5) {
    color = vec3(0.0);

    float noiseIntensity = 0.025;
    float noise = random(uv) * noiseIntensity;

    if (uRgbRefraction > 0.5) {
      vec3 refractVecR = refract(eyeDir, normal, (1.0 / uIorR));
      vec3 refractVecG = refract(eyeDir, normal, (1.0 / uIorG));
      vec3 refractVecB = refract(eyeDir, normal, (1.0 / uIorB));

      for (int i = 0; i < uLoop; i++) {
        float slide = float(i) / float(uLoop) * 0.1 + noise;
        float offset = (uRefractPower + slide) * uChromaticAberration;

        color.r += texture2D(uTexture, uv + refractVecR.xy * offset).r;
        color.g += texture2D(uTexture, uv + refractVecG.xy * offset).g;
        color.b += texture2D(uTexture, uv + refractVecB.xy * offset).b;
      }
    } else {
      vec3 refractVecR = refract(eyeDir, normal, (1.0 / uIorR));
      vec3 refractVecY = refract(eyeDir, normal, (1.0 / uIorY));
      vec3 refractVecG = refract(eyeDir, normal, (1.0 / uIorG));
      vec3 refractVecC = refract(eyeDir, normal, (1.0 / uIorC));
      vec3 refractVecB = refract(eyeDir, normal, (1.0 / uIorB));
      vec3 refractVecP = refract(eyeDir, normal, (1.0 / uIorP));

      for (int i = 0; i < uLoop; i++) {
        float slide = float(i) / float(uLoop) * 0.1 + noise;

        float offsetR = (uRefractPower + slide * 1.0) * uChromaticAberration;
        float offsetY = (uRefractPower + slide * 1.0) * uChromaticAberration;
        float offsetG = (uRefractPower + slide * 2.0) * uChromaticAberration;
        float offsetC = (uRefractPower + slide * 2.5) * uChromaticAberration;
        float offsetB = (uRefractPower + slide * 3.0) * uChromaticAberration;
        float offsetP = (uRefractPower + slide * 1.0) * uChromaticAberration;

        float r = texture2D(uTexture, uv + refractVecR.xy * offsetR).x * 0.5;
        vec3 ySample = texture2D(uTexture, uv + refractVecY.xy * offsetY).xyz;
        float y = (ySample.x * 2.0 + ySample.y * 2.0 - ySample.z) / 6.0;

        float g = texture2D(uTexture, uv + refractVecG.xy * offsetG).y * 0.5;
        vec3 cSample = texture2D(uTexture, uv + refractVecC.xy * offsetC).xyz;
        float c = (cSample.y * 2.0 + cSample.z * 2.0 - cSample.x) / 6.0;

        float b = texture2D(uTexture, uv + refractVecB.xy * offsetB).z * 0.5;
        vec3 pSample = texture2D(uTexture, uv + refractVecP.xy * offsetP).xyz;
        float p = (pSample.z * 2.0 + pSample.x * 2.0 - pSample.y) / 6.0;

        float R = r + (2.0 * p + 2.0 * y - c) / 3.0;
        float G = g + (2.0 * y + 2.0 * c - p) / 3.0;
        float B = b + (2.0 * c + 2.0 * p - y) / 3.0;

        color.r += R;
        color.g += G;
        color.b += B;
      }
    }

    color /= float(uLoop);
  } else {
    color = texture2D(uTexture, uv).rgb;
  }

  color = sat(color, uSaturation);
  color *= uBrightness;
  color = (color - 0.5) * uContrast + 0.5;
  float invGamma = 1.0 / max(uGamma, 0.0001);
  color = pow(max(color, 0.0), vec3(invGamma));

  float mode = clamp(uDark, 0.0, 1.0);

  float localYMin = uTintLocalYRange.x;
  float localYMax = uTintLocalYRange.y;
  float localYDenominator = max(localYMax - localYMin, 1e-5);
  float tintGradientFactor = clamp((modelLocalY - localYMin) / localYDenominator, 0.0, 1.0);
  vec4 tintColorGradient = mix(uTintColorB, uTintColorA, tintGradientFactor);

  float ndotv = abs(dot(normal, eyeDir));
  float thicknessMask = clamp(1.0 - ndotv, 0.0, 1.0);
  float tintAlpha = clamp(tintColorGradient.a, 0.0, 1.0);
  float minAlpha = clamp(uTintThicknessMinAlpha, 0.0, 1.0);
  float maxAlpha = clamp(uTintThicknessMaxAlpha, 0.0, 1.0);
  tintAlpha *= mix(maxAlpha, minAlpha, thicknessMask);

  float tintK_beer = clamp(uTintEnabled, 0.0, 1.0) * tintAlpha;
  vec3 tintColorClamped = clamp(tintColorGradient.rgb, 0.001, 1.0);
  float thickness = clamp(uTintMix, 0.01, 3.0);
  vec3 transmittance = pow(tintColorClamped, vec3(thickness));
  vec3 beerColor = mix(color, color * transmittance, tintK_beer);

  float tintK_hard = clamp(uTintEnabled, 0.0, 1.0) * clamp(uTintMix, 0.0, 1.0) * tintAlpha;
  vec3 baseClamped = clamp(color, 0.0, 1.0);
  vec3 blendClamped = clamp(tintColorGradient.rgb, 0.0, 1.0);
  vec3 h = step(vec3(0.5), blendClamped);
  vec3 hard = mix(2.0 * baseClamped * blendClamped,
                  1.0 - 2.0 * (1.0 - blendClamped) * (1.0 - baseClamped),
                  h);
  vec3 hardColor = mix(color, hard, tintK_hard);

  color = mix(beerColor, hardColor, mode);

  float specularLight = specular(uLight, normal, eyeDir, uShininess, uDiffuseness);
  color += specularLight * uSpecularStrength;

  float f = fresnel(eyeDir, normal, uFresnelPower);
  float sideDot = dot(normal, normalize(uFresnelSideDir));
  float sideMask = smoothstep(-0.5, 0.5, sideDot);
  color.rgb += f * sideMask * vec3(uFresnelStrength);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function GlassModelInner({
  model,
  modelPosition = [0, 0, 0],
  rotationAxisTilt = [0, 0, 0],
  rotation = [0, 0, 0],
  beforeRotation,
  afterRotation,
  scale = 1,
  floatingMotion = true,
  onReady,
  tintEnabled = false,
  scrollSyncFactor = 1,
  sectionPosition,
  sectionName = "footer",
  tingColor,
}: {
  model: string;
  modelPosition?: [number, number, number];
  rotationAxisTilt?: [number, number, number];
  rotation?: [number, number, number];
  beforeRotation?: [number, number, number];
  afterRotation?: [number, number, number];
  scale?: number;
  floatingMotion?: boolean;
  onReady?: () => void;
  tintEnabled?: boolean;
  scrollSyncFactor?: number;
  sectionPosition: SectionRectInfo[];
  sectionName?: string;
  tingColor?: [string, string, string, string];
}) {
  const { resolvedTheme } = useThemeMode();
  const {
    controls,
    envMapBase,
    screenResolutionPx,
    glassLayer,
    sceneRefractionActiveRef,
  } = useGlassSystem();

  const params = useMemo(
    () => resolveGlassUniformParams(controls, resolvedTheme),
    [controls, resolvedTheme]
  );

  const tintPair = useMemo(() => {
    const isDark = resolvedTheme === "dark";
    const defA = params.tintColorA;
    const defB = params.tintColorB;
    if (!tingColor) return { tintColorA: defA, tintColorB: defB };
    return {
      tintColorA: isDark ? tingColor[2] || defA : tingColor[0] || defA,
      tintColorB: isDark ? tingColor[3] || defB : tingColor[1] || defB,
    };
  }, [resolvedTheme, params.tintColorA, params.tintColorB, tingColor]);

  const lightZ = controls.lightZ as number;
  const { uvRef, insideRef } = usePointerPosition();
  const meshRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const rotGroupRef = useRef<THREE.Group | null>(null);
  const visibleRef = useRef(false);
  const readyFiredRef = useRef(false);
  const readyFramesRef = useRef(0);
  const isMobile = useIsMobile();
  const lightTracker = useMemo(() => createPointerLightTracker(), []);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);

  const floatActive = floatingMotion && !isMobile;
  const getFloatOffset = (t: number) =>
    floatActive ? 0.18 * Math.sin(1.2 * t) + 0.06 * Math.sin(0.6 * t) : 0;

  const section = useMemo(
    () => findSection(sectionPosition, sectionName),
    [sectionPosition, sectionName]
  );

  const startRot = beforeRotation ?? dustFallback(rotation);
  const deg2rad = useCallback((d: number) => THREE.MathUtils.degToRad(d), []);
  const rotFrom = useMemo<[number, number, number]>(
    () => [deg2rad(startRot[0]), deg2rad(startRot[1]), deg2rad(startRot[2])],
    [startRot, deg2rad]
  );
  const rotMid = useMemo<[number, number, number]>(
    () => [deg2rad(rotation[0]), deg2rad(rotation[1]), deg2rad(rotation[2])],
    [rotation, deg2rad]
  );
  const rotAfter = useMemo<[number, number, number] | null>(
    () =>
      afterRotation
        ? [
            deg2rad(afterRotation[0]),
            deg2rad(afterRotation[1]),
            deg2rad(afterRotation[2]),
          ]
        : null,
    [afterRotation, deg2rad]
  );
  const tiltRad = useMemo<[number, number, number]>(
    () => [
      deg2rad(rotationAxisTilt[0]),
      deg2rad(rotationAxisTilt[1]),
      deg2rad(rotationAxisTilt[2]),
    ],
    [rotationAxisTilt, deg2rad]
  );
  const invTiltRad = useMemo<[number, number, number]>(
    () => [-tiltRad[0], -tiltRad[1], -tiltRad[2]],
    [tiltRad]
  );

  const geometry = useMergedModelGeometry(model);

  const localYRange = useMemo<[number, number]>(() => {
    if (!geometry) return [0, 1];
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return [0, 1];
    const minY = box.min.y;
    const maxY = box.max.y;
    return Math.abs(maxY - minY) < 1e-6 ? [minY, minY + 1] : [minY, maxY];
  }, [geometry]);

  const uniforms = useMemo(
    () => ({
      uTexture: { value: null as THREE.Texture | null },
      uIorR: { value: 1.15 },
      uIorY: { value: 1.16 },
      uIorG: { value: 1.18 },
      uIorC: { value: 1.22 },
      uIorB: { value: 1.22 },
      uIorP: { value: 1.22 },
      uRefractPower: { value: 0.24 },
      uChromaticAberration: { value: 0.24 },
      uSaturation: { value: 1 },
      uShininess: { value: 40 },
      uDiffuseness: { value: 0.1 },
      uFresnelPower: { value: 6 },
      uBrightness: { value: 1 },
      uContrast: { value: 1 },
      uGamma: { value: 1 },
      uSpecularStrength: { value: 1.2 },
      uFresnelStrength: { value: 1 },
      uFresnelSideDir: { value: new THREE.Vector3(-1, 0.3, 1) },
      uTintColorA: { value: new THREE.Vector4(1, 1, 1, 1) },
      uTintColorB: { value: new THREE.Vector4(1, 1, 1, 1) },
      uTintLocalYRange: { value: new THREE.Vector2(0, 1) },
      uTintEnabled: { value: 0 },
      uTintMix: { value: 0.8 },
      uTintThicknessMinAlpha: { value: 0.35 },
      uTintThicknessMaxAlpha: { value: 1 },
      uDark: { value: 0 },
      uLoop: { value: 6 },
      uSceneRefractionEnabled: { value: 1 },
      uRgbRefraction: { value: 0 },
      uLight: { value: new THREE.Vector3(4, 9, 0.5) },
      uScreenResolutionPx: { value: new THREE.Vector2() },
    }),
    []
  );

  useLayoutEffect(() => {
    if (meshRef.current) meshRef.current.layers.set(glassLayer);
  }, [geometry, glassLayer]);

  useLayoutEffect(() => {
    const u = matRef.current?.uniforms;
    if (!u) return;
    u.uTexture.value = envMapBase;
    u.uRefractPower.value = params.refractPower;
    u.uChromaticAberration.value = params.chromaticAberration;
    u.uDiffuseness.value = params.diffuseness;
    u.uShininess.value = params.shininess;
    u.uFresnelPower.value = params.fresnelPower;
    u.uSaturation.value = params.saturation;
    u.uBrightness.value = params.brightness;
    u.uContrast.value = params.contrast;
    u.uGamma.value = params.gamma;
    u.uSpecularStrength.value = params.specularStrength;
    u.uFresnelStrength.value = params.fresnelStrength;
    u.uFresnelSideDir.value.set(...params.fresnelSideDir);
    u.uTintMix.value = params.tintMix;
    const loopCount = isMobile ? Math.min(params.loop, 2) : params.loop;
    u.uLoop.value = loopCount;
    u.uRgbRefraction.value = loopCount <= 3 ? 1 : 0;

    const a = parseColorAndAlpha(tintPair.tintColorA);
    const b = parseColorAndAlpha(tintPair.tintColorB);
    u.uTintColorA.value.set(a.color.r, a.color.g, a.color.b, a.alpha);
    u.uTintColorB.value.set(b.color.r, b.color.g, b.color.b, b.alpha);
    u.uTintLocalYRange.value.set(localYRange[0], localYRange[1]);
    u.uTintThicknessMinAlpha.value = params.tintThicknessMinAlpha;
    u.uTintThicknessMaxAlpha.value = params.tintThicknessMaxAlpha;
    u.uTintEnabled.value = tintEnabled ? 1 : 0;
    u.uDark.value = resolvedTheme === "dark" ? 1 : 0;
  }, [params, tintPair, tintEnabled, envMapBase, resolvedTheme, localYRange, isMobile]);

  useEffect(() => {
    matRef.current?.uniforms.uScreenResolutionPx.value.set(
      screenResolutionPx.x,
      screenResolutionPx.y
    );
  }, [screenResolutionPx]);

  const checkVisible = useCallback(() => {
    if (!section) return sectionName === "banner";
    const vh = scrollController.getViewportHeightPx();
    const top = scrollController.getScrollTopPx();
    return isSectionInViewport(section, top, vh);
  }, [section, sectionName]);

  const getRotProgress = useCallback(() => {
    if (!section) return { entry: 1, after: floatingMotion ? 1 : 0 };
    const vh = scrollController.getViewportHeightPx();
    const top = scrollController.getScrollTopPx();
    if (vh <= 0) return { entry: 1, after: floatingMotion ? 1 : 0 };
    const bottom = top + vh;
    const { topDocY } = readSectionContentLayout(section);
    const ratio = (bottom - topDocY) / (bottom - top);
    return {
      entry: THREE.MathUtils.clamp(ratio, 0, 1),
      after: THREE.MathUtils.clamp(ratio - 1, 0, 1),
    };
  }, [floatingMotion, section]);

  useFrame(() => {
    const u = matRef.current?.uniforms;
    if (u) {
      u.uSceneRefractionEnabled.value = sceneRefractionActiveRef.current ? 1 : 0;
    }
  }, 0);

  useFrame((state, delta) => {
    const vis = checkVisible();
    if (rootGroupRef.current && visibleRef.current !== vis) {
      visibleRef.current = vis;
      rootGroupRef.current.visible = vis;
    }
    if (onReady && !readyFiredRef.current) {
      readyFramesRef.current += 1;
      if (readyFramesRef.current >= 5) {
        readyFiredRef.current = true;
        onReady();
      }
    }
    if (!vis) return;

    if (rootGroupRef.current && section) {
      const z = modelPosition[2];
      const vpH = state.viewport.getCurrentViewport(
        state.camera,
        tmpVec.set(0, 0, z)
      ).height;
      const worldY = scrollSyncedWorldYFromAnchorDocY({
        anchorDocY: getSectionContentCenterDocY(section),
        scrollTopPx: scrollController.getScrollTopPx(),
        viewportHeightPx: scrollController.getViewportHeightPx(),
        viewportWorldHeight: vpH,
        scrollSyncFactor,
      });
      const floatY = floatActive
        ? getFloatOffset(state.clock.getElapsedTime())
        : 0;
      rootGroupRef.current.position.y = worldY + modelPosition[1] + floatY;
    }

    if (rotGroupRef.current) {
      const { entry, after } = getRotProgress();
      let rx = THREE.MathUtils.lerp(rotFrom[0], rotMid[0], entry);
      let ry = THREE.MathUtils.lerp(rotFrom[1], rotMid[1], entry);
      let rz = THREE.MathUtils.lerp(rotFrom[2], rotMid[2], entry);
      if (rotAfter) {
        rx = THREE.MathUtils.lerp(rx, rotAfter[0], after);
        ry = THREE.MathUtils.lerp(ry, rotAfter[1], after);
        rz = THREE.MathUtils.lerp(rz, rotAfter[2], after);
      }
      rotGroupRef.current.rotation.x = THREE.MathUtils.damp(
        rotGroupRef.current.rotation.x,
        rx,
        6,
        delta
      );
      rotGroupRef.current.rotation.y = THREE.MathUtils.damp(
        rotGroupRef.current.rotation.y,
        ry,
        6,
        delta
      );
      rotGroupRef.current.rotation.z = THREE.MathUtils.damp(
        rotGroupRef.current.rotation.z,
        rz,
        6,
        delta
      );
    }

    const { x, y } = lightTracker.update({
      uv: uvRef.current,
      inside: insideRef.current && !isMobile,
      camera: state.camera,
      delta,
    });
    matRef.current?.uniforms.uLight.value.set(x, y, lightZ);
  }, -2);

  if (!geometry) return null;

  return (
    <group ref={rootGroupRef} visible={false} position={modelPosition}>
      <group rotation={tiltRad}>
        <group ref={rotGroupRef} rotation={rotFrom}>
          <group rotation={invTiltRad}>
            <mesh ref={meshRef} geometry={geometry} scale={[scale, scale, scale]}>
              <shaderMaterial
                ref={matRef}
                vertexShader={GLASS_VERTEX_SHADER}
                fragmentShader={GLASS_FRAGMENT_SHADER}
                uniforms={uniforms}
                toneMapped={false}
                transparent
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function dustFallback(r: [number, number, number]) {
  return r;
}

export function GlassModel(props: Parameters<typeof GlassModelInner>[0]) {
  return (
    <Suspense fallback={null}>
      <GlassModelInner {...props} />
    </Suspense>
  );
}

const CURSOR_VERT_SHADER = `varying vec3 vWorldNormal;
varying vec3 vEyeVector;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPos;

  gl_Position = projectionMatrix * mvPosition;

  vWorldNormal = normalize(modelMatrix * vec4(normal, 0.0)).xyz;
  vEyeVector = normalize(worldPos.xyz - cameraPosition);
}`;

const CURSOR_FRAG_SHADER = `uniform vec3 iResolution;
uniform float iTime;
uniform float uScrollDuration;

uniform vec3 uAccentColor;
uniform vec3 uStripeColorA;
uniform vec3 uStripeColorB;
uniform float uStripeReveal;

uniform float uOpacity;
uniform vec3 uLight;
uniform float uShininess;
uniform float uDiffuseness;
uniform float uSpecularStrength;
uniform float uFresnelPower;
uniform float uFresnelStrength;
uniform vec3 uFresnelSideDir;

varying vec3 vWorldNormal;
varying vec3 vEyeVector;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

vec3 sampleHyperspace(vec2 fragCoord) {
  vec2 R = iResolution.xy;
  float baseScale = max(1.0, min(R.x, R.y));
  vec2 u = (fragCoord * 2.0 - R) / baseScale;

  float dur = max(uScrollDuration, 1e-4);
  float time = clamp(iTime, 0.0, dur);
  float t = clamp(time / dur, 0.0, 1.0);

  const float cellDensity = 100.0;
  vec2 polar = vec2(atan(u.y, u.x) / 3.0, length(u));
  float angleCoord = (6.0 - polar.x) * cellDensity;
  float angleId = floor(angleCoord) + 0.5;
  float angleCell = abs(fract(angleCoord) - 0.5);
  float radialCoord = (6.0 - polar.y) * cellDensity;
  vec2 q = vec2(angleId, radialCoord);

  float travel = smoothstep(0.0, 1.0, t);
  float keepProbability = mix(0.18, 1.0, travel);
  float scrollSpeed = mix(0.7, 3.6, travel);
  float trailLength = mix(2.7, 0.975, travel);
  float raySeq = fract((angleId + 0.5) * 0.61803398875);
  float keepEdge = 0.025;
  float keepMask = 1.0 - smoothstep(keepProbability - keepEdge, keepProbability + keepEdge, raySeq);

  float phaseBase = (q.y * 0.02 + q.x * 0.4) * fract(q.x * 0.61);
  vec4 spark = max(
    1.0 - fract(vec4(7.0, 6.0, 4.0, 0.0) * 0.02 + phaseBase + time * scrollSpeed) * trailLength,
    0.0
  );

  float channelMix = max(max(spark.r, spark.g), spark.b);
  float edge = max(fwidth(channelMix) * 1.5, 2.0 / max(iResolution.y, 1.0));
  float star = smoothstep(0.12 - edge, 0.12 + edge, channelMix);

  const float starThinness = 0.13;
  float thinEdge = max(fwidth(angleCell) * 1.5, 0.002);
  float thinMask = 1.0 - smoothstep(starThinness - thinEdge, starThinness + thinEdge, angleCell);
  star *= thinMask * keepMask;

  float radialBoost = pow(smoothstep(0.1, 1.0, polar.y), 1.25);
  float intensity = mix(0.0, 6.5, t * 1.2);

  float stripeBlend = hash21(vec2(angleId, 19.713));
  vec3 stripeRgb = mix(uStripeColorA, uStripeColorB, stripeBlend);

  vec3 hsvA = rgb2hsv(max(uStripeColorA, vec3(1e-5)));
  vec3 hsvB = rgb2hsv(max(uStripeColorB, vec3(1e-5)));
  float dh = abs(hsvA.x - hsvB.x);
  dh = min(dh, 1.0 - dh);
  float hueBand = clamp(dh * 1.25 + 0.04, 0.07, 0.24);

  vec3 hsv = rgb2hsv(max(stripeRgb, vec3(1e-5)));
  float idHash = hash21(vec2(angleId, 6.18));
  float idHash2 = hash21(vec2(angleId, 91.7));

  float scrollPhase = time * scrollSpeed;
  float hueAnim =
    sin(scrollPhase * 0.52 + angleId * 0.29 + idHash * 6.2831853) * (hueBand * 0.85);
  float hueStripe = (idHash - 0.5) * hueBand * 2.0;

  hsv.x = fract(hsv.x + hueStripe + hueAnim);
  hsv.y = clamp(hsv.y * mix(0.96, 1.06, idHash2), 0.0, 1.0);
  hsv.z = clamp(hsv.z * mix(0.97, 1.05, idHash), 0.0, 1.0);

  vec3 sparkColor = hsv2rgb(hsv);
  float pulse = mix(0.78, 1.0, smoothstep(0.14, 0.5, channelMix));
  sparkColor *= pulse;

  return intensity * radialBoost * sparkColor * star;
}

float fresnel(vec3 eyeDir, vec3 normal, float power) {
  float fresnelFactor = abs(dot(eyeDir, normal));
  float inversefresnelFactor = 1.0 - fresnelFactor;
  return pow(inversefresnelFactor, power);
}

float specular(vec3 light, vec3 normal, vec3 eyeDir, float shininess, float diffuseness) {
  vec3 lightVector = normalize(-light);
  vec3 halfVector = normalize(eyeDir + lightVector);

  float NdotL = dot(normal, lightVector);
  float NdotH = abs(dot(normal, halfVector));
  float kDiffuse = max(0.0, NdotL);

  float kSpecular = pow(NdotH, shininess);
  return kSpecular + kDiffuse * diffuseness;
}

void main() {
  vec2 fragCoord = gl_FragCoord.xy;
  vec3 stripes = sampleHyperspace(fragCoord);

  float reveal = clamp(uStripeReveal, 0.0, 1.0);

  float stripeLuma = dot(stripes, vec3(0.299, 0.587, 0.114));
  float darken = smoothstep(0.0, 0.88, reveal);
  vec3 darkBase = mix(uAccentColor, vec3(0.0), darken);
  float gapMask = (1.0 - smoothstep(0.035, 0.12, stripeLuma)) * reveal;
  float crackGuard = 1.0 - smoothstep(0.68, 0.94, reveal);
  vec3 rgb = darkBase + stripes * reveal + uAccentColor * gapMask * 0.07 * crackGuard;

  vec3 normal = normalize(vWorldNormal);
  if (!gl_FrontFacing) {
    normal = -normal;
  }
  vec3 eyeDir = normalize(vEyeVector);

  float glossMask = mix(1.0, smoothstep(0.1, 0.48, stripeLuma), reveal);

  float specularLight = specular(uLight, normal, eyeDir, uShininess, uDiffuseness);
  rgb += specularLight * uSpecularStrength * glossMask;

  float f = fresnel(eyeDir, normal, uFresnelPower);
  float sideDot = dot(normal, normalize(uFresnelSideDir));
  float sideMask = smoothstep(-0.5, 0.5, sideDot);
  rgb += f * sideMask * vec3(uFresnelStrength) * glossMask;

  float alpha = clamp(uOpacity, 0.0, 1.0);
  if (alpha <= 0.0001) discard;

  gl_FragColor = vec4(rgb, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function CursorHyperspaceModelInner({
  model = "/model/cursor.glb",
  targetRef,
  getTargetRect,
  refMarginPx = 120,
  accentColor = "#009dff",
  stripeColorA = "#009dff",
  stripeColorB = "#64c3ff",
  restScale = 0.1,
  scaleSmoothing = 32,
  maxScale,
  autoPeakPadding = 1.64,
  modelPosition = [0, 0, 0],
  rotationAxisTilt = [0, 0, 45],
  scaleSpinDegrees = 360,
}: {
  model?: string;
  targetRef: RefObject<HTMLElement | null>;
  getTargetRect: () => DOMRect | { left: number; top: number; width: number; height: number; right: number; bottom: number } | null;
  refMarginPx?: number;
  accentColor?: string;
  stripeColorA?: string;
  stripeColorB?: string;
  restScale?: number;
  scaleSmoothing?: number;
  maxScale?: number;
  autoPeakPadding?: number;
  modelPosition?: [number, number, number];
  rotationAxisTilt?: [number, number, number];
  scaleSpinDegrees?: number;
}) {
  const geometry = useMergedModelGeometry(model);
  const groupRef = useRef<THREE.Group | null>(null);
  const spinGroupRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const { size, gl, camera } = useThree();
  const { uvRef, insideRef } = usePointerPosition();
  const { resolvedTheme } = useThemeMode();
  const { controls } = useGlassSystem();
  const params = useMemo(
    () => resolveGlassUniformParams(controls, resolvedTheme),
    [controls, resolvedTheme]
  );
  const isMobile = useIsMobile();
  const lightTracker = useMemo(() => createPointerLightTracker(), []);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);

  const curScaleRef = useRef(restScale);
  const initializedScaleRef = useRef(false);
  const cachedTargetRectRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
    right: number;
    bottom: number;
  } | null>(null);
  const cachedCanvasBoxRef = useRef<{
    cssH: number;
    topY: number;
    bottomY: number;
  } | null>(null);
  const prevScrollRef = useRef({ top: 0, left: 0 });
  const frameTickRef = useRef(0);
  const lastLayoutKeyRef = useRef("");

  useEffect(() => {
    const resetCache = () => {
      cachedTargetRectRef.current = null;
      cachedCanvasBoxRef.current = null;
      lastLayoutKeyRef.current = "";
    };
    window.addEventListener("resize", resetCache);
    window.addEventListener("orientationchange", resetCache);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", resetCache);
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resetCache) : null;
    if (ro) {
      ro.observe(gl.domElement);
      if (gl.domElement.parentElement) ro.observe(gl.domElement.parentElement);
    }
    return () => {
      window.removeEventListener("resize", resetCache);
      window.removeEventListener("orientationchange", resetCache);
      vv?.removeEventListener("resize", resetCache);
      ro?.disconnect();
    };
  }, [gl]);

  const boundRadius = useMemo(() => {
    if (!geometry) return null;
    geometry.computeBoundingSphere();
    return { radius: Math.max(geometry.boundingSphere?.radius ?? 1, 1e-4) };
  }, [geometry]);

  const deg2rad = useCallback((d: number) => THREE.MathUtils.degToRad(d), []);
  const tiltRad = useMemo<[number, number, number]>(
    () => [
      deg2rad(rotationAxisTilt[0]),
      deg2rad(rotationAxisTilt[1]),
      deg2rad(rotationAxisTilt[2]),
    ],
    [rotationAxisTilt, deg2rad]
  );
  const invTiltRad = useMemo<[number, number, number]>(
    () => [-tiltRad[0], -tiltRad[1], -tiltRad[2]],
    [tiltRad]
  );
  const spinRad = useMemo(() => deg2rad(scaleSpinDegrees), [scaleSpinDegrees, deg2rad]);

  const uniforms = useMemo(
    () => ({
      iResolution: { value: new THREE.Vector3(1, 1, 1) },
      iTime: { value: 0 },
      uScrollDuration: { value: 2 },
      uOpacity: { value: 1 },
      uAccentColor: { value: new THREE.Color(accentColor) },
      uStripeColorA: { value: new THREE.Color(stripeColorA) },
      uStripeColorB: { value: new THREE.Color(stripeColorB) },
      uStripeReveal: { value: 0 },
      uLight: { value: new THREE.Vector3(4, 9, 0.5) },
      uShininess: { value: 40 },
      uDiffuseness: { value: 0.1 },
      uSpecularStrength: { value: 1.2 },
      uFresnelPower: { value: 6 },
      uFresnelStrength: { value: 1 },
      uFresnelSideDir: { value: new THREE.Vector3(-1, 0.3, 1) },
    }),
    [accentColor, stripeColorA, stripeColorB]
  );

  useLayoutEffect(() => {
    const u = matRef.current?.uniforms;
    if (!u) return;
    u.uDiffuseness.value = params.diffuseness;
    u.uShininess.value = params.shininess;
    u.uFresnelPower.value = params.fresnelPower;
    u.uSpecularStrength.value = params.specularStrength;
    u.uFresnelStrength.value = params.fresnelStrength;
    u.uFresnelSideDir.value.set(...params.fresnelSideDir);
  }, [params]);

  useEffect(() => {
    const u = matRef.current?.uniforms;
    if (!u) return;
    u.uAccentColor.value.set(accentColor);
    u.uStripeColorA.value.set(stripeColorA);
    u.uStripeColorB.value.set(stripeColorB);
  }, [accentColor, stripeColorA, stripeColorB]);

  useEffect(() => () => hyperspaceStore.reset(), []);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    const mesh = meshRef.current;
    const u = matRef.current?.uniforms;
    if (!grp || !mesh || !boundRadius || !u) return;

    const [px, py, pz] = modelPosition;
    const dpr = Math.max(1, gl.getPixelRatio());
    const canvasRect = gl.domElement.getBoundingClientRect();
    const vv = window.visualViewport ?? null;
    const key = [
      Math.round(canvasRect.top),
      Math.round(canvasRect.left),
      Math.round(canvasRect.width),
      Math.round(canvasRect.height),
      dpr,
      Math.round(size.width),
      Math.round(size.height),
      vv ? Math.round(100 * vv.height) / 100 : -1,
      vv ? Math.round(100 * vv.offsetTop) / 100 : -1,
      vv ? Math.round(1000 * vv.scale) / 1000 : -1,
    ].join("|");

    if (key !== lastLayoutKeyRef.current) {
      lastLayoutKeyRef.current = key;
      cachedCanvasBoxRef.current = null;
      cachedTargetRectRef.current = null;
    }

    if (!cachedCanvasBoxRef.current) {
      const r = gl.domElement.getBoundingClientRect();
      const cssH = Math.max(1, r.height > 0 ? r.height : size.height);
      const topY = r.height > 0 ? r.top : 0;
      const bottomY = r.height > 0 ? r.bottom : topY + cssH;
      cachedCanvasBoxRef.current = { cssH, topY, bottomY };
    }

    const { cssH, topY, bottomY } = cachedCanvasBoxRef.current;
    const cssW = Math.max(1, size.width);
    const targetEl = targetRef.current;
    const scrollTop = scrollController.getScrollTopPx();
    const scrollLeft = scrollController.getScrollLeftPx();

    let rect = null;
    if (targetEl) {
      const tick = frameTickRef.current++;
      if (cachedTargetRectRef.current && tick % 12 !== 0) {
        const dy = scrollTop - prevScrollRef.current.top;
        const dx = scrollLeft - prevScrollRef.current.left;
        prevScrollRef.current = { top: scrollTop, left: scrollLeft };
        if (dy !== 0 || dx !== 0) {
          cachedTargetRectRef.current.top -= dy;
          cachedTargetRectRef.current.bottom -= dy;
          cachedTargetRectRef.current.left -= dx;
          cachedTargetRectRef.current.right -= dx;
        }
      } else {
        const r = targetEl.getBoundingClientRect();
        cachedTargetRectRef.current = {
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          right: r.right,
          bottom: r.bottom,
        };
        prevScrollRef.current = { top: scrollTop, left: scrollLeft };
      }
      rect = cachedTargetRectRef.current;
    } else {
      cachedTargetRectRef.current = null;
      rect = getTargetRect();
    }

    if (!targetEl || !rect || rect.width <= 0 || rect.height <= 0) {
      grp.visible = false;
      hyperspaceStore.reset();
      return;
    }

    const nearPad = Math.max(2 * refMarginPx, 480);
    const centerY = topY + 0.5 * cssH;
    const vp = state.viewport.getCurrentViewport(camera, tmpVec.set(px, py, pz));

    const shrinkEnd = centerY + refMarginPx - rect.height;
    const shrinkStart = Math.min(bottomY, shrinkEnd + Math.max(1, cssH));
    const shrinkT =
      rect.top <= shrinkEnd
        ? 1
        : rect.top >= shrinkStart
        ? 0
        : 1 - THREE.MathUtils.smoothstep(rect.top, shrinkEnd, shrinkStart);
    const beforeShrink = rect.top > shrinkStart;
    const shrinking = rect.top <= shrinkStart && rect.top > shrinkEnd;

    const minCutoff = Math.min(
      0.35 * cssH,
      ((boundRadius.radius * restScale * cssH) / Math.max(vp.height, 1e-4)) * 0.45
    );
    const pastTop = rect.bottom < -minCutoff;
    const isVisible =
      rect.top < bottomY + nearPad && rect.bottom > -(6 * refMarginPx) && !pastTop;

    grp.visible = isVisible;
    if (!isVisible) {
      hyperspaceStore.reset();
      return;
    }

    const resH = Math.max(1, size.height);
    u.iResolution.value.set(cssW * dpr, resH * dpr, 1);
    const totalScroll = Math.max(1, bottomY + rect.height);
    u.iTime.value =
      2 * THREE.MathUtils.clamp((bottomY - rect.top) / totalScroll, 0, 1);

    const growProgress = THREE.MathUtils.smoothstep(
      THREE.MathUtils.clamp((centerY - (rect.top + refMarginPx)) / Math.max(1, cssH), 0, 1),
      0,
      1
    );

    const topPinnedY = rect.top + refMarginPx;
    const botPinnedY = rect.bottom - refMarginPx;
    const screenY =
      ((beforeShrink
        ? Math.max(centerY, topPinnedY)
        : shrinking
        ? centerY
        : Math.min(centerY, botPinnedY)) -
        topY) /
      cssH;

    grp.position.set(px, (0.5 - screenY) * vp.height + py, pz);

    const fullScale = Math.hypot(vp.width, vp.height) * autoPeakPadding / boundRadius.radius;
    const peakScale = maxScale ?? fullScale;
    const grown = THREE.MathUtils.lerp(restScale, peakScale, growProgress);
    const targetScale = beforeShrink
      ? grown
      : shrinking
      ? THREE.MathUtils.lerp(grown, restScale, shrinkT)
      : restScale;

    let appliedScale: number;
    if (scaleSmoothing <= 0) {
      appliedScale = targetScale;
      curScaleRef.current = targetScale;
    } else if (initializedScaleRef.current) {
      curScaleRef.current = THREE.MathUtils.damp(
        curScaleRef.current,
        targetScale,
        scaleSmoothing,
        delta
      );
      appliedScale = curScaleRef.current;
    } else {
      initializedScaleRef.current = true;
      appliedScale = targetScale;
      curScaleRef.current = targetScale;
    }

    mesh.scale.setScalar(appliedScale);
    const span = Math.max(peakScale - restScale, 1e-6);
    const scaleT = THREE.MathUtils.clamp((appliedScale - restScale) / span, 0, 1);
    u.uStripeReveal.value = scaleT;
    hyperspaceStore.setDampedScaleT(scaleT);

    let spinAngle = 0;
    if (shrinking) {
      spinAngle =
        spinRad + THREE.MathUtils.clamp((shrinkT - 0.6) / 0.4, 0, 1) * spinRad;
    } else if (beforeShrink) {
      spinAngle = THREE.MathUtils.clamp(scaleT / 0.4, 0, 1) * spinRad;
    }
    if (spinGroupRef.current) {
      spinGroupRef.current.rotation.set(0, spinAngle, 0);
    }

    const { x, y } = lightTracker.update({
      uv: uvRef.current,
      inside: insideRef.current && !isMobile,
      camera,
      delta,
    });
    u.uLight.value.set(x, y, controls.lightZ as number);
  }, -2);

  if (!geometry) return null;

  return (
    <group ref={groupRef} visible={false}>
      <group rotation={tiltRad}>
        <group ref={spinGroupRef}>
          <group rotation={invTiltRad}>
            <mesh
              ref={meshRef}
              geometry={geometry}
              renderOrder={12}
              frustumCulled={false}
              scale={[restScale, restScale, restScale]}
            >
              <shaderMaterial
                ref={matRef}
                vertexShader={CURSOR_VERT_SHADER}
                fragmentShader={CURSOR_FRAG_SHADER}
                uniforms={uniforms}
                transparent
                depthWrite={false}
                depthTest
                toneMapped={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

export function CursorHyperspaceModel(
  props: Parameters<typeof CursorHyperspaceModelInner>[0]
) {
  return (
    <Suspense fallback={null}>
      <CursorHyperspaceModelInner {...props} />
    </Suspense>
  );
}
