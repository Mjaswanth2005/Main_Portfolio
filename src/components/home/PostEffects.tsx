"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { Effect } from "postprocessing";
import * as THREE from "three";
import { folder, useControls } from "leva";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { usePointerPosition } from "@/components/providers/PointerProvider";
import { useIsMobile } from "@/lib/hyperspace-store";
import {
  OVERLAY_THRESHOLDS,
  anySectionInViewport,
  getOverlayProgress,
  hysteresisCheck,
} from "@/components/home/scene-helpers";
import type { SectionRectInfo } from "@/components/home/scene-helpers";

const PASS_FULLSCREEN_OPTS = {
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
};

const LENS_FLARE_VERT = `uniform highp sampler2D tDiffuse;
uniform float uThreshold;
uniform float uHotspotPower;
uniform float uGate;
uniform float uStreakScale;
uniform float uFlareScale;

varying float vWidth;
varying float vEnergy;

float highlight(vec3 color) {
  float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
  if (lum <= uThreshold) return 0.0;
  float m = pow(smoothstep(uThreshold, 1.0, lum), uHotspotPower);
  return m * clamp((m - uGate) / max(1.0 - uGate, 1e-5), 0.0, 1.0);
}

void main() {
  ivec2 size = textureSize(tDiffuse, 0);
  int columns = (size.x + TILE_SIZE - 1) / TILE_SIZE;
  ivec2 origin = ivec2(gl_VertexID % columns, gl_VertexID / columns) * TILE_SIZE;
  vec2 moment = vec2(0.0);
  float energy = 0.0;
  for (int y = 0; y < TILE_SIZE; y += 2) {
    for (int x = 0; x < TILE_SIZE; x += 2) {
      ivec2 p = origin + ivec2(x, y);
      if (any(greaterThanEqual(p, size))) continue;
      vec2 uv = (vec2(p) + 1.0) / vec2(size);
      float weight = 4.0 * highlight(textureLod(tDiffuse, uv, 0.0).rgb);
      moment += (vec2(x, y) + 1.0) * weight;
      energy += weight;
    }
  }

  if (energy <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 1.0;
    return;
  }

  vec2 center = vec2(origin) + moment / energy;
  float halfWidth = 2.75 + 1.1 * sqrt(energy);
  float lengthPx = max(1.0, 12.0 * uStreakScale);
  gl_Position = vec4(center * 2.0 / vec2(size) - 1.0, 0.0, 1.0);
  gl_PointSize = 2.0 * lengthPx * uFlareScale;
  vWidth = lengthPx / halfWidth;
  vEnergy = energy / halfWidth;
}`;

const LENS_FLARE_FRAG = `uniform float uIntensity;
uniform vec3 uTailColor;
uniform int uAxisCount;

varying float vWidth;
varying float vEnergy;

void main() {
  vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
  float distanceToAxis = min(p.x, p.y);
  if (uAxisCount == 3) {
    distanceToAxis = min(p.x, abs(0.5 * p.x - 0.8660254 * p.y));
  } else if (uAxisCount == 4) {
    distanceToAxis = min(distanceToAxis, 0.70710678 * abs(p.x - p.y));
  }

  float t = length(p);
  float falloff = 1.0 / (1.0 + 2.64 * t);
  float d = distanceToAxis * vWidth;
  float profile = exp2(-6.0 * d * d);
  float strength = vEnergy * uIntensity * 0.22 * profile * falloff * falloff;
  strength *= 1.0 - smoothstep(0.72, 1.0, t);
  vec3 color = mix(vec3(1.0), uTailColor, sqrt(min(t * 1.5, 1.0)));
  gl_FragColor = vec4(color * strength, 1.0);
}`;

class LensFlarePass extends THREE.ShaderMaterial {
  // Placeholder dummy for TS; real pass extends Effect/Pass below
}
void LensFlarePass;

import { Pass } from "postprocessing";

