"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { scrollController } from "@/lib/scroll-store";
import { useIsMobile } from "@/lib/hyperspace-store";
import {
  OVERLAY_THRESHOLDS,
  findSection,
  getOverlayProgress,
  hysteresisCheck,
} from "@/components/home/scene-helpers";
import type { SectionRectInfo } from "@/components/home/scene-helpers";

const STICKER_PATHS = [
  "/sticker_img/s_01.png",
  "/sticker_img/s_02.png",
  "/sticker_img/s_03.png",
  "/sticker_img/s_04.png",
  "/sticker_img/s_05.png",
  "/sticker_img/s_06.png",
  "/sticker_img/s_07.png",
  "/sticker_img/s_08.png",
  "/sticker_img/s_09.png",
  "/sticker_img/s_10.png",
  "/sticker_img/s_11.png",
  "/sticker_img/s_12.png",
];

const STICKER_CFG = {
  particleCount: STICKER_PATHS.length,
  spawnWidth: 32,
  clickSpawnWidth: 24,
  spawnHeight: 24,
  clickSpawnHeight: 24,
  positionY: 24,
  fallDistance: 48,
  zDepth: 4,
  zOffset: -6,
  windStrength: 1.8,
  windFrequency: 0.3,
  scale: 1.4,
  clickScale: 1.4,
  rotationSpeed: 0.8,
  fallSpeed: 1.8,
  enterDurationRatio: 0.05,
};

const STICKER_VERT = `
attribute vec4 uvRect;

varying vec2 vAtlasUv;

void main() {
  vAtlasUv = uvRect.xy + uv * uvRect.zw;

  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const STICKER_FRAG = `
uniform sampler2D map;

varying vec2 vAtlasUv;

