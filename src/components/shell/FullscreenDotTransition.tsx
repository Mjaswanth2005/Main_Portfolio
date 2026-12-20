"use client";

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import type { RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, Effect } from "postprocessing";
import * as THREE from "three";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import {
  useFullscreenTransitionController,
  useRouteTransitionController,
} from "@/components/providers/FullscreenTransitionProvider";
import { useShellMedia } from "@/components/providers/ShellMediaProvider";

const THEME_OVERLAY_COLORS: [string, string] = ["#191b1b", "#efede7"];

function easeCubic66(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const ax = -3 * 0.65 - 1.98;
  const bx = -0.98 - ax;
  const sampleX = (u: number) => ((bx * u + ax) * u + 1.98) * u;
  const slopeX = (u: number) => (3 * bx * u + 2 * ax) * u + 1.98;

  let u = t;
  for (let i = 0; i < 8; i++) {
    const err = sampleX(u) - t;
    const d = slopeX(u);
    if (Math.abs(err) < 1e-7) break;
    if (Math.abs(d) < 1e-7) break;
    u -= err / d;
  }
  let lo = 0;
  let hi = 1;
  if (Math.abs(sampleX(u) - t) >= 1e-7) {
    u = t;
    while (lo < hi) {
      const val = sampleX(u);
      if (Math.abs(val - t) < 1e-7) break;
      if (t > val) lo = u;
      else hi = u;
      u = (hi + lo) / 2;
    }
  }
  return (-2 * u + 3) * u * u;
}

const MASK_VERTEX_SHADER = `varying vec2 vUv;

void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const MASK_FRAGMENT_SHADER = `precision highp float;

uniform vec3 uColor;
uniform float uFeather;
uniform float uAspect;
uniform float uHoleRadius;
uniform float uProgress;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  if (uAspect > 1.0) {
    p.x *= uAspect;
  } else {
    p.y /= max(uAspect, 0.0001);
  }

  float d = length(p);
  float edge = max(uFeather, uHoleRadius * 0.12);
  float alphaHole = smoothstep(uHoleRadius, uHoleRadius + edge, d);
  float fillMix = smoothstep(0.92, 1.0, uProgress);
  float alpha = mix(alphaHole, 1.0, fillMix);
  gl_FragColor = vec4(uColor * alpha, alpha);
  #include <colorspace_fragment>
}
`;

const DOTS_FRAGMENT_SHADER = `uniform float pixelSize;

uniform float uFeather;
uniform float uAspect;
uniform float uHoleRadius;
uniform float uProgress;
uniform vec3 uOverlayColor;

void dotsMainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 normalizedPixelSize = pixelSize / resolution;
    float a = clamp(inputColor.a, 0.0, 1.0);

    vec2 cellUV = fract(uv / normalizedPixelSize);
    float radius = 0.8 * a;
    vec2 circleCenter = vec2(0.5, 0.5);

    float distanceFromCenter = distance(cellUV, circleCenter);
    float aa = fwidth(distanceFromCenter) * 1.5;
    float circleMask = smoothstep(radius, radius - aa, distanceFromCenter);

    outputColor = vec4(vec3(circleMask), circleMask);
}