class CustomLensFlarePass extends Pass {
  flareScale: number;
  resolution = new THREE.Vector2(1, 1);
  flareTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  flareScene = new THREE.Scene();
  points = new THREE.BufferGeometry();
  flareMaterial = new THREE.ShaderMaterial({
    ...PASS_FULLSCREEN_OPTS,
    defines: { TILE_SIZE: 8 },
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: 0 },
      uHotspotPower: { value: 1 },
      uGate: { value: 0 },
      uFlareScale: { value: 0.5 },
      uAxisCount: { value: 3 },
      uIntensity: { value: 0 },
      uStreakScale: { value: 1 },
      uTailColor: { value: new THREE.Color() },
    },
    vertexShader: LENS_FLARE_VERT,
    fragmentShader: LENS_FLARE_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
  });
  compositeMaterial = new THREE.ShaderMaterial({
    ...PASS_FULLSCREEN_OPTS,
    uniforms: {
      tBase: { value: null },
      tFlare: { value: this.flareTarget.texture },
    },
    vertexShader:
      "varying vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,1.0,1.0);}",
    fragmentShader: `uniform sampler2D tBase;
uniform sampler2D tFlare;

varying vec2 vUv;

void main() {
  vec3 base = texture2D(tBase, vUv).rgb;
  vec3 flare = texture2D(tFlare, vUv).rgb;

  gl_FragColor = vec4(base + flare, 1.0);
  #include <colorspace_fragment>
}`,
  });

  constructor({
    flareDownsample = 0.5,
    starRays = 6,
    intensity = 0.7,
    threshold = 0.98,
    streakScale = 8,
    hotspotPower = 2,
    gate = 0.08,
    tailColor = "#ffa300",
  }: {
    flareDownsample?: number;
    starRays?: number;
    intensity?: number;
    threshold?: number;
    streakScale?: number;
    hotspotPower?: number;
    gate?: number;
    tailColor?: string;
  }) {
    super("LensFlarePass");
    this.flareScale = THREE.MathUtils.clamp(flareDownsample, 0.2, 1);
    this.flareTarget.texture.name = "LensFlarePass.Target";
    const pts = new THREE.Points(this.points, this.flareMaterial);
    pts.frustumCulled = false;
    this.flareScene.background = new THREE.Color(0);
    this.flareScene.add(pts);
    this.fullscreenMaterial = this.compositeMaterial;
    this.setParams({
      starRays,
      intensity,
      threshold,
      streakScale,
      hotspotPower,
      gate,
      tailColor,
    });
  }

  setParams({
    starRays,
    intensity,
    threshold,
    streakScale,
    hotspotPower,
    gate,
    tailColor,
  }: {
    starRays: number;
    intensity: number;
    threshold: number;
    streakScale: number;
    hotspotPower: number;
    gate: number;
    tailColor: string;
  }) {
    const u = this.flareMaterial.uniforms;
    u.uThreshold.value = threshold;
    u.uHotspotPower.value = hotspotPower;
    u.uGate.value = gate;
    u.uIntensity.value = intensity;
    u.uStreakScale.value = streakScale;
    u.uTailColor.value.set(tailColor);
    u.uAxisCount.value = starRays >= 8 ? 4 : starRays >= 6 ? 3 : 2;
  }

  setFlareDownsample(scale: number) {
    this.flareScale = THREE.MathUtils.clamp(scale, 0.2, 1);
    this.setSize(this.resolution.x, this.resolution.y);
  }

  override setSize(w: number, h: number) {
    this.resolution.set(
      Math.max(1, Math.floor(w)),
      Math.max(1, Math.floor(h))
    );
    const cols = Math.ceil(this.resolution.x / 8);
    const rows = Math.ceil(this.resolution.y / 8);
    this.points.setDrawRange(0, cols * rows);
    this.flareMaterial.uniforms.uFlareScale.value = this.flareScale;
    this.flareTarget.setSize(
      Math.max(1, Math.floor(this.resolution.x * this.flareScale)),
      Math.max(1, Math.floor(this.resolution.y * this.flareScale))
    );
  }

  override render(
    renderer: THREE.WebGLRenderer,
    inputBuffer: THREE.WebGLRenderTarget,
    outputBuffer: THREE.WebGLRenderTarget
  ) {
    if (!inputBuffer) return;
    this.flareMaterial.uniforms.tDiffuse.value = inputBuffer.texture;
    renderer.setRenderTarget(this.flareTarget);
    renderer.render(this.flareScene, this.camera);
    this.compositeMaterial.uniforms.tBase.value = inputBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
  }

  override dispose() {
    this.flareTarget.dispose();
    this.points.dispose();
    this.flareMaterial.dispose();
    this.compositeMaterial.dispose();
  }
}

void Effect;

class PointerTrailHelper {
  cssResolution = new THREE.Vector2(1, 1);
  devicePixelRatio = 1;
  trail = Array.from({ length: 16 }, () => new THREE.Vector2(0.5, 0.5));
  trailStrength = Array.from({ length: 16 }, () => 0);
  lastPointerCell = new THREE.Vector2(-1, -1);
  pixelSize = 16;
  uniforms = {
    uTrail: { value: this.trail },
    uTrailStrength: { value: this.trailStrength },
    uTrailCount: { value: 14 },
    uPointerColor: { value: new THREE.Color("#c0fe04") },
    uPointerOpacity: { value: 1 },
    uPointerDotRadius: { value: 0.8 },
    uPointerPixelSize: { value: this.pixelSize },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uDevicePixelRatio: { value: this.devicePixelRatio },
  };

