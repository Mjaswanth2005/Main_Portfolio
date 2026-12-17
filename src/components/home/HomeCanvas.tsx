"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { folder, useControls } from "leva";
import { usePointerPosition } from "@/components/providers/PointerProvider";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";
import { useIsMobile } from "@/lib/hyperspace-store";
import { scrollController } from "@/lib/scroll-store";
import {
  OVERLAY_THRESHOLDS,
  beginSectionLayoutFrame,
  findSection,
  getOverlayProgress,
} from "@/components/home/scene-helpers";
import type { SectionRectInfo } from "@/components/home/scene-helpers";
import { DotOverlayLayer, SkyBackground } from "@/components/home/SkyBackground";
import {
  CursorHyperspaceModel,
  GlassMaterialControlsProvider,
  GlassModel,
} from "@/components/home/GlassSystem";
import {
  DomWorkPlane,
  StickersInstanced,
} from "@/components/home/StickersAndPlanes";
import { PostEffectsComposer } from "@/components/home/PostEffects";
import type { DomWorkPlaneTarget } from "@/components/home/SelectedWork";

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
    if (Math.abs(err) < 1e-7 || Math.abs(d) < 1e-7) break;
    u -= err / d;
  }
  return (-2 * u + 3) * u * u;
}

function LayoutFrameStarter() {
  useFrame(() => {
    beginSectionLayoutFrame();
  }, -1000);
  return null;
}

const DESKTOP_Z = { min: 24, max: 32 };
const MOBILE_Z = { min: 24, max: 32 };

function CameraRig({
  cameraRef,
  parallaxEnabled,
  parallaxStrength,
  parallaxLag,
  parallaxRotate,
  leaveParallaxLag,
  ready,
}: {
  cameraRef: RefObject<THREE.PerspectiveCamera | null>;
  parallaxEnabled: boolean;
  parallaxStrength: number;
  parallaxLag: number;
  parallaxRotate: number;
  leaveParallaxLag: number;
  ready: boolean;
}) {
  const size = useThree((s) => s.size);
  const { uvRef, insideRef } = usePointerPosition();
  const isMobile = useIsMobile();

  const basePosRef = useRef<THREE.Vector2 | null>(null);
  const curOffsetRef = useRef(new THREE.Vector3());
  const curLookRef = useRef(new THREE.Vector3());
  const targetOffset = useMemo(() => new THREE.Vector3(), []);
  const targetLook = useMemo(() => new THREE.Vector3(), []);
  const zeroVec = useMemo(() => new THREE.Vector3(), []);
  const curZRef = useRef(DESKTOP_Z.min);
  const entryAnimRef = useRef(0);

  const zRange = useMemo(
    () => (size.width >= 1024 ? DESKTOP_Z : MOBILE_Z),
    [size.width]
  );
  const baseFov = useMemo(() => (size.width >= 1024 ? 60 : 38), [size.width]);

  useEffect(() => {
    const t = THREE.MathUtils.clamp(getOverlayProgress(), 0, 1);
    curZRef.current = THREE.MathUtils.lerp(zRange.min, zRange.max, t);
  }, [zRange]);

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    const aspect = size.width / size.height;
    const horiz =
      2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) / aspect);
    const fov = THREE.MathUtils.radToDeg(horiz);
    if (
      Math.abs(cam.fov - fov) > 1e-4 ||
      Math.abs(cam.aspect - aspect) > 1e-6
    ) {
      cam.fov = fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }, [size, baseFov, cameraRef]);

  useFrame((_, delta) => {
    const cam = cameraRef.current;
    if (!cam) return;
    if (!basePosRef.current) {
      basePosRef.current = new THREE.Vector2(cam.position.x, cam.position.y);
    }

    const t = THREE.MathUtils.clamp(getOverlayProgress(), 0, 1);
    curZRef.current = THREE.MathUtils.lerp(zRange.min, zRange.max, t);
    entryAnimRef.current = ready
      ? Math.min(entryAnimRef.current + delta / 1.2, 1)
      : 0;
    cam.position.z = THREE.MathUtils.lerp(
      curZRef.current + 8,
      curZRef.current,
      easeCubic66(entryAnimRef.current)
    );

    if (parallaxEnabled && basePosRef.current && !isMobile) {
      const dx = (0.5 - uvRef.current.x) * 2;
      const dy = (0.5 - uvRef.current.y) * 2;
      targetOffset.set(dx * parallaxStrength, dy * parallaxStrength * 0.6, 0);
      targetLook.set(
        -targetOffset.x * parallaxRotate,
        -targetOffset.y * parallaxRotate,
        0
      );
      const lag = insideRef.current ? parallaxLag : leaveParallaxLag;
      curOffsetRef.current.lerp(targetOffset, lag);
      curLookRef.current.lerp(targetLook, lag);
      cam.position.x = basePosRef.current.x + curOffsetRef.current.x;
      cam.position.y = basePosRef.current.y + curOffsetRef.current.y;
      cam.lookAt(curLookRef.current);
    } else if (basePosRef.current) {
      curOffsetRef.current.lerp(zeroVec, parallaxLag);
      curLookRef.current.lerp(zeroVec, parallaxLag);
      cam.position.x = basePosRef.current.x;
      cam.position.y = basePosRef.current.y;
      cam.lookAt(0, 0, 0);
    }
  }, -2);

  return null;
}