void main() {
  vec4 color = texture2D(map, vAtlasUv);
  if (color.a < 0.01) discard;

  gl_FragColor = color;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function nextPow2(v: number): number {
  return Math.pow(2, Math.ceil(Math.log2(Math.max(1, v))));
}

function getValidTextureImage(tex: THREE.Texture): HTMLImageElement | HTMLCanvasElement | ImageBitmap | null {
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (!img || typeof img.width !== "number" || typeof img.height !== "number") {
    return null;
  }
  if (img.width <= 0 || img.height <= 0) return null;
  return img as HTMLImageElement;
}

interface StickerParticle {
  position: THREE.Vector3;
  startY: number;
  fallSpeed: number;
  rotation: number;
  rotationSpeed: number;
  scale: number;
  textureIndex: number;
  windPhase: number;
  windAmplitude: number;
  emitAt: number;
  hasStarted: boolean;
  dead: boolean;
  isOneShot: boolean;
  originX: number;
  originY: number;
  originZ: number;
}

function initParticle(p: StickerParticle, mode: "scroll" | "click") {
  const h =
    mode === "click" ? STICKER_CFG.clickSpawnHeight : STICKER_CFG.spawnHeight;
  const half = Math.min(0.5 * Math.max(h, 0), 8);
  const yOff =
    mode === "click"
      ? STICKER_CFG.positionY + (2 * Math.random() - 1) * half
      : STICKER_CFG.positionY + Math.random() * Math.max(h, 0);
  const w =
    mode === "click" ? STICKER_CFG.clickSpawnWidth : STICKER_CFG.spawnWidth;

  p.position.set(
    p.originX + (Math.random() - 0.5) * w,
    p.originY + yOff,
    p.originZ + (Math.random() - 0.5) * STICKER_CFG.zDepth + STICKER_CFG.zOffset
  );
  p.startY = p.position.y;
  p.fallSpeed = STICKER_CFG.fallSpeed * (0.6 + 0.8 * Math.random());
  p.rotation = Math.random() * Math.PI * 2;
  p.rotationSpeed = (Math.random() - 0.5) * STICKER_CFG.rotationSpeed * 2;
  p.scale = mode === "click" ? STICKER_CFG.clickScale : STICKER_CFG.scale;
  p.windPhase = Math.random() * Math.PI * 2;
  p.windAmplitude = 0.3 + Math.random() * STICKER_CFG.windStrength;
  p.dead = false;
  p.hasStarted = true;
  p.emitAt = 0;
}

function createBatch(
  count: number,
  numTextures: number,
  isOneShot = false
): StickerParticle[] {
  const arr: StickerParticle[] = Array.from({ length: count }, () => ({
    position: new THREE.Vector3(),
    startY: 0,
    fallSpeed: 0,
    rotation: 0,
    rotationSpeed: 0,
    scale: 1,
    textureIndex: Math.floor(Math.random() * numTextures),
    windPhase: 0,
    windAmplitude: 0,
    emitAt: 0,
    hasStarted: true,
    dead: false,
    isOneShot,
    originX: 0,
    originY: 0,
    originZ: 0,
  }));

  if (count > 0 && count <= numTextures) {
    const indices = Array.from({ length: numTextures }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    for (let i = 0; i < count; i++) arr[i].textureIndex = indices[i];
  }
  return arr;
}

function pruneParticles(list: StickerParticle[]): StickerParticle[] {
  const alive = list.filter((p) => !p.isOneShot || !p.dead);
  const loopers = alive.filter((p) => !p.isOneShot);
  const oneShots = alive.filter((p) => p.isOneShot);
  if (oneShots.length <= 384) return alive;
  oneShots.sort((a, b) => b.emitAt - a.emitAt);
  return loopers.concat(oneShots.slice(0, 384));
}

function StickersInstancedInner({
  images = STICKER_PATHS,
  particlesPerBurst,
  showAtVh,
  sectionPosition,
  sectionName = "footer",
}: {
  images?: string[];
  particlesPerBurst?: number;
  showAtVh?: number;
  sectionPosition: SectionRectInfo[];
  sectionName?: string;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const { camera, gl } = useThree();
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const planeRef = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));
  const particlesRef = useRef<StickerParticle[]>([]);
  const seededRef = useRef(false);
  const simTimeRef = useRef(0);
  const nextLoopEmitRef = useRef(0);
  const usedTexturesRef = useRef(new Set<number>());
  const renderOrderListRef = useRef<StickerParticle[]>([]);
  const dummyObjRef = useRef(new THREE.Object3D());
  const localPosRef = useRef(new THREE.Vector3());
  const solidHiddenRef = useRef(false);
  const refractiveHiddenRef = useRef(false);
  const isMobile = useIsMobile();

  const burstCount = Math.max(1, particlesPerBurst ?? images.length);
  const loaded = useLoader(THREE.TextureLoader, images);
  const textures = useMemo(
    () => (Array.isArray(loaded) ? loaded : [loaded]),
    [loaded]
  );

  useEffect(() => {
    textures.forEach((tex) => gl.initTexture(tex));
  }, [gl, textures]);

  const allImagesValid = useMemo(
    () => textures.length > 0 && textures.every((t) => !!getValidTextureImage(t)),
    [textures]
  );

  const atlas = useMemo(() => {
    if (!allImagesValid) return null;
    const imgs = textures.map(getValidTextureImage);
    if (imgs.some((x) => !x)) return null;
    const valid = imgs as Array<HTMLImageElement | HTMLCanvasElement | ImageBitmap>;
    const maxW = Math.max(...valid.map((img) => img.width));
    const maxH = Math.max(...valid.map((img) => img.height));
    const cols = Math.ceil(Math.sqrt(valid.length));
    const rows = Math.ceil(valid.length / cols);
    const cellW = maxW + 4;
    const cellH = maxH + 4;
    const texW = nextPow2(cols * cellW);
    const texH = nextPow2(rows * cellH);

    const canvas = document.createElement("canvas");
    canvas.width = texW;
    canvas.height = texH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, texW, texH);

    const uvRects = new Float32Array(4 * valid.length);
    const aspects: number[] = [];

    valid.forEach((img, idx) => {
      const row = Math.floor(idx / cols);
      const x = (idx % cols) * cellW + 2;
      const y = row * cellH + 2;
      ctx.drawImage(img, x, y, img.width, img.height);
      const base = 4 * idx;
      uvRects[base] = (x + 0.5) / texW;
      uvRects[base + 1] = 1 - (y + img.height - 0.5) / texH;
      uvRects[base + 2] = (img.width - 1) / texW;
      uvRects[base + 3] = (img.height - 1) / texH;
      aspects[idx] = img.width / img.height;
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;

    return { texture: tex, uvRects, aspects };
  }, [allImagesValid, textures]);

  useEffect(() => () => atlas?.texture.dispose(), [atlas]);

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.setAttribute(
      "uvRect",
      new THREE.InstancedBufferAttribute(new Float32Array(8192), 4)
    );
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(() => {
    if (!atlas) return null;
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas.texture } },
      vertexShader: STICKER_VERT,
      fragmentShader: STICKER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }, [atlas]);

  useEffect(() => () => material?.dispose(), [material]);

  useEffect(() => {
    if (!atlas || seededRef.current) return;
    seededRef.current = true;
    simTimeRef.current = 0;
    nextLoopEmitRef.current = 0;
    const initial = createBatch(burstCount, atlas.aspects.length, false);
    for (const p of initial) initParticle(p, "scroll");
    particlesRef.current = initial;
  }, [atlas, burstCount]);

  const spawnClickBurst = useCallback(
    (localPt: THREE.Vector3) => {
      if (!atlas) return;
      const batch = createBatch(burstCount, atlas.aspects.length, true);
      let delay = 0.05 * Math.random();
      for (const p of batch) {
        p.hasStarted = false;
        p.dead = false;
        p.emitAt = delay;
        delay += 0.04 + 0.04 * Math.random();
        p.originX = localPt.x;
        p.originY = localPt.y - STICKER_CFG.positionY;
        p.originZ = 0;
        p.emitAt += simTimeRef.current;
      }
      particlesRef.current = pruneParticles(particlesRef.current.concat(batch));
    },
    [atlas, burstCount]
  );

  const showAtScrollTop = useMemo(() => {
    const sec = findSection(sectionPosition, sectionName);
    return sec
      ? sec.y + sec.height / 2 - scrollController.getViewportHeightPx()
      : Number.POSITIVE_INFINITY;
  }, [sectionPosition, sectionName]);

  useFrame((_, delta) => {
    const ov = getOverlayProgress();
    solidHiddenRef.current = hysteresisCheck(
      solidHiddenRef.current,
      ov,
      OVERLAY_THRESHOLDS.solidEffect
    );
    refractiveHiddenRef.current = hysteresisCheck(
      refractiveHiddenRef.current,
      ov,
      OVERLAY_THRESHOLDS.refractiveEffect
    );
    if (refractiveHiddenRef.current) return;

    const mesh = meshRef.current;
    if (!mesh || !atlas || !seededRef.current) {
      if (mesh) {
        mesh.count = 0;
        mesh.visible = false;
      }
      return;
    }

    const dt = Math.min(delta, 0.1);
    simTimeRef.current += dt;
    const now = simTimeRef.current;
    const scrollTop = scrollController.getScrollTopPx();

    const loopActive =
      typeof showAtScrollTop === "number"
        ? scrollTop >= showAtScrollTop ? 1 : 0
        : !showAtVh || showAtVh <= 0
        ? 1
        : scrollTop >= scrollController.getViewportHeightPx() * showAtVh
        ? 1
        : 0;

    const used = usedTexturesRef.current;
    used.clear();
    for (const p of particlesRef.current) {
      if (!p.isOneShot && !p.dead && p.hasStarted) {
        used.add(p.textureIndex);
      }
    }

    const drawList = renderOrderListRef.current;
    drawList.length = 0;
    let needPrune = false;

    for (const p of particlesRef.current) {
      if (!p.isOneShot && loopActive !== 1) continue;
      if (!p.hasStarted) {
        if (now < p.emitAt) continue;
        initParticle(p, "click");
        p.hasStarted = true;
      }
      if (p.dead) {
        if (p.isOneShot) needPrune = true;
        continue;
      }

      p.position.y -= p.fallSpeed * dt;
      const vx =
        Math.sin(now * STICKER_CFG.windFrequency + p.windPhase) *
        p.windAmplitude;
      p.position.x += vx * dt;
      p.rotation += p.rotationSpeed * dt;

      const lifeT = THREE.MathUtils.clamp(
        (p.startY - p.position.y) / STICKER_CFG.fallDistance,
        0,
        1
      );
      let s = 1;
      if (lifeT < STICKER_CFG.enterDurationRatio) {
        s = lifeT / STICKER_CFG.enterDurationRatio;
      } else if (lifeT > 0.9) {
        s = (1 - lifeT) / 0.1;
      }
      p.scale = THREE.MathUtils.clamp(s, 0, 1);

      if (p.position.y < p.startY - STICKER_CFG.fallDistance) {
        if (p.isOneShot) {
          p.dead = true;
          needPrune = true;
          continue;
        }
        used.delete(p.textureIndex);
        const freeIndices: number[] = [];
        for (let i = 0; i < atlas.aspects.length; i++) {
          if (!used.has(i)) freeIndices.push(i);
        }
        p.textureIndex =
          freeIndices.length > 0
            ? freeIndices[Math.floor(Math.random() * freeIndices.length)]
            : Math.floor(Math.random() * atlas.aspects.length);
        p.emitAt =
          Math.max(nextLoopEmitRef.current, now) +
          (0.04 + 0.04 * Math.random());
        nextLoopEmitRef.current = p.emitAt;
        p.hasStarted = false;
        continue;
      }

      if (drawList.length < 96) {
        let lo = 0;
        let hi = drawList.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (drawList[mid].position.z <= p.position.z) lo = mid + 1;
          else hi = mid;
        }
        drawList.push(p);
        for (let k = drawList.length - 1; k > lo; k--) {
          drawList[k] = drawList[k - 1];
        }
        drawList[lo] = p;
      } else {
        drawList.push(p);
      }
    }

    if (needPrune) {
      particlesRef.current = pruneParticles(particlesRef.current);
    }
    if (drawList.length > 96) {
      drawList.sort((a, b) => a.position.z - b.position.z);
    }

    const uvAttr = geometry.getAttribute(
      "uvRect"
    ) as THREE.InstancedBufferAttribute;
    const count = Math.min(drawList.length, 2048);
    const dummy = dummyObjRef.current;

    for (let i = 0; i < count; i++) {
      const p = drawList[i];
      const aspect = atlas.aspects[p.textureIndex] ?? 1;
      const baseScale = p.isOneShot
        ? STICKER_CFG.clickScale
        : STICKER_CFG.scale;
      const finalScale = baseScale * p.scale;
      const rectIdx = 4 * p.textureIndex;
      dummy.position.copy(p.position);
      dummy.rotation.set(0, 0, p.rotation);
      dummy.scale.set(finalScale * aspect, finalScale, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      uvAttr.setXYZW(
        i,
        atlas.uvRects[rectIdx],
        atlas.uvRects[rectIdx + 1],
        atlas.uvRects[rectIdx + 2],
        atlas.uvRects[rectIdx + 3]
      );
    }

    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    uvAttr.needsUpdate = true;
  });

  useEffect(() => {
    if (isMobile) return;
    const dom = gl.domElement;
    if (!dom) return;

    let tapState: {
      id: number;
      pointerType: string;
      startX: number;
      startY: number;
      startAt: number;
      cancelled: boolean;
    } | null = null;

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      if ((e.pointerType === "mouse" || e.pointerType === "pen") && e.button !== 0) {
        return;
      }
      tapState = {
        id: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        startAt: e.timeStamp || performance.now(),
        cancelled: false,
      };
    };

    const onMove = (e: PointerEvent) => {
      if (!tapState || e.pointerId !== tapState.id || tapState.cancelled) return;
      const dx = e.clientX - tapState.startX;
      const dy = e.clientY - tapState.startY;
      const limit = tapState.pointerType === "touch" ? 10 : 4;
      if (dx * dx + dy * dy > limit * limit) tapState.cancelled = true;
    };

    const onUp = (e: PointerEvent) => {
      const state = tapState;
      if (!state || e.pointerId !== state.id) return;
      tapState = null;
      if (state.cancelled) return;
      if ((e.timeStamp || performance.now()) - state.startAt > 600) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
      if (solidHiddenRef.current) return;

      const r = dom.getBoundingClientRect();
      const ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ndcY = -(((e.clientY - r.top) / r.height) * 2 - 1);
      ndcRef.current.set(ndcX, ndcY);
      raycasterRef.current.setFromCamera(ndcRef.current, camera);
      const hit = new THREE.Vector3();
      if (!raycasterRef.current.ray.intersectPlane(planeRef.current, hit)) return;
      localPosRef.current.copy(hit);
      groupRef.current?.worldToLocal(localPosRef.current);
      spawnClickBurst(localPosRef.current);
    };

    const onCancel = (e: PointerEvent) => {
      if (tapState && e.pointerId === tapState.id) tapState = null;
    };

    const opts = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", onDown, opts);
    window.addEventListener("pointermove", onMove, opts);
    window.addEventListener("pointerup", onUp, opts);
    window.addEventListener("pointercancel", onCancel, opts);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
    };
  }, [camera, gl.domElement, isMobile, spawnClickBurst]);

  return (
    <group ref={groupRef}>
      {atlas && material ? (
        <instancedMesh
          ref={meshRef}
          args={[geometry, material, 2048]}
          frustumCulled={false}
        />
      ) : null}
    </group>
  );
}