  setColor(hex: string) {
    this.uniforms.uPointerColor.value.set(hex);
  }
  setPixelSize(px: number) {
    this.pixelSize = px;
    this.uniforms.uPointerPixelSize.value = px;
  }
  setDisplayMetrics(w: number, h: number, dpr: number) {
    this.cssResolution.set(Math.max(1, w), Math.max(1, h));
    this.devicePixelRatio = Math.max(1, dpr);
    this.uniforms.uDevicePixelRatio.value = this.devicePixelRatio;
  }
  setResolution(w: number, h: number) {
    this.uniforms.uResolution.value.set(Math.max(1, w), Math.max(1, h));
  }
  updatePointer(uv: THREE.Vector2, active: boolean, delta: number) {
    const cellW = Math.max(
      this.pixelSize / Math.max(this.cssResolution.x, 1),
      1e-6
    );
    const cellH = Math.max(
      this.pixelSize / Math.max(this.cssResolution.y, 1),
      1e-6
    );
    for (let i = active ? 1 : 0; i < 14; i++) {
      this.trailStrength[i] = THREE.MathUtils.damp(
        this.trailStrength[i],
        0,
        2,
        delta
      );
    }
    if (active) {
      const cx = Math.floor(uv.x / cellW);
      const cy = Math.floor(uv.y / cellH);
      if (cx !== this.lastPointerCell.x || cy !== this.lastPointerCell.y) {
        for (let i = 13; i > 0; i--) {
          this.trail[i].copy(this.trail[i - 1]);
          this.trailStrength[i] = this.trailStrength[i - 1];
        }
        this.lastPointerCell.set(cx, cy);
      }
      this.trail[0].set(uv.x, uv.y);
      this.trailStrength[0] = 1;
      return;
    }
    this.lastPointerCell.set(-1, -1);
  }
}

function makeSimTarget(w: number, h: number) {
  return new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
  });
}

function makeFluidMaterial(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>
) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv;

void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false,
  });
}

class FluidPushPass extends Pass {
  simResolution: number;
  simWidth = 1;
  simHeight = 1;
  viewportWidth = 1;
  viewportHeight = 1;
  pressureIterations: number;
  effectEnabled = true;
  pointerOverlayEnabled = true;
  resolution = new THREE.Vector2(1, 1);
  pointerOverlay = new PointerTrailHelper();
  pointer = new THREE.Vector2(-1, -1);
  pointerDelta = new THREE.Vector2(0, 0);

  velocityRead = makeSimTarget(1, 1);
  velocityWrite = makeSimTarget(1, 1);
  curlTarget = makeSimTarget(1, 1);
  vortTarget = makeSimTarget(1, 1);
  divergenceTarget = makeSimTarget(1, 1);
  pressureA = makeSimTarget(1, 1);
  pressureB = makeSimTarget(1, 1);
  projectedVelocityTarget = makeSimTarget(1, 1);

  curlMaterial: THREE.ShaderMaterial;
  vorticityMaterial: THREE.ShaderMaterial;
  divergenceMaterial: THREE.ShaderMaterial;
  clearMaterial: THREE.ShaderMaterial;
  pressureMaterial: THREE.ShaderMaterial;
  gradientMaterial: THREE.ShaderMaterial;
  advectMaterial: THREE.ShaderMaterial;
  displayMaterial: THREE.ShaderMaterial;