interface DomRectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

function DomRectTracker({
  layers,
  targetRectMapRef,
}: {
  layers: Array<{ key: string; targetRef: RefObject<HTMLElement | null> }>;
  targetRectMapRef: RefObject<Record<string, DomRectBox>>;
}) {
  const tickRef = useRef(0);
  const scrollRef = useRef({
    top: scrollController.getScrollTopPx(),
    left: scrollController.getScrollLeftPx(),
  });

  useFrame(() => {
    const tick = tickRef.current++;
    const top = scrollController.getScrollTopPx();
    const left = scrollController.getScrollLeftPx();
    const dy = top - scrollRef.current.top;
    const dx = left - scrollRef.current.left;
    scrollRef.current.top = top;
    scrollRef.current.left = left;

    const map = targetRectMapRef.current;
    if (dy !== 0 || dx !== 0) {
      for (const rect of Object.values(map)) {
        rect.top -= dy;
        rect.bottom -= dy;
        rect.left -= dx;
        rect.right -= dx;
      }
    }

    const vh = scrollController.getViewportHeightPx();
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const el = layer.targetRef.current;
      if (!el) continue;
      const existing = map[layer.key];
      const pad = Math.max(1.5 * vh, 600);
      const near = !existing || (existing.bottom > -pad && existing.top < vh + pad);
      const periodic = tick % 12 === i % 12;
      if (!near && !periodic) continue;

      const r = el.getBoundingClientRect();
      if (existing) {
        existing.left = r.left;
        existing.top = r.top;
        existing.width = r.width;
        existing.height = r.height;
        existing.right = r.right;
        existing.bottom = r.bottom;
      } else {
        map[layer.key] = {
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          right: r.right,
          bottom: r.bottom,
        };
      }
    }
  }, -3);

  return null;
}

const REQUIRED_MODELS = ["hello", "h_star", "cnt"];
const GLASS_SECTIONS = ["banner", "footer"];
const DOT_COLORS: [string, string] = ["#0F1111", "#FBFAF4"];
const GLASS_PERF = {
  mode: "skip-fbo",
  drivenByOverlay: true,
  ...OVERLAY_THRESHOLDS.refractiveEffect,
};

export interface DomImageLayer extends Omit<DomWorkPlaneTarget, "href"> {
  key: string;
}