export function StickersInstanced(
  props: Parameters<typeof StickersInstancedInner>[0]
) {
  return (
    <Suspense fallback={null}>
      <StickersInstancedInner {...props} />
    </Suspense>
  );
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const DOM_PLANE_VERT = `varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}`;

const DOM_PLANE_FRAG = `uniform float uCurlStrength;

vec2 applyCurl(vec2 screenUv) {
  float centered = 2.0 * screenUv.y - 1.0;
  float profile = 1.0 - sqrt(max(0.0, 1.0 - centered * centered));
  float uvScale = 1.0 - profile * uCurlStrength;
  float distortedX = (screenUv.x - 0.5) * uvScale + 0.5;
  return vec2(distortedX, screenUv.y);
}

uniform sampler2D map;
uniform sampler2D mapHover;
uniform vec4 uRect;
uniform float uPolarityPositive;
uniform float uLayerOpacity;
uniform float uRevealProgress;
uniform float uRevealSoftness;
uniform float uRevealDirection;
uniform float uHoverRevealProgress;
uniform float uDotPixelSize;
uniform vec2 uViewportPx;
varying vec2 vUv;

vec3 applyPolarity(vec3 rgb) {
  float t = clamp(uPolarityPositive, 0.0, 1.0);
  return mix(1.0 - rgb, rgb, t);
}

float hoverDotCoverage(vec2 screenUv) {
  float hoverProgress = clamp(uHoverRevealProgress, 0.0, 1.0);
  if (hoverProgress <= 0.0) return 0.0;

  vec2 viewportPx = max(uViewportPx, vec2(1.0));
  float dotPx = max(2.0, uDotPixelSize);
  vec2 cellSizeUv = vec2(dotPx) / viewportPx;
  vec2 safeCellSize = max(cellSizeUv, vec2(1.0 / 4096.0));

  float rectWidthPx = max(uRect.z * uViewportPx.x, 1.0);
  float rectHeightPx = max(uRect.w * uViewportPx.y, 1.0);
  float rectAspect = max(rectWidthPx / rectHeightPx, 1e-5);
  vec2 localUv = (screenUv - uRect.xy) / uRect.zw;
  vec2 centered = localUv * 2.0 - 1.0;
  centered.x *= rectAspect;
  float distToCenter = length(centered);

  float maxRadius = sqrt(1.0 + rectAspect * rectAspect);
  float revealBand = max(length(safeCellSize) * 18.0, 0.08);
  float revealRadius = hoverProgress * (maxRadius + revealBand);
  float grow = clamp((revealRadius - distToCenter) / revealBand, 0.0, 1.0);
  grow = smoothstep(0.0, 1.0, grow);

  vec2 cellUv = fract(screenUv / safeCellSize);
  vec2 cellFromCenter = abs(cellUv - vec2(0.5));
  float squareExtent = mix(0.0, 0.5, grow);
  float squareDist = max(cellFromCenter.x, cellFromCenter.y);
  float squareAa = max(fwidth(squareDist), 0.0001) * 1.5;
  if (squareExtent <= squareAa) {
    return 0.0;
  }
  if (grow >= 0.999) {
    return 1.0;
  }
  float squareMask = 1.0 - smoothstep(
    squareExtent - squareAa,
    squareExtent + squareAa,
    squareDist
  );

  return squareMask;
}

vec4 sampleSourceRgba(vec2 localUv, float hoverCoverage) {
  vec2 lu = clamp(localUv, 0.0, 1.0);
  vec4 baseColor = texture2D(map, lu);
  if (hoverCoverage < 0.001) return baseColor;
  vec4 hoverColor = texture2D(mapHover, lu);
  return mix(baseColor, hoverColor, clamp(hoverCoverage, 0.0, 1.0));
}

float edgeAaMask(vec2 uv, vec2 aaRef) {
  vec2 edgeDist = min(uv, 1.0 - uv);
  float xClip = smoothstep(0.0, aaRef.x, edgeDist.x);
  float yClip = smoothstep(0.0, aaRef.y, edgeDist.y);
  return xClip * yClip;
}

void main() {
  vec2 distortedScreenUv = applyCurl(vUv);
  vec2 revealLocalUv = (vUv - uRect.xy) / uRect.zw;
  vec2 localUv = (distortedScreenUv - uRect.xy) / uRect.zw;

  vec2 aa = max(fwidth(localUv), vec2(1e-5));

  float revealProgress = clamp(uRevealProgress, 0.0, 1.0);
  float revealMask = 1.0;
  if (revealProgress <= 0.001) {
    revealMask = 0.0;
  } else if (revealProgress < 0.999) {
    float revealCoord = uRevealDirection < 0.0 ? 1.0 - revealLocalUv.x : revealLocalUv.x;
    float revealFeather = max(uRevealSoftness, 0.0);
    revealMask = revealFeather <= 0.0
      ? step(revealCoord, revealProgress)
      : 1.0 - smoothstep(
          revealProgress - revealFeather,
          revealProgress + revealFeather,
          revealCoord
        );
  }

  float hoverCov = hoverDotCoverage(vUv);
  vec4 sourceColor = sampleSourceRgba(localUv, hoverCov);
  float inside = edgeAaMask(localUv, aa);
  float outA = sourceColor.a * inside * revealMask * clamp(uLayerOpacity, 0.0, 1.0);
  if (outA < 0.001) {
    discard;
  }

  vec3 sourcePolar = applyPolarity(sourceColor.rgb);
  gl_FragColor = vec4(sourcePolar, outA);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function configurePlaneTexture(
  tex: THREE.Texture,
  gl: THREE.WebGLRenderer,
  isMobile: boolean,
  hasHover: boolean
) {
  const minFilter = hasHover
    ? THREE.LinearFilter
    : THREE.LinearMipmapLinearFilter;
  const anisotropy = Math.min(
    isMobile ? 4 : 8,
    gl.capabilities.getMaxAnisotropy()
  );
  if (
    tex.colorSpace !== THREE.SRGBColorSpace ||
    tex.generateMipmaps !== !hasHover ||
    tex.minFilter !== minFilter ||
    tex.anisotropy !== anisotropy
  ) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = !hasHover;
    tex.minFilter = minFilter;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
  }
  gl.initTexture(tex);
}

function DomWorkPlaneInner({
  ready = true,
  imageUrl,
  hoverImageUrl,
  targetRef,
  layerKey,
  getTargetRect,
  onTextureReady,
}: {
  ready?: boolean;
  imageUrl: string;
  hoverImageUrl?: string;
  targetRef: RefObject<HTMLDivElement | null>;
  layerKey: string;
  getTargetRect: (key: string) => {
    left: number;
    top: number;
    width: number;
    height: number;
    right: number;
    bottom: number;
  } | null;
  onTextureReady?: () => void;
}) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const onReadyRef = useRef(onTextureReady);
  onReadyRef.current = onTextureReady;

  const hoveredRef = useRef(false);
  const hoverLoadedRef = useRef(false);
  const hoverAnimRef = useRef(0);
  const revealAnimRef = useRef(0);
  const prevScrollRef = useRef<number | null>(null);
  const dampedCurlRef = useRef(0);

  const isMobile = useIsMobile();
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: null },
          mapHover: { value: null },
          uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
          uCurlStrength: { value: 0 },
          uPolarityPositive: { value: 0 },
          uLayerOpacity: { value: 1 },
          uRevealProgress: { value: 1 },
          uRevealSoftness: { value: 0 },
          uRevealDirection: { value: 1 },
          uHoverRevealProgress: { value: 0 },
          uDotPixelSize: { value: 18 },
          uViewportPx: { value: new THREE.Vector2(1, 1) },
        },
        vertexShader: DOM_PLANE_VERT,
        fragmentShader: DOM_PLANE_FRAG,
        transparent: true,
        toneMapped: false,
        depthTest: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        alphaToCoverage: false,
      }),
    []
  );

  const hasHover = Boolean(hoverImageUrl);
  const { size, gl } = useThree();
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const urls = useMemo(
    () => (hoverImageUrl ? [imageUrl, hoverImageUrl] : [imageUrl]),
    [imageUrl, hoverImageUrl]
  );
  const [baseTex, hoverTex] = useLoader(THREE.TextureLoader, urls);

  useLayoutEffect(() => {
    if (!hasHover) {
      hoveredRef.current = false;
      return;
    }

    let cancelled = false;
    let timer = 0;
    let currentEl: HTMLElement | null = null;
    let unbindEl: (() => void) | null = null;
    let retries = 0;

    const tryBind = () => {
      if (cancelled) return;
      const parent = targetRef.current?.parentElement;
      if (!parent) {
        if (retries++ < 120) timer = window.setTimeout(tryBind, 50);
        return;
      }
      if (currentEl === parent && unbindEl) return;
      unbindEl?.();
      currentEl = parent;
      let stopDocTrack: (() => void) | null = null;

      const onEnter = () => {
        hoveredRef.current = true;
        stopDocTrack?.();
        stopDocTrack = null;
      };

      const onLeave = (e: PointerEvent) => {
        if (e.pointerType === "mouse") {
          const r = parent.getBoundingClientRect();
          if (
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom
          ) {
            if (!stopDocTrack) {
              const onDocMove = (ev: PointerEvent) => {
                if (ev.pointerType !== "mouse") return;
                const box = parent.getBoundingClientRect();
                if (
                  ev.clientX < box.left ||
                  ev.clientX > box.right ||
                  ev.clientY < box.top ||
                  ev.clientY > box.bottom
                ) {
                  hoveredRef.current = false;
                  stopDocTrack?.();
                  stopDocTrack = null;
                }
              };
              window.addEventListener("pointermove", onDocMove, {
                passive: true,
              });
              stopDocTrack = () =>
                window.removeEventListener("pointermove", onDocMove);
            }
            return;
          }
        }
        hoveredRef.current = false;
      };

      const onFocus = () => {
        hoveredRef.current = true;
      };
      const onBlur = (e: FocusEvent) => {
        if (!parent.contains(e.relatedTarget as Node | null)) {
          hoveredRef.current = false;
        }
      };

      parent.addEventListener("pointerenter", onEnter);
      parent.addEventListener("pointerleave", onLeave);
      parent.addEventListener("focusin", onFocus);
      parent.addEventListener("focusout", onBlur);

      unbindEl = () => {
        parent.removeEventListener("pointerenter", onEnter);
        parent.removeEventListener("pointerleave", onLeave);
        parent.removeEventListener("focusin", onFocus);
        parent.removeEventListener("focusout", onBlur);
        stopDocTrack?.();
        stopDocTrack = null;
        unbindEl = null;
        currentEl = null;
      };
    };

    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => tryBind())
        : null;
    if (mo && typeof document !== "undefined") {
      mo.observe(document.body, { childList: true, subtree: true });
    }
    tryBind();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      mo?.disconnect();
      unbindEl?.();
      hoveredRef.current = false;
    };
  }, [hasHover, targetRef]);

  useEffect(() => {
    if (!baseTex) return;
    configurePlaneTexture(baseTex, gl, isMobile, hasHover);
    if (hoverTex) configurePlaneTexture(hoverTex, gl, isMobile, hasHover);
    material.uniforms.map.value = baseTex;
    material.uniforms.mapHover.value = hoverTex ?? baseTex;
    material.uniforms.uLayerOpacity.value = 1;
    material.uniforms.uRevealProgress.value = 1;
    material.uniforms.uRevealSoftness.value = 0;
    material.uniforms.uRevealDirection.value = 1;
    material.uniforms.uHoverRevealProgress.value = 0;
    hoverAnimRef.current = 0;
    hoverLoadedRef.current = Boolean(hoverTex) || !hoverImageUrl;
    onReadyRef.current?.();
  }, [baseTex, hoverTex, hasHover, hoverImageUrl, isMobile, gl, material]);

  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, delta) => {
    const hide = () => {
      if (meshRef.current) meshRef.current.visible = false;
      revealAnimRef.current = 0;
      material.uniforms.uPolarityPositive.value = 0;
    };

    const rect = getTargetRect(layerKey);
    const hasTex = Boolean(material.uniforms.map.value);
    const vh = Math.max(1, size.height);
    const vw = Math.max(1, size.width);

    if (!ready || !hasTex || !rect || rect.width <= 0 || rect.height <= 0) {
      hide();
      return;
    }

    const pad = 0.25 * vh;
    const nearScreen = rect.bottom > -pad && rect.top < vh + pad;
    const farOff = rect.bottom < -(2 * vh) || rect.top > 3 * vh;
    if (!nearScreen || farOff) {
      hide();
      return;
    }

    const step = Math.min(delta, 0.1) / 0.42;
    const wantHover = Boolean(
      hoverImageUrl && hoveredRef.current && hoverLoadedRef.current
    );
    let hVal = hoverAnimRef.current;
    if (wantHover) {
      hVal = hVal + step > 0.999 ? 1 : Math.min(1, hVal + step);
    } else {
      hVal = hVal - step < 0.001 ? 0 : Math.max(0, hVal - step);
    }
    hoverAnimRef.current = hVal;

    if (meshRef.current) meshRef.current.visible = true;

    const dt = Math.max(1 / 240, Math.min(delta, 0.1));
    const scrollTop = scrollController.getScrollTopPx();
    const prevTop = prevScrollRef.current;
    prevScrollRef.current = scrollTop;
    const vel = prevTop === null ? 0 : Math.abs(scrollTop - prevTop) / dt;
    const targetCurl = THREE.MathUtils.clamp(vel / 800, 0, 1);
    const prevCurl = dampedCurlRef.current;
    const alpha =
      1 -
      Math.exp(-dt / Math.max(targetCurl > prevCurl ? 0.025 : 0.175, 1e-4));
    dampedCurlRef.current = prevCurl + (targetCurl - prevCurl) * alpha;
    const curl = 0.06 * dampedCurlRef.current;

    material.uniforms.uLayerOpacity.value = 1;
    material.uniforms.uHoverRevealProgress.value = hasHover
      ? 0.5 - 0.5 * Math.cos(Math.PI * THREE.MathUtils.clamp(hVal, 0, 1))
      : 0;
    material.uniforms.uViewportPx.value.set(vw, vh);

    let polarity = 0;
    if (rect.right <= 0 || rect.left >= vw || rect.bottom <= 0 || rect.top >= vh) {
      revealAnimRef.current = 0;
      polarity = 0;
    } else if (reducedMotion) {
      revealAnimRef.current = 1;
      polarity = 1;
    } else {
      revealAnimRef.current = Math.min(1, revealAnimRef.current + delta / 0.8);
      polarity = easeInOutCubic(revealAnimRef.current);
    }

    material.uniforms.uRect.value.set(
      rect.left / vw,
      1 - (rect.top + rect.height) / vh,
      rect.width / vw,
      rect.height / vh
    );
    material.uniforms.uCurlStrength.value = curl;
    material.uniforms.uPolarityPositive.value = polarity;
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      renderOrder={20}
      frustumCulled={false}
      material={material}
    />
  );
}

export function DomWorkPlane(props: Parameters<typeof DomWorkPlaneInner>[0]) {
  return (
    <Suspense fallback={null}>
      <DomWorkPlaneInner {...props} />
    </Suspense>
  );
}