  constructor({
    strength = 0.3,
    radius = 1.5,
    velocityScale = 1,
    chromaticStrength = 0.002,
    pressureIterations = 4,
    curlStrength = 0,
    velocityDissipation = 3,
    simResolution = 160,
  } = {}) {
    super("FluidPushPass");
    this.simResolution = simResolution;
    this.pressureIterations = pressureIterations;
    const texel = new THREE.Vector2(1, 1);
    const res = new THREE.Vector2(1, 1);

    this.curlMaterial = makeFluidMaterial(
      `uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  float left = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
  float right = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
  float top = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
  float bottom = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
  float value = 0.5 * (right - left - top + bottom);
  gl_FragColor = vec4(value, 0.0, 0.0, 1.0);
}`,
      { uVelocity: { value: null }, uTexelSize: { value: texel.clone() } }
    );

    this.vorticityMaterial = makeFluidMaterial(
      `uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexelSize;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform vec2 uPointerDelta;
uniform float uCurlStrength;
uniform float uSplatRadius;
uniform float uSplatForce;
varying vec2 vUv;

vec2 curlForce() {
  if (uCurlStrength == 0.0) return vec2(0.0);
  float left = abs(texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)).x);
  float right = abs(texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)).x);
  float top = abs(texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)).x);
  float bottom = abs(texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)).x);
  float center = texture2D(uCurl, vUv).x;

  vec2 force = vec2(top - bottom, right - left);
  float forceLength = length(force);
  if (forceLength > 0.0001) {
    force /= forceLength;
  } else {
    force = vec2(0.0);
  }

  force *= uCurlStrength * center;
  force.y *= -1.0;
  return force;
}

void main() {
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity += curlForce() * 0.016;
  velocity = clamp(velocity, vec2(-1000.0), vec2(1000.0));

  vec2 mouseUv = uPointer / max(uResolution, vec2(0.0001));
  vec2 diff = vUv - mouseUv;
  diff.x *= uResolution.x / max(uResolution.y, 0.0001);
  float pointerMask = exp(-dot(diff, diff) / max(uSplatRadius, 0.0001));
  velocity += (uPointerDelta / max(uResolution, vec2(0.0001))) * pointerMask * uSplatForce;

  gl_FragColor = vec4(velocity, 0.0, 1.0);
}`,
      {
        uVelocity: { value: null },
        uCurl: { value: null },
        uTexelSize: { value: texel.clone() },
        uResolution: { value: res.clone() },
        uPointer: { value: this.pointer },
        uPointerDelta: { value: this.pointerDelta },
        uCurlStrength: { value: curlStrength },
        uSplatRadius: { value: Math.max(0.002 * radius, 5e-4) },
        uSplatForce: { value: Math.max(3000 * velocityScale, 0) },
      }
    );

    this.divergenceMaterial = makeFluidMaterial(
      `uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  float left = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
  float right = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
  float top = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
  float bottom = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;
  float divergence = 0.5 * (right - left + top - bottom);
  gl_FragColor = vec4(divergence, 0.0, 0.0, 1.0);
}`,
      { uVelocity: { value: null }, uTexelSize: { value: texel.clone() } }
    );

    this.clearMaterial = makeFluidMaterial(
      `void main() {
  gl_FragColor = vec4(0.0);
}`,
      {}
    );

    this.pressureMaterial = makeFluidMaterial(
      `uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  float left = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float right = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float top = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  float bottom = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float divergence = texture2D(uDivergence, vUv).x;
  float pressure = (left + right + top + bottom - divergence) * 0.25;
  gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
}`,
      {
        uPressure: { value: null },
        uDivergence: { value: null },
        uTexelSize: { value: texel.clone() },
      }
    );

    this.gradientMaterial = makeFluidMaterial(
      `uniform sampler2D uVelocity;
uniform sampler2D uPressure;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  float left = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float right = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float top = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  float bottom = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity -= vec2(right - left, top - bottom);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}`,
      {
        uVelocity: { value: null },
        uPressure: { value: null },
        uTexelSize: { value: texel.clone() },
      }
    );

    this.advectMaterial = makeFluidMaterial(
      `uniform sampler2D uVelocity;
uniform sampler2D uProjectedVelocity;
uniform vec2 uTexelSize;
uniform float uDissipation;
varying vec2 vUv;

void main() {
  vec2 velocity = texture2D(uProjectedVelocity, vUv).xy;
  vec2 coord = clamp(vUv - velocity * uTexelSize * 0.016, 0.0, 1.0);
  vec2 advected = texture2D(uProjectedVelocity, coord).xy;
  advected /= 1.0 + uDissipation * 0.016;
  gl_FragColor = vec4(advected, 0.0, 1.0);
}`,
      {
        uVelocity: { value: null },
        uProjectedVelocity: { value: null },
        uTexelSize: { value: texel.clone() },
        uDissipation: { value: velocityDissipation },
      }
    );

    this.displayMaterial = makeFluidMaterial(
      `uniform sampler2D tDiffuse;
uniform sampler2D uVelocity;
uniform vec2 uSimSize;
uniform float uDisplacementStrength;
uniform float uChromaticBoost;
uniform float uEffectEnabled;

vec3 spectrum(float x) {
  return cos((x - vec3(0.0, 0.5, 1.0)) * vec3(0.6, 1.0, 0.5) * 3.14);
}

vec4 getFluidDisplayColor(vec2 uv) {
  if (uEffectEnabled < 0.5) return texture2D(tDiffuse, uv);
  vec2 velocity = texture2D(uVelocity, uv).xy;
  vec2 displacement = velocity / max(uSimSize, vec2(1.0)) * uDisplacementStrength;
  float velocityMagnitude = length(displacement);

  const int samples = 4;
  vec4 color = vec4(0.0);
  vec3 weightSum = vec3(0.0);

  for (int index = 0; index < samples; index++) {
    float t = float(index) / float(samples - 1);
    vec3 weight = max(vec3(0.0), cos((t - vec3(0.0, 0.5, 1.0)) * 3.14159 * 0.5));
    vec4 sampleColor = texture2D(tDiffuse, clamp(uv - displacement * 0.3 * (t + 0.3) * velocityMagnitude, 0.0, 1.0));
    color.rgb += sampleColor.rgb * weight;
    color.a += sampleColor.a * (weight.r + weight.g + weight.b) / 3.0;
    weightSum += weight;
  }

  color.rgb /= max(weightSum, vec3(0.0001));
  color.a /= max((weightSum.r + weightSum.g + weightSum.b) / 3.0, 0.0001);

  vec3 spectralHighlight = spectrum(sin(velocityMagnitude * 2.0) * 0.4 + 0.6);
  color.rgb += spectralHighlight * smoothstep(0.2, 0.8, velocityMagnitude) * 0.5 * uChromaticBoost;

  return color;
}

uniform vec2 uTrail[16];
uniform float uTrailStrength[16];
uniform float uTrailCount;
uniform vec3 uPointerColor;
uniform float uPointerOpacity;
uniform float uPointerDotRadius;
uniform float uPointerPixelSize;
uniform vec2 uResolution;
uniform float uDevicePixelRatio;

float cellEquals(vec2 a, vec2 b) {
  vec2 d = abs(a - b);
  return 1.0 - step(0.5, max(d.x, d.y));
}

vec4 applyPointerOverlay(vec2 uv, vec4 baseColor) {
  if (uPointerOpacity <= 0.0) return baseColor;
  float cssPixelSize = uPointerPixelSize * max(uDevicePixelRatio, 1.0);
  vec2 normalizedPixelSize = vec2(
    cssPixelSize / max(uResolution.x, 1.0),
    cssPixelSize / max(uResolution.y, 1.0)
  );

  vec2 safePixelSize = max(normalizedPixelSize, vec2(1e-6));
  vec2 cellId = floor(uv / safePixelSize);
  vec2 cellUV = fract(uv / safePixelSize);

  float highlight = 0.0;
  for (int i = 0; i < 16; i++) {
    float enabled = step(float(i), uTrailCount - 1.0);
    vec2 pointerCell = floor(uTrail[i] / safePixelSize);
    float isSame = cellEquals(cellId, pointerCell);
    float weight = clamp(uTrailStrength[i], 0.0, 1.0);
    highlight = max(highlight, enabled * isSame * weight);
  }

  float distToCenter = distance(cellUV, vec2(0.5));
  float aa = fwidth(distToCenter) * 1.5;
  float radius = clamp(uPointerDotRadius, 0.0, 1.0);
  float circleMask = smoothstep(radius, radius - aa, distToCenter);
  float overlayAlpha = circleMask * highlight * clamp(uPointerOpacity, 0.0, 1.0);
  baseColor.rgb = mix(baseColor.rgb, uPointerColor, overlayAlpha);

  return baseColor;
}

varying vec2 vUv;

void main() {
  vec4 color = getFluidDisplayColor(vUv);
  gl_FragColor = applyPointerOverlay(vUv, color);
  #include <colorspace_fragment>
}`,
      {
        tDiffuse: { value: null },
        uVelocity: { value: null },
        uSimSize: { value: new THREE.Vector2(simResolution, simResolution) },
        uDisplacementStrength: { value: Math.max(strength / 0.3, 0) },
        uChromaticBoost: { value: Math.max(chromaticStrength / 0.004, 0) },
        uEffectEnabled: { value: 1 },
        ...this.pointerOverlay.uniforms,
      }
    );

    this.fullscreenMaterial = this.displayMaterial;
  }