export default function HomeCanvas({
  sectionPosition,
  domImages,
}: {
  sectionPosition: SectionRectInfo[];
  domImages: { layers: DomImageLayer[] };
}) {
  const [modelsReady, setModelsReady] = useState<Record<string, boolean>>({});
  const rectMapRef = useRef<Record<string, DomRectBox>>({});
  const [planeReady, setPlaneReady] = useState<{
    signature: string;
    map: Record<string, boolean>;
  }>({ signature: "", map: {} });

  const markModelReady = useCallback((name: string) => {
    setModelsReady((prev) =>
      prev[name] ? prev : { ...prev, [name]: true }
    );
  }, []);

  const allModelsReady = REQUIRED_MODELS.every((k) => modelsReady[k]);

  const layersSig = useMemo(
    () =>
      domImages.layers
        .map((l) => `plain:${l.key}:${l.imageUrl}:${l.hoverImageUrl ?? ""}`)
        .join("|"),
    [domImages.layers]
  );

  const markPlaneReady = useCallback(
    (key: string) => {
      setPlaneReady((prev) => {
        const prevMap = prev.signature === layersSig ? prev.map : {};
        if (prevMap[key]) {
          return prev.signature === layersSig
            ? prev
            : { signature: layersSig, map: prevMap };
        }
        return { signature: layersSig, map: { ...prevMap, [key]: true } };
      });
    },
    [layersSig]
  );

  const allPlanesReady =
    domImages.layers.length === 0 ||
    domImages.layers.every(
      (l) => planeReady.signature === layersSig && planeReady.map[l.key]
    );
  const sceneReady = allModelsReady && allPlanesReady;

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const isMobile = useIsMobile();
  const { setReadyToLoadHeavy, setHeavyLoadProgress } =
    useRouteTransitionController();

  const hyperRef =
    findSection(sectionPosition, "hyper-space")?.ref ?? null;
  const [hyperNear, setHyperNear] = useState(false);

  useEffect(() => {
    if (!hyperRef) return;
    let observer: IntersectionObserver | null = null;
    let raf = 0;
    let tries = 0;
    const attach = () => {
      const el = hyperRef.current;
      if (el) {
        observer = new IntersectionObserver(
          ([entry]) => setHyperNear(entry.isIntersecting),
          { root: null, rootMargin: "480px 0px 480px 0px", threshold: 0 }
        );
        observer.observe(el);
        return;
      }
      if (tries++ < 120) raf = requestAnimationFrame(attach);
    };
    attach();
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      setHyperNear(false);
    };
  }, [hyperRef]);

  const trackerLayers = useMemo(
    () =>
      domImages.layers.map((l) => ({ key: l.key, targetRef: l.targetRef })),
    [domImages.layers]
  );
  const getTargetRect = useCallback(
    (key: string) => rectMapRef.current[key] ?? null,
    []
  );

  const totalItems = REQUIRED_MODELS.length + domImages.layers.length;
  const loadedModels = REQUIRED_MODELS.reduce(
    (acc, k) => (modelsReady[k] ? acc + 1 : acc),
    0
  );
  const loadedPlanes = domImages.layers.reduce(
    (acc, l) =>
      planeReady.signature === layersSig && planeReady.map[l.key]
        ? acc + 1
        : acc,
    0
  );
  const progressPct =
    totalItems === 0 ? 100 : ((loadedModels + loadedPlanes) / totalItems) * 100;

  useEffect(() => {
    setReadyToLoadHeavy(false);
    setHeavyLoadProgress(0);
  }, [setReadyToLoadHeavy, setHeavyLoadProgress]);

  useEffect(() => {
    setHeavyLoadProgress(THREE.MathUtils.clamp(progressPct, 0, 100));
  }, [progressPct, setHeavyLoadProgress]);

  useEffect(() => {
    if (sceneReady) {
      setHeavyLoadProgress(100);
      setReadyToLoadHeavy(true);
    }
  }, [sceneReady, setReadyToLoadHeavy, setHeavyLoadProgress]);

  const {
    parallaxEnabled,
    parallaxStrength,
    parallaxLag,
    parallaxRotate,
    leaveParallaxLag,
  } = useControls({
    cameraParallax: folder(
      {
        parallaxEnabled: { value: true, label: "Enabled" },
        parallaxStrength: {
          value: 1.4,
          min: 0,
          max: 2,
          step: 0.01,
          label: "Strength",
        },
        parallaxLag: {
          value: 0.18,
          min: 0,
          max: 1,
          step: 0.01,
          label: "Lag",
        },
        parallaxRotate: {
          value: 0.12,
          min: 0,
          max: 1,
          step: 0.01,
          label: "Rotate",
        },
        leaveParallaxLag: {
          value: 0.05,
          min: 0,
          max: 1,
          step: 0.01,
          label: "Leave Lag",
        },
      },
      { collapsed: true }
    ),
  });

  return (
    <Canvas dpr={[1, 2]}>
      <LayoutFrameStarter />
      <PerspectiveCamera ref={cameraRef} makeDefault position={[0, 0, 22]} />
      <DotOverlayLayer overlayColors={DOT_COLORS} overlayPixelSize={4} />
      <GlassMaterialControlsProvider
        performancePolicy={GLASS_PERF}
        sectionPosition={sectionPosition}
        glassHostingSectionNames={GLASS_SECTIONS}
      >
        <DomRectTracker layers={trackerLayers} targetRectMapRef={rectMapRef} />
        <CameraRig
          cameraRef={cameraRef}
          parallaxEnabled={parallaxEnabled}
          parallaxStrength={parallaxStrength}
          parallaxLag={parallaxLag}
          parallaxRotate={parallaxRotate}
          leaveParallaxLag={leaveParallaxLag}
          ready={sceneReady}
        />
        <GlassModel
          model="/model/hello.gltf"
          scrollSyncFactor={0.72}
          modelPosition={[-0.1, 0, 2]}
          beforeRotation={[0, 240, 0]}
          afterRotation={[0, 90, 0]}
          rotation={[0, 4, 0]}
          scale={isMobile ? 19 : 22}
          sectionPosition={sectionPosition}
          sectionName="banner"
          onReady={() => markModelReady("hello")}
          tintEnabled
        />
        <GlassModel
          model="/model/cursor.glb"
          scrollSyncFactor={0.72}
          modelPosition={[isMobile ? 6.6 : 11.6, isMobile ? -5.6 : -4.2, -3]}
          rotationAxisTilt={[0, 0, 45]}
          beforeRotation={[0, 0, 0]}
          afterRotation={[0, 720, 0]}
          scale={0.1}
          sectionPosition={sectionPosition}
          sectionName="banner"
          tintEnabled
          tingColor={["#009dff", "#009dff", "#64c3ff", "#64c3ff"]}
          onReady={() => markModelReady("h_star")}
        />
        <SkyBackground />
        <GlassModel
          model="/model/cnt.gltf"
          beforeRotation={[-180, 0, 0]}
          rotation={[0, 0, 0]}
          scale={19}
          sectionPosition={sectionPosition}
          sectionName="footer"
          tintEnabled
          tingColor={["#FFFFFF", "#009dff", "#8e9dc4", "#64c3ff"]}
          onReady={() => markModelReady("cnt")}
        />
        <StickersInstanced
          sectionPosition={sectionPosition}
          sectionName="banner"
        />
        {domImages.layers.map((layer) => (
          <DomWorkPlane
            key={layer.key}
            ready={sceneReady}
            imageUrl={layer.imageUrl}
            hoverImageUrl={layer.hoverImageUrl}
            targetRef={layer.targetRef}
            layerKey={layer.key}
            getTargetRect={getTargetRect}
            onTextureReady={() => markPlaneReady(layer.key)}
          />
        ))}
        {hyperRef && hyperNear && (
          <CursorHyperspaceModel
            targetRef={hyperRef}
            getTargetRect={() => getTargetRect("hyper-space")}
            scaleSpinDegrees={180}
          />
        )}
        <PostEffectsComposer
          sectionPosition={sectionPosition}
          brightSourceSectionNames={GLASS_SECTIONS}
        />
      </GlassMaterialControlsProvider>
    </Canvas>
  );
}