float radialMaskAlpha(vec2 uv) {
  vec2 p = uv * 2.0 - 1.0;
  if (uAspect > 1.0) {
    p.x *= uAspect;
  } else {
    p.y /= max(uAspect, 0.0001);
  }

  float d = length(p);
  float edge = max(uFeather, uHoleRadius * 0.12);
  float alphaHole = smoothstep(uHoleRadius, uHoleRadius + edge, d);
  float fillMix = smoothstep(0.92, 1.0, uProgress);
  return mix(alphaHole, 1.0, fillMix);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 normalizedPixelSize = pixelSize / resolution;
  vec2 cellId = floor(uv / normalizedPixelSize);
  vec2 uvCellCenter = (cellId + vec2(0.5)) * normalizedPixelSize;
  float cellAlpha = clamp(radialMaskAlpha(uvCellCenter), 0.0, 1.0);

  vec4 dotOut;
  dotsMainImage(vec4(0.0, 0.0, 0.0, cellAlpha), uv, dotOut);
  float dotMask = clamp(dotOut.a, 0.0, 1.0);

  float finalAlpha = dotMask;
  vec3 outRgb = uOverlayColor * finalAlpha;
  outputColor = vec4(outRgb, finalAlpha);
}
`;

class MaskedDotsEffect extends Effect {
  pixelSize: number;
  feather: number;
  aspect: number;
  holeRadius: number;
  progress: number;
  overlayColor: THREE.Color;
  private _uPixelSize: THREE.Uniform<number>;
  private _uFeather: THREE.Uniform<number>;
  private _uAspect: THREE.Uniform<number>;
  private _uHoleRadius: THREE.Uniform<number>;
  private _uProgress: THREE.Uniform<number>;
  private _uOverlayColor: THREE.Uniform<THREE.Color>;
  private _dirty = true;

  constructor({
    pixelSize = 32,
    feather = 0.5,
    aspect = 1,
    holeRadius = 2,
    progress = 0,
    overlayColor = new THREE.Color(1, 1, 1),
  } = {}) {
    const uniforms = new Map<string, THREE.Uniform>([
      ["pixelSize", new THREE.Uniform(pixelSize)],
      ["uFeather", new THREE.Uniform(feather)],
      ["uAspect", new THREE.Uniform(aspect)],
      ["uHoleRadius", new THREE.Uniform(holeRadius)],
      ["uProgress", new THREE.Uniform(progress)],
      ["uOverlayColor", new THREE.Uniform(overlayColor.clone())],
    ]);

    super("MaskedDotsEffect", DOTS_FRAGMENT_SHADER, {
      uniforms,
      blendFunction: BlendFunction.SRC,
    });

    this.pixelSize = pixelSize;
    this.feather = feather;
    this.aspect = aspect;
    this.holeRadius = holeRadius;
    this.progress = progress;
    this.overlayColor = overlayColor.clone();

    this._uPixelSize = uniforms.get("pixelSize") as THREE.Uniform<number>;
    this._uFeather = uniforms.get("uFeather") as THREE.Uniform<number>;
    this._uAspect = uniforms.get("uAspect") as THREE.Uniform<number>;
    this._uHoleRadius = uniforms.get("uHoleRadius") as THREE.Uniform<number>;
    this._uProgress = uniforms.get("uProgress") as THREE.Uniform<number>;
    this._uOverlayColor = uniforms.get(
      "uOverlayColor"
    ) as THREE.Uniform<THREE.Color>;
  }

  setParams(params: {
    pixelSize?: number;
    feather?: number;
    aspect?: number;
    holeRadius?: number;
    progress?: number;
    overlayColor?: THREE.Color;
  }) {
    let dirty = false;
    if (
      typeof params.pixelSize === "number" &&
      params.pixelSize !== this.pixelSize
    ) {
      this.pixelSize = params.pixelSize;
      dirty = true;
    }
    if (typeof params.feather === "number" && params.feather !== this.feather) {
      this.feather = params.feather;
      dirty = true;
    }
    if (typeof params.aspect === "number" && params.aspect !== this.aspect) {
      this.aspect = params.aspect;
      dirty = true;
    }
    if (
      typeof params.holeRadius === "number" &&
      params.holeRadius !== this.holeRadius
    ) {
      this.holeRadius = params.holeRadius;
      dirty = true;
    }
    if (
      typeof params.progress === "number" &&
      params.progress !== this.progress
    ) {
      this.progress = params.progress;
      dirty = true;
    }
    if (
      params.overlayColor &&
      !this.overlayColor.equals(params.overlayColor)
    ) {
      this.overlayColor.copy(params.overlayColor);
      dirty = true;
    }
    if (dirty) this._dirty = true;
  }

  update() {
    if (!this._dirty) return;
    this._dirty = false;
    this._uPixelSize.value = this.pixelSize;
    this._uFeather.value = this.feather;
    this._uAspect.value = this.aspect;
    this._uHoleRadius.value = this.holeRadius;
    this._uProgress.value = this.progress;
    this._uOverlayColor.value.copy(this.overlayColor);
  }
}

function RadialMaskPlane({
  open,
  duration,
  initialProgress,
  resetKey,
  onComplete,
  materialRef,
}: {
  open: boolean;
  duration: number;
  initialProgress?: number;
  resetKey: string;
  onComplete?: (wasOpen: boolean) => void;
  materialRef?: RefObject<THREE.ShaderMaterial | null>;
}) {
  const { resolvedTheme } = useThemeMode();
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const localRef = useRef<THREE.ShaderMaterial | null>(null);
  const matRef = materialRef ?? localRef;

  const [darkHex, lightHex] = THEME_OVERLAY_COLORS;
  const activeHex = resolvedTheme === "dark" ? darkHex : lightHex;

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color() },
      uFeather: { value: 0.8 },
      uAspect: { value: 1 },
      uHoleRadius: { value: 2 },
      uProgress: { value: 0 },
    }),
    []
  );

  const maxRadius = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    const maxDim = Math.max(aspect, 1 / aspect);
    return Math.sqrt(maxDim * maxDim + 1);
  }, [size.width, size.height]);

  useEffect(() => {
    invalidate();
  }, [activeHex, invalidate]);

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uAspect.value =
        size.width / Math.max(1, size.height);
    }
  }, [size.width, size.height, matRef]);

  const progressRef = useRef(0);
  const startTimeRef = useRef<number | null>(null);
  const fromRef = useRef(0);
  const toRef = useRef(0);
  const doneRef = useRef(false);
  const initializedRef = useRef(false);

  useLayoutEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (typeof initialProgress !== "number") return;
    const clamped = THREE.MathUtils.clamp(initialProgress, 0, 1);
    progressRef.current = clamped;
    fromRef.current = clamped;
    const radius = THREE.MathUtils.lerp(maxRadius, 0, clamped);
    if (matRef.current) {
      matRef.current.uniforms.uHoleRadius.value = radius;
      matRef.current.uniforms.uProgress.value = clamped;
    }
  }, [initialProgress, maxRadius, matRef]);

  useLayoutEffect(() => {
    fromRef.current = progressRef.current;
    toRef.current = open ? 1 : 0;
    startTimeRef.current = null;
    doneRef.current = false;
    invalidate();
  }, [open, resetKey, invalidate]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (startTimeRef.current === null) startTimeRef.current = t;
    const dt = t - startTimeRef.current;
    const raw = THREE.MathUtils.clamp(dt / Math.max(1e-6, duration), 0, 1);
    const eased = easeCubic66(raw);
    progressRef.current = THREE.MathUtils.lerp(
      fromRef.current,
      toRef.current,
      eased
    );
    const radius = THREE.MathUtils.lerp(maxRadius, 0, progressRef.current);

    if (matRef.current) {
      matRef.current.uniforms.uHoleRadius.value = radius;
      matRef.current.uniforms.uProgress.value = progressRef.current;
      matRef.current.uniforms.uColor.value.set(activeHex);
    }

    if (!doneRef.current && raw >= 1 - 1e-6) {
      doneRef.current = true;
      onComplete?.(open);
    }
    if (!doneRef.current && raw < 1 - 1e-6) {
      state.invalidate();
    }
  });

  return (
    <mesh renderOrder={2000} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        transparent
        premultipliedAlpha
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        uniforms={uniforms}
        vertexShader={MASK_VERTEX_SHADER}
        fragmentShader={MASK_FRAGMENT_SHADER}
      />
    </mesh>
  );
}

function MaskedDotsComposer({
  maskMaterialRef,
  pixelSize,
}: {
  maskMaterialRef: RefObject<THREE.ShaderMaterial | null>;
  pixelSize: number;
}) {
  const effect = useMemo(() => new MaskedDotsEffect(), []);
  const dpr = useThree((s) => s.viewport.dpr);

  useEffect(() => {
    return () => {
      effect.dispose();
    };
  }, [effect]);

  useFrame(() => {
    const mat = maskMaterialRef.current;
    if (!mat) return;
    effect.setParams({
      pixelSize: pixelSize * dpr,
      feather: mat.uniforms.uFeather.value,
      aspect: mat.uniforms.uAspect.value,
      holeRadius: mat.uniforms.uHoleRadius.value,
      progress: mat.uniforms.uProgress.value,
      overlayColor: mat.uniforms.uColor.value,
    });
  }, 1);

  return (
    <EffectComposer
      multisampling={0}
      autoClear
      renderPriority={999}
      frameBufferType={THREE.HalfFloatType}
    >
      <primitive object={effect} />
    </EffectComposer>
  );
}

const DEFAULT_ROUTE_POLICY = {
  entryLoading: { enabled: false },
  routeLoading: { enabled: false },
};

const ROUTE_POLICIES: Record<
  string,
  { entryLoading?: { enabled?: boolean }; routeLoading?: { enabled?: boolean } }
> = {
  "/": {
    entryLoading: { enabled: true },
    routeLoading: { enabled: true },
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function getRoutePolicy(path: string | null) {
  const entry = path ? ROUTE_POLICIES[path] : undefined;
  return {
    entryLoading: {
      enabled:
        entry?.entryLoading?.enabled ??
        DEFAULT_ROUTE_POLICY.entryLoading.enabled,
    },
    routeLoading: {
      enabled:
        entry?.routeLoading?.enabled ??
        DEFAULT_ROUTE_POLICY.routeLoading.enabled,
    },
  };
}

function parseTargetPathname(href: string | null): string | null {
  if (!href) return null;
  if (href.startsWith("/")) {
    const [path] = href.split("?");
    return path || "/";
  }
  try {
    return new URL(href, window.location.origin).pathname || "/";
  } catch {
    return null;
  }
}

function EntryProgressBar({
  progress,
  fading,
}: {
  progress: number;
  fading: boolean;
}) {
  const clamped = clamp(progress, 0, 100);
  return (
    <div
      className={`left-1/2 top-1/2 z-40 fixed flex h-4 w-[140px] -translate-x-1/2 -translate-y-1/2 items-center justify-center pointer-events-none ${fading ? "opacity-0" : "opacity-100"}`}
      style={{ transition: "opacity 250ms cubic-bezier(0.25, 1, 0.5, 1)" }}
      aria-hidden="true"
    >
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-l3">
        <div
          className="absolute inset-y-0 left-0 w-full rounded-full bg-l1"
          style={{
            transform: `scaleX(${clamped / 100})`,
            transformOrigin: "left center",
            transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
            willChange: "transform",
          }}
        />
      </div>
    </div>
  );
}

type TransitionState =
  | { mode: "entry"; phase: "wait" | "reveal" }
  | { mode: "route"; phase: "cover" | "wait" | "reveal" }
  | { mode: "idle"; phase?: undefined };

interface ReducerState {
  transition: TransitionState;
  shouldRenderCanvas: boolean;
}

type Action =
  | { type: "transition"; transition: TransitionState }
  | { type: "canvas/set"; value: boolean }
  | { type: "canvas/ensure" };

function reducer(state: ReducerState, action: Action): ReducerState {
  switch (action.type) {
    case "transition":
      return { ...state, transition: action.transition };
    case "canvas/set":
      return { ...state, shouldRenderCanvas: action.value };
    case "canvas/ensure":
      return state.shouldRenderCanvas
        ? state
        : { ...state, shouldRenderCanvas: true };
    default:
      return state;
  }
}

export default function FullscreenDotTransition() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    targetHref,
    navigationReplace,
    clearNavigation,
    readyToLoadHeavy,
    heavyLoadProgress,
    setAllowScrambleLines,
  } = useRouteTransitionController();
  const { menuOpen } = useFullscreenTransitionController();
  const { fontsReady } = useShellMedia();

  const routeMetaRef = useRef<{
    routeFromPath: string | null;
    coverDone: boolean;
  }>({ routeFromPath: null, coverDone: false });

  const [{ transition, shouldRenderCanvas }, dispatch] = useReducer(reducer, {
    transition: { mode: "entry", phase: "wait" },
    shouldRenderCanvas: true,
  });

  const currentPolicy = useMemo(() => getRoutePolicy(pathname), [pathname]);
  const targetPath = useMemo(() => parseTargetPathname(targetHref), [targetHref]);
  const targetPolicy = useMemo(
    () => (targetPath ? getRoutePolicy(targetPath) : currentPolicy),
    [targetPath, currentPolicy]
  );

  const [barFading, setBarFading] = useState(false);
  const [barHidden, setBarHidden] = useState(false);

  const heavyClamped = clamp(heavyLoadProgress, 0, 100);
  const entryProgress = useMemo(() => {
    return currentPolicy.entryLoading.enabled
      ? clamp((fontsReady ? 50 : 0) + (heavyClamped / 100) * 50, 0, 100)
      : heavyClamped;
  }, [currentPolicy.entryLoading.enabled, fontsReady, heavyClamped]);

  const showProgressBar =
    transition.mode === "entry" &&
    currentPolicy.entryLoading.enabled &&
    (transition.phase === "wait" || transition.phase === "reveal") &&
    !barHidden;

  const maskStateKey =
    transition.mode === "idle"
      ? "idle"
      : `${transition.mode}:${transition.phase}`;
  const resetKey = `${maskStateKey}:${targetHref ?? ""}:${menuOpen ? "1" : "0"}`;

  useEffect(() => {
    if (targetHref && transition.mode === "idle") {
      routeMetaRef.current.routeFromPath = pathname;
      routeMetaRef.current.coverDone = false;
      dispatch({
        type: "transition",
        transition: { mode: "route", phase: "cover" },
      });
    }
  }, [targetHref, transition.mode, pathname]);

  useEffect(() => {
    if (
      transition.mode === "entry" &&
      transition.phase === "wait" &&
      (!currentPolicy.entryLoading.enabled || (readyToLoadHeavy && fontsReady))
    ) {
      dispatch({
        type: "transition",
        transition: { mode: "entry", phase: "reveal" },
      });
    }
  }, [transition, readyToLoadHeavy, fontsReady, currentPolicy]);

  useEffect(() => {
    if (
      transition.mode === "route" &&
      transition.phase === "wait" &&
      routeMetaRef.current.coverDone &&
      routeMetaRef.current.routeFromPath &&
      pathname !== routeMetaRef.current.routeFromPath &&
      (!targetPolicy.routeLoading.enabled || (readyToLoadHeavy && fontsReady))
    ) {
      dispatch({
        type: "transition",
        transition: { mode: "route", phase: "reveal" },
      });
    }
  }, [transition, readyToLoadHeavy, fontsReady, pathname, targetPolicy]);

  useEffect(() => {
    if (!showProgressBar || barFading || entryProgress < 100) return;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const fadeTimer = setTimeout(() => {
      setBarFading(true);
      hideTimer = setTimeout(() => setBarHidden(true), 250);
    }, 250);
    return () => {
      clearTimeout(fadeTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [entryProgress, showProgressBar, barFading]);

  useEffect(() => {
    if (menuOpen || transition.mode !== "idle") {
      dispatch({ type: "canvas/ensure" });
    }
  }, [menuOpen, transition.mode]);

  useEffect(() => {
    if (transition.mode === "idle") {
      setAllowScrambleLines(true);
      return;
    }
    if (transition.phase !== "reveal") return;
    const timer = setTimeout(() => setAllowScrambleLines(true), 100);
    return () => clearTimeout(timer);
  }, [transition, setAllowScrambleLines]);

  const maskOpen =
    transition.mode === "idle" ? menuOpen : transition.phase !== "reveal";
  const initialProgress =
    transition.mode === "entry" && transition.phase === "wait" ? 1 : undefined;

  const shouldListenComplete =
    (transition.mode === "route" && transition.phase === "cover") ||
    (transition.mode === "entry" && transition.phase === "reveal") ||
    (transition.mode === "route" && transition.phase === "reveal") ||
    transition.mode === "idle";

  const handleComplete = shouldListenComplete
    ? (wasOpen: boolean) => {
        if (wasOpen && transition.mode === "route" && transition.phase === "cover") {
          routeMetaRef.current.coverDone = true;
          if (targetHref) {
            setAllowScrambleLines(false);
            if (navigationReplace) router.replace(targetHref);
            else router.push(targetHref);
            dispatch({
              type: "transition",
              transition: { mode: "route", phase: "wait" },
            });
          }
        }
        if (!wasOpen && transition.mode !== "idle" && transition.phase === "reveal") {
          dispatch({ type: "transition", transition: { mode: "idle" } });
          clearNavigation();
          routeMetaRef.current.routeFromPath = null;
          routeMetaRef.current.coverDone = false;
          if (!menuOpen) dispatch({ type: "canvas/set", value: false });
        }
        if (!wasOpen && transition.mode === "idle" && !menuOpen) {
          dispatch({ type: "canvas/set", value: false });
        }
      }
    : undefined;

  const maskMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const renderCanvas = shouldRenderCanvas || transition.mode !== "idle" || menuOpen;

  return (
    <>
      {renderCanvas && (
        <Canvas
          dpr={[1, 2]}
          frameloop="demand"
          gl={{
            alpha: true,
            antialias: false,
            premultipliedAlpha: true,
            depth: false,
            stencil: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: false,
          }}
          className="z-30 fixed inset-0 pointer-events-none"
        >
          <RadialMaskPlane
            open={maskOpen}
            duration={0.8}
            initialProgress={initialProgress}
            resetKey={resetKey}
            onComplete={handleComplete}
            materialRef={maskMaterialRef}
          />
          <MaskedDotsComposer maskMaterialRef={maskMaterialRef} pixelSize={16} />
        </Canvas>
      )}
      {showProgressBar && (
        <EntryProgressBar progress={entryProgress} fading={barFading} />
      )}
    </>
  );
}