  setEffectEnabled(v: boolean) {
    this.effectEnabled = v;
    this.displayMaterial.uniforms.uEffectEnabled.value = v ? 1 : 0;
  }
  setPointerOverlayEnabled(v: boolean) {
    this.pointerOverlayEnabled = v;
    this.displayMaterial.uniforms.uPointerOpacity.value = v ? 1 : 0;
  }
  setPointerColor(hex: string) {
    this.pointerOverlay.setColor(hex);
  }
  setPointerPixelSize(px: number) {
    this.pointerOverlay.setPixelSize(px);
    if (this.pointerOverlayEnabled) {
      this.displayMaterial.uniforms.uPointerOpacity.value = 1;
    }
  }
  setDisplayMetrics(w: number, h: number, dpr: number) {
    this.pointerOverlay.setDisplayMetrics(w, h, dpr);
  }
  updatePointer(uv: THREE.Vector2, active: boolean, delta: number) {
    this.pointerOverlay.updatePointer(uv, active, delta);
  }
  setPointer(v: THREE.Vector2) {
    this.pointer.copy(v);
  }
  setPointerDelta(v: THREE.Vector2) {
    this.pointerDelta.copy(v);
  }

  override setSize(w: number, h: number) {
    this.viewportWidth = Math.max(1, w);
    this.viewportHeight = Math.max(1, h);
    const aspect = this.viewportWidth / this.viewportHeight;
    if (aspect > 1) {
      this.simWidth = Math.round(this.simResolution * aspect);
      this.simHeight = this.simResolution;
    } else {
      this.simWidth = this.simResolution;
      this.simHeight = Math.round(this.simResolution / Math.max(aspect, 1e-4));
    }

    this.velocityRead.setSize(this.simWidth, this.simHeight);
    this.velocityWrite.setSize(this.simWidth, this.simHeight);
    this.curlTarget.setSize(this.simWidth, this.simHeight);
    this.vortTarget.setSize(this.simWidth, this.simHeight);
    this.divergenceTarget.setSize(this.simWidth, this.simHeight);
    this.pressureA.setSize(this.simWidth, this.simHeight);
    this.pressureB.setSize(this.simWidth, this.simHeight);
    this.projectedVelocityTarget.setSize(this.simWidth, this.simHeight);

    const tx = 1 / this.simWidth;
    const ty = 1 / this.simHeight;
    this.resolution.set(this.viewportWidth, this.viewportHeight);
    this.pointerOverlay.setResolution(this.viewportWidth, this.viewportHeight);
    for (const mat of [
      this.curlMaterial,
      this.vorticityMaterial,
      this.divergenceMaterial,
      this.pressureMaterial,
      this.gradientMaterial,
      this.advectMaterial,
    ]) {
      mat.uniforms.uTexelSize?.value.set(tx, ty);
    }
    this.vorticityMaterial.uniforms.uResolution.value.copy(this.resolution);
    this.displayMaterial.uniforms.uSimSize.value.set(
      this.simWidth,
      this.simHeight
    );
  }

  private renderMat(
    renderer: THREE.WebGLRenderer,
    mat: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget
  ) {
    this.fullscreenMaterial = mat;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    inputBuffer: THREE.WebGLRenderTarget,
    outputBuffer: THREE.WebGLRenderTarget
  ) {
    if (!inputBuffer) return;
    const prevTarget = renderer.getRenderTarget();

    if (this.effectEnabled) {
      if (this.vorticityMaterial.uniforms.uCurlStrength.value !== 0) {
        this.curlMaterial.uniforms.uVelocity.value = this.velocityRead.texture;
        this.renderMat(renderer, this.curlMaterial, this.curlTarget);
        this.vorticityMaterial.uniforms.uCurl.value = this.curlTarget.texture;
      }

      this.vorticityMaterial.uniforms.uVelocity.value =
        this.velocityRead.texture;
      this.renderMat(renderer, this.vorticityMaterial, this.vortTarget);

      this.divergenceMaterial.uniforms.uVelocity.value =
        this.vortTarget.texture;
      this.renderMat(renderer, this.divergenceMaterial, this.divergenceTarget);

      this.renderMat(renderer, this.clearMaterial, this.pressureA);
      let readP = this.pressureA;
      let writeP = this.pressureB;
      for (let i = 0; i < this.pressureIterations; i++) {
        this.pressureMaterial.uniforms.uPressure.value = readP.texture;
        this.pressureMaterial.uniforms.uDivergence.value =
          this.divergenceTarget.texture;
        this.renderMat(renderer, this.pressureMaterial, writeP);
        const tmp = readP;
        readP = writeP;
        writeP = tmp;
      }

      this.gradientMaterial.uniforms.uVelocity.value = this.vortTarget.texture;
      this.gradientMaterial.uniforms.uPressure.value = readP.texture;
      this.renderMat(
        renderer,
        this.gradientMaterial,
        this.projectedVelocityTarget
      );

      this.advectMaterial.uniforms.uVelocity.value = this.velocityRead.texture;
      this.advectMaterial.uniforms.uProjectedVelocity.value =
        this.projectedVelocityTarget.texture;
      this.renderMat(renderer, this.advectMaterial, this.velocityWrite);

      const tmp = this.velocityRead;
      this.velocityRead = this.velocityWrite;
      this.velocityWrite = tmp;
    }

    this.displayMaterial.uniforms.tDiffuse.value = inputBuffer.texture;
    this.displayMaterial.uniforms.uVelocity.value = this.velocityRead.texture;
    this.fullscreenMaterial = this.displayMaterial;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(prevTarget);
  }

  override dispose() {
    this.velocityRead.dispose();
    this.velocityWrite.dispose();
    this.curlTarget.dispose();
    this.vortTarget.dispose();
    this.divergenceTarget.dispose();
    this.pressureA.dispose();
    this.pressureB.dispose();
    this.projectedVelocityTarget.dispose();
    this.curlMaterial.dispose();
    this.vorticityMaterial.dispose();
    this.divergenceMaterial.dispose();
    this.clearMaterial.dispose();
    this.pressureMaterial.dispose();
    this.gradientMaterial.dispose();
    this.advectMaterial.dispose();
    this.displayMaterial.dispose();
  }
}

export function PostEffectsComposer({
  flareDownsample = 0.5,
  intensity: propIntensity,
  threshold: propThreshold,
  streakScale: propStreakScale,
  hotspotPower: propHotspotPower,
  gate: propGate,
  sectionPosition,
  brightSourceSectionNames,
}: {
  flareDownsample?: number;
  intensity?: number;
  threshold?: number;
  streakScale?: number;
  hotspotPower?: number;
  gate?: number;
  sectionPosition: SectionRectInfo[];
  brightSourceSectionNames: string[];
}) {
  const { size, gl } = useThree();
  const { uvRef, insideRef } = usePointerPosition();
  const { resolvedTheme } = useThemeMode();
  const isMobile = useIsMobile();

  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const {
    intensity: ctlIntensity,
    threshold: ctlThreshold,
    streakScale: ctlStreakScale,
    hotspotPower: ctlHotspotPower,
    gate: ctlGate,
    starRays,
    tailColorLight,
    tailColorDark,
  } = useControls({
    lensFlare: folder(
      {
        starRays: {
          value: 6,
          options: { "4 Rays": 4, "6 Rays": 6, "8 Rays": 8 },
          label: "Star Rays",
        },
        intensity: {
          value: propIntensity ?? 0.7,
          min: 0,
          max: 1,
          step: 0.001,
          label: "Intensity",
        },
        threshold: {
          value: propThreshold ?? 0.98,
          min: 0,
          max: 1,
          step: 0.001,
          label: "Threshold",
        },
        streakScale: {
          value: propStreakScale ?? 8,
          min: 1,
          max: 32,
          step: 0.1,
          label: "Streak Scale",
        },
        hotspotPower: {
          value: propHotspotPower ?? 2,
          min: 1,
          max: 32,
          step: 0.1,
          label: "Hotspot Power",
        },
        gate: {
          value: propGate ?? 0.08,
          min: 0,
          max: 1,
          step: 0.01,
          label: "Gate",
        },
        tailColorLight: { value: "#ffa300", label: "Tail Color (Light)" },
        tailColorDark: { value: "#1600ff", label: "Tail Color (Dark)" },
      },
      { collapsed: true }
    ),
  });

  const intensity = propIntensity ?? ctlIntensity;
  const threshold = propThreshold ?? ctlThreshold;
  const streakScale =
    (propStreakScale ?? ctlStreakScale) *
    (Math.max(1, size.width) / 1920) *
    (isMobile ? 2 : 1);
  const hotspotPower = propHotspotPower ?? ctlHotspotPower;
  const gate = propGate ?? ctlGate;
  const tailColor = resolvedTheme === "dark" ? tailColorDark : tailColorLight;

  const composerRef = useRef<{
    inputBuffer: THREE.WebGLRenderTarget;
    outputBuffer: THREE.WebGLRenderTarget;
    passes: Pass[];
  } | null>(null);
  const dprRef = useRef(1);
  const ptrPxRef = useRef(new THREE.Vector2(-1, -1));
  const deltaPxRef = useRef(new THREE.Vector2(0, 0));
  const prevPxRef = useRef(new THREE.Vector2(-1, -1));
  const overlayUvRef = useRef(new THREE.Vector2(-1, -1));
  const solidOverlayRef = useRef(false);
  const lastMoveTimeRef = useRef(Number.NEGATIVE_INFINITY);

  const flarePass = useMemo(
    () =>
      new CustomLensFlarePass({
        flareDownsample,
        starRays,
        intensity,
        threshold,
        streakScale,
        hotspotPower,
        gate,
        tailColor,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  flarePass.enabled = true;

  const fluidPass = useMemo(() => new FluidPushPass({}), []);
  fluidPass.enabled = true;

  useEffect(() => {
    flarePass.setParams({
      starRays,
      intensity,
      threshold,
      streakScale,
      hotspotPower,
      gate,
      tailColor,
    });
  }, [
    flarePass,
    starRays,
    intensity,
    threshold,
    streakScale,
    hotspotPower,
    gate,
    tailColor,
  ]);

  useEffect(() => {
    flarePass.setFlareDownsample(flareDownsample);
  }, [flarePass, flareDownsample]);

  useEffect(() => {
    fluidPass.setPointerColor("#c0fe04");
    fluidPass.setPointerPixelSize(16);
  }, [fluidPass]);

  useEffect(() => {
    return () => {
      flarePass.dispose();
      fluidPass.dispose();
    };
  }, [flarePass, fluidPass]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const dpr = Math.min(gl.getPixelRatio(), 2);
    dprRef.current = dpr;
    const w = Math.max(1, Math.floor(size.width * dpr));
    const h = Math.max(1, Math.floor(size.height * dpr));
    composer.inputBuffer.setSize(w, h);
    composer.outputBuffer.setSize(w, h);
    for (const p of composer.passes) p.setSize(w, h);
    fluidPass.setDisplayMetrics(size.width, size.height, dpr);
  }, [fluidPass, gl, size.width, size.height]);

  useFrame((_, delta) => {
    solidOverlayRef.current = hysteresisCheck(
      solidOverlayRef.current,
      getOverlayProgress(),
      OVERLAY_THRESHOLDS.solidEffect
    );
    const flareActive =
      intensity > 1e-4 &&
      !solidOverlayRef.current &&
      anySectionInViewport(sectionPosition, brightSourceSectionNames);
    flarePass.enabled = flareActive;

    const ptrActive = insideRef.current && !isMobile && !reducedMotion;
    const dpr = dprRef.current;
    if (ptrActive) {
      const px = uvRef.current.x * size.width * dpr;
      const py = uvRef.current.y * size.height * dpr;
      if (prevPxRef.current.x >= 0 && prevPxRef.current.y >= 0) {
        deltaPxRef.current.set(
          px - prevPxRef.current.x,
          py - prevPxRef.current.y
        );
      } else {
        deltaPxRef.current.set(0, 0);
      }
      ptrPxRef.current.set(px, py);
      prevPxRef.current.set(px, py);
    } else {
      deltaPxRef.current.multiplyScalar(0.9);
    }

    const movingSq = ptrActive ? deltaPxRef.current.lengthSq() : 0;
    const now = performance.now();
    if (movingSq > 1) lastMoveTimeRef.current = now;
    const idleTimedOut = now - lastMoveTimeRef.current > 600;
    const fluidOn =
      !isMobile && !reducedMotion && !solidOverlayRef.current && !idleTimedOut;
    const pointerTrailOn = solidOverlayRef.current && !isMobile && !reducedMotion;

    if (!flareActive || fluidOn || pointerTrailOn) {
      flarePass.renderToScreen = false;
      fluidPass.enabled = true;
      fluidPass.renderToScreen = true;
    } else {
      flarePass.renderToScreen = true;
      fluidPass.enabled = false;
    }

    fluidPass.setEffectEnabled(fluidOn);
    fluidPass.setPointerOverlayEnabled(pointerTrailOn);
    fluidPass.setPointer(ptrPxRef.current);
    fluidPass.setPointerDelta(deltaPxRef.current);
    if (ptrActive) overlayUvRef.current.set(uvRef.current.x, uvRef.current.y);
    else overlayUvRef.current.set(-1, -1);
    fluidPass.updatePointer(
      overlayUvRef.current,
      ptrActive && pointerTrailOn,
      delta
    );
  }, 0);

  return (
    <EffectComposer
      ref={composerRef as never}
      multisampling={0}
      autoClear
      renderPriority={998}
      frameBufferType={THREE.HalfFloatType}
    >
      <primitive object={flarePass} />
      <primitive object={fluidPass} />
    </EffectComposer>
  );
}
