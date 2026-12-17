"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { folder, useControls } from "leva";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { usePointerPosition } from "@/components/providers/PointerProvider";
import { useIsMobile } from "@/lib/hyperspace-store";
import {
  frameSkipDivisor,
  getOverlayProgress,
  normalizeOverlay01,
} from "@/components/home/scene-helpers";

const SKY_THEME_PALETTES = {
  light: { bg: "#ffead6", vignette: "#6196ff", output: "#acffb9" },
  dark: { bg: "#2c4bd5", vignette: "#00000d", output: "#00344C" },
};

const SKY_MIX = {
  light: { outputMix: 0.65, edgeIntensity: -0.16 },
  dark: { outputMix: 0.95, edgeIntensity: -0.82 },
};

const DEFAULT_LIGHT_CENTER = new THREE.Vector2(0.5, -0.1);

function hexToVec3(hex: string): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

function paletteToVec3(p: { bg: string; vignette: string; output: string }) {
  return {
    bg: hexToVec3(p.bg),
    vignette: hexToVec3(p.vignette),
    output: hexToVec3(p.output),
  };
}

const PASS_VERTEX_SHADER = `precision mediump float;
precision mediump int;

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const OUTPUT_VERTEX_SHADER = `precision mediump float;
precision mediump int;

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}`;

const VIGNETTE_FRAG = `precision mediump float;
precision mediump int;
varying vec2 vUv;
uniform float uRadius;
uniform float uFalloff;
uniform float uMix;
uniform float uDisplace;
uniform float uSkew;
uniform float uAngle;
uniform vec3 uVignetteColor;
uniform vec2 uPos;
uniform vec2 uResolution;
uniform vec3 uClearColor;
uniform float uEdgeIntensity;

mat2 rot(float a) {
  return mat2(cos(a),-sin(a),sin(a),cos(a));
}
void main() {
  vec2 uv = vUv;
  vec4 color = vec4(vec3(1.), 0.);
  float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  float displacement = (luma - 0.5) * uDisplace * 0.5;
  vec2 aspectRatio = vec2(uResolution.x/uResolution.y, 1.0);
  vec2 skew = vec2(uSkew, 1.0 - uSkew);
  float halfRadius = uRadius * 0.5;
  float innerEdge = halfRadius - uFalloff * halfRadius * 0.5;
  float outerEdge = halfRadius + uFalloff * halfRadius * 0.5;
  vec2 pos = uPos;
  vec2 scaledUV = uv * aspectRatio * rot(uAngle * 6.28318530718) * skew;
  vec2 scaledPos = pos * aspectRatio * rot(uAngle * 6.28318530718) * skew;
  float radius = distance(scaledUV, scaledPos);
  float falloff = smoothstep(innerEdge + displacement, outerEdge + displacement, radius);

  float brighten = max(uEdgeIntensity, 0.0);
  float darken = max(-uEdgeIntensity, 0.0);
  falloff = mix(falloff, 0.0, brighten);
  falloff = mix(falloff, 1.0, darken);

  vec3 mixed = mix(uClearColor, uVignetteColor, falloff);
  gl_FragColor = vec4(mixed, falloff);
}`;

const SWIRL_FRAG = `precision mediump float;
precision mediump int;
varying vec2 vUv;
uniform vec2 uResolution;
uniform sampler2D tInput;
uniform float uRadius;
uniform float uAngle;
uniform float uPhase;
uniform float uTime;
uniform float uMix;
uniform vec2 uPos;

void main() {
  vec2 uv = vUv;
  float angle = uAngle * 10.;
  vec2 originalUV = uv;
  vec2 pos = uPos;
  uv -= pos;
  vec2 R = vec2(uv.x * uResolution.x / uResolution.y, uv.y);
  float distanceToCenter = length(R);
  if (distanceToCenter <= uRadius) {
    float rot = atan(R.y, R.x) + angle * smoothstep(uRadius, 0., distanceToCenter);
    uv = vec2(cos(rot + uTime / 20. + uPhase * 6.28318530718), sin(rot + uTime / 20. + uPhase * 6.28318530718));
    uv = distanceToCenter * uv + pos;
  }
  float t = smoothstep(0., uRadius, distanceToCenter);
  vec2 mixedUV = mix(uv, originalUV, t);
  gl_FragColor = texture2D(tInput, mix(vUv, mixedUV, uMix));
}`;

const SINE_FRAG = `precision mediump float;
precision mediump int;
varying vec2 vUv;
uniform sampler2D tInput;
uniform float uMixRadius;
uniform vec2 uPos;
uniform float uFrequency;
uniform float uAmplitude;
uniform float uRotation;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMousePos;
uniform float uTrackMouse;

void main() {
  vec2 uv = vUv;
  vec2 waveCoord = vUv.xy * 2.0 - 1.0;
  float time = uTime * 0.25;
  float frequency = 20.0 * uFrequency;
  float amp = uAmplitude * 0.2;
  float waveX = sin((waveCoord.y + uPos.y) * frequency + (time)) * amp;
  float waveY = sin((waveCoord.x - uPos.x) * frequency + (time)) * amp;
  waveCoord.xy += vec2(mix(waveX, 0., uRotation), mix(0., waveY, uRotation));
  vec2 finalUV = waveCoord * 0.5 + 0.5;
  float aspectRatio = uResolution.x/uResolution.y;
  vec2 mPos = uPos + mix(vec2(0.), (uMousePos-0.5), uTrackMouse);
  float dist = (max(0.,1.-distance(uv * vec2(aspectRatio, 1.), mPos * vec2(aspectRatio, 1.)) * 4. * (1. - uMixRadius)));
  uv = mix(uv, finalUV, dist);
  gl_FragColor = texture2D(tInput, uv);
}`;

const BOKEH_FRAG = `precision mediump float;
precision mediump int;
varying vec2 vUv;
uniform sampler2D tInput;
uniform sampler2D tBlueNoise;
uniform float uAmount;
uniform float uTilt;
uniform float uTime;
uniform vec2 uPos;
uniform vec2 uResolution;
uniform vec2 uBlueNoiseResolution;
uniform vec2 uMousePos;
uniform float uTrackMouse;

#define PI 3.14159265
#define PI2 6.28318530718
#define ITERATIONS 32.0
#define GOLDEN_ANGLE 2.39996323

vec2 Sample(in float theta, inout float r) {
  r += 1.0 / r;
  return (r - 1.0) * vec2(cos(theta), sin(theta));
}

float getBlueNoiseOffset(vec2 st) {
  vec2 texSize = uBlueNoiseResolution;
  vec2 uv = fract(st * (uResolution/texSize) * vec2(texSize.x/texSize.y, 1.0));
  vec4 blueNoise = texture2D(tBlueNoise, uv);
  return mod((blueNoise.r - 0.5) * PI2, PI2);
}

vec4 Bokeh(sampler2D tex, vec2 uv, float blurRadius) {
  vec3 accumulatedColor = vec3(0.0);
  vec3 accumulatedWeights = vec3(0.0);
  float accumulatedAlpha = 0.0;
  float aspectRatio = uResolution.x / uResolution.y;
  vec2 basePixelSize = vec2(1.0 / aspectRatio, 1.0) * 0.04 * 0.075;
  float r = 1.0;
  float noiseOffset = (getBlueNoiseOffset(uv) - 0.5) * 0.01;
  float noiseAngle = noiseOffset * PI2;
  mat2 rotationMatrix = mat2(
    cos(noiseAngle), -sin(noiseAngle),
    sin(noiseAngle),  cos(noiseAngle)
  );
  for (float j = 0.0; j < GOLDEN_ANGLE * ITERATIONS; j += GOLDEN_ANGLE) {
    vec2 offset = Sample(j, r) * basePixelSize * blurRadius;
    float jitterAmount = 0.05 * (sin(j * 0.1) * 0.5 + 0.5);
    offset *= 1.0 + jitterAmount * sin(j * 0.7 + noiseOffset);
    vec2 sampleOffset = rotationMatrix * offset;
    vec4 colorSample = texture2D(tex, uv + sampleOffset);
    vec3 linearSample = colorSample.rgb;
    vec3 bokehWeight = vec3(5.0) + pow(linearSample, vec3(9.0)) * 150.0;
    accumulatedAlpha += colorSample.a;
    accumulatedColor += linearSample * bokehWeight;
    accumulatedWeights += bokehWeight;
  }
  vec3 linearOut = accumulatedColor / accumulatedWeights;
  return vec4(linearOut, accumulatedAlpha / ITERATIONS);
}

void main() {
  vec2 uv = vUv;
  if(uAmount == 0.0) { gl_FragColor = vec4(0.0); return; }
  vec2 pos = uPos + mix(vec2(0.0), (uMousePos - 0.5), uTrackMouse);
  float dis = distance(uv, pos) * 1000.0;
  float tilt = mix(1.0 - dis * 0.001, dis * 0.001, uTilt);
  float blurRadius = uAmount * tilt;
  gl_FragColor = Bokeh(tInput, uv, blurRadius);
}`;

const OUTPUT_FRAG = `precision mediump float;
precision mediump int;
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec3 uBgColor;
uniform vec3 uOutputColor;
uniform int uLoaded;
uniform float uOutputMix;

vec3 overlay(vec3 base, vec3 blend){
  return mix(2.0 * base * blend, 1.0 - 2.0 * (1.0 - base) * (1.0 - blend), step(0.5, base));
}

void main(){
  if(uLoaded!=1){
    gl_FragColor = vec4(197./255.,136./255.,122./255.,1.);
    return;
  }

  vec3 bgTex = vec3(1.0);
  vec3 base = mix(uBgColor, overlay(uBgColor, bgTex), 0.61);

  vec4 inTex = texture2D(tInput, vUv);
  vec3 tint = uOutputColor * 0.35;
  vec3 blend = clamp(inTex.rgb + tint, 0.0, 1.0);
  vec3 finalColor = base * mix(vec3(1.0), blend, clamp(uOutputMix, 0.0, 1.0));

  gl_FragColor = vec4(finalColor, 1.0);

  #include <colorspace_fragment>
}`;

export function SkyBackground() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const { resolvedTheme } = useThemeMode();
  const isMobile = useIsMobile();
  const { uvRef, insideRef } = usePointerPosition();

  const ks = useMemo(
    () => ({
      resolutionScale: 0.3,
      vignette: {
        radius: 0.354,
        falloff: 1,
        mix: 1,
        displace: 0,
        skew: 0.54,
        angle: 0,
        edgeIntensity: 0,
      },
      swirl: { radius: 0.25, angle: 0.1, phase: 0, mix: 0.5, pinch: 0 },
      sine: { mixRadius: 1, frequency: 0.35, amplitude: 1.18, rotation: 0 },
      bokeh: { radius: 0.754, tilt: 0.5, trackMouse: 0 },
      smoothing: 0.1,
      leaveSmoothing: 0.05,
    }),
    []
  );

  const resVec = useMemo(() => new THREE.Vector2(1, 1), []);
  const posVec = useMemo(() => new THREE.Vector2(0.5, 0.5), []);
  const timeUniform = useMemo(() => ({ value: 0 }), []);

  const noiseData = useMemo(() => {
    const dim = 128;
    const pixels = new Uint8Array(dim * dim * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      const n = Math.floor(255 * Math.random());
      pixels[i] = n;
      pixels[i + 1] = n;
      pixels[i + 2] = n;
      pixels[i + 3] = 255;
    }
    const tex = new THREE.DataTexture(pixels, dim, dim, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return {
      texture: tex,
      resolution: new THREE.Vector2(dim, dim),
    };
  }, []);

  useEffect(() => () => noiseData.texture.dispose(), [noiseData]);

  const {
    lightBg,
    lightVignette,
    lightOutput,
    darkBg,
    darkVignette,
    darkOutput,
  } = useControls({
    bokehColors: folder(
      {
        lightBg: { value: SKY_THEME_PALETTES.light.bg, label: "Light BG" },
        lightVignette: {
          value: SKY_THEME_PALETTES.light.vignette,
          label: "Light Vignette",
        },
        lightOutput: {
          value: SKY_THEME_PALETTES.light.output,
          label: "Light Output",
        },
        darkBg: { value: SKY_THEME_PALETTES.dark.bg, label: "Dark BG" },
        darkVignette: {
          value: SKY_THEME_PALETTES.dark.vignette,
          label: "Dark Vignette",
        },
        darkOutput: {
          value: SKY_THEME_PALETTES.dark.output,
          label: "Dark Output",
        },
      },
      { collapsed: true }
    ),
  });

  const colorsState = useMemo(() => {
    const initial = paletteToVec3(SKY_THEME_PALETTES[resolvedTheme]);
    const hex =
      resolvedTheme === "light"
        ? { bg: lightBg, vignette: lightVignette, output: lightOutput }
        : { bg: darkBg, vignette: darkVignette, output: darkOutput };
    return {
      hex,
      initial,
      vec: paletteToVec3(hex),
      mix: SKY_MIX[resolvedTheme],
    };
  }, [
    resolvedTheme,
    lightBg,
    lightVignette,
    lightOutput,
    darkBg,
    darkVignette,
    darkOutput,
  ]);

  const { initial, mix } = colorsState;

  const passes = useMemo(() => {
    const makePass = (
      fragmentShader: string,
      extraUniforms: Record<string, THREE.IUniform> = {}
    ) =>
      new THREE.ShaderMaterial({
        vertexShader: PASS_VERTEX_SHADER,
        fragmentShader,
        uniforms: {
          tInput: { value: null },
          uResolution: { value: resVec },
          uTime: timeUniform,
          uPos: { value: posVec },
          uMousePos: { value: new THREE.Vector2(0.5, 0.5) },
          uTrackMouse: { value: 1 },
          ...extraUniforms,
        },
        transparent: false,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });

    const vignette = makePass(VIGNETTE_FRAG, {
      uRadius: { value: ks.vignette.radius },
      uFalloff: { value: ks.vignette.falloff },
      uMix: { value: ks.vignette.mix },
      uDisplace: { value: ks.vignette.displace },
      uSkew: { value: ks.vignette.skew },
      uAngle: { value: ks.vignette.angle },
      uEdgeIntensity: { value: mix.edgeIntensity },
      uVignetteColor: { value: initial.vignette.clone() },
      uColorAlpha: { value: 1 },
      uClearColor: { value: initial.bg.clone() },
      uTrackMouse: { value: 1 },
    });

    const swirl = makePass(SWIRL_FRAG, {
      uRadius: { value: ks.swirl.radius },
      uAngle: { value: ks.swirl.angle },
      uPhase: { value: ks.swirl.phase },
      uMix: { value: ks.swirl.mix },
      uPinch: { value: ks.swirl.pinch },
    });

    const sine = makePass(SINE_FRAG, {
      uMixRadius: { value: ks.sine.mixRadius },
      uFrequency: { value: ks.sine.frequency },
      uAmplitude: { value: ks.sine.amplitude },
      uRotation: { value: ks.sine.rotation },
    });

    const bokeh = makePass(BOKEH_FRAG, {
      tBlueNoise: { value: noiseData.texture },
      uBlueNoiseResolution: { value: noiseData.resolution.clone() },
      uAmount: { value: 3.125 * ks.bokeh.radius },
      uTilt: { value: ks.bokeh.tilt },
      uPos: { value: new THREE.Vector2(0.5, 0.5) },
      uTrackMouse: { value: ks.bokeh.trackMouse },
    });

    const outputMaterial = makePass(OUTPUT_FRAG, {
      uBgColor: { value: initial.bg.clone() },
      uOutputColor: { value: initial.output.clone() },
      uLoaded: { value: 1 },
      uOutputMix: { value: mix.outputMix },
    });
    outputMaterial.vertexShader = OUTPUT_VERTEX_SHADER;

    const prePasses = [
      { name: "vignette", material: vignette },
      { name: "swirl", material: swirl },
      { name: "sine", material: sine },
      { name: "bokeh", material: bokeh },
    ];

    return {
      prePasses,
      outputMaterial,
      vignetteMaterial: vignette,
      mouseConsumers: prePasses,
    };
  }, [ks, resVec, posVec, timeUniform, noiseData, initial, mix]);

  const rtPairRef = useRef<{
    read: THREE.WebGLRenderTarget;
    write: THREE.WebGLRenderTarget;
  }>({
    read: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }),
    write: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }),
  });

  const frameCountRef = useRef(0);

  useEffect(() => {
    const w = Math.max(1, Math.floor(size.width * ks.resolutionScale));
    const h = Math.max(1, Math.floor(size.height * ks.resolutionScale));
    resVec.set(w, h);
    rtPairRef.current.read.dispose();
    rtPairRef.current.write.dispose();
    rtPairRef.current = {
      read: new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }),
      write: new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }),
    };
    gl.setRenderTarget(rtPairRef.current.read);
    gl.setClearColor(colorsState.hex.bg, 1);
    gl.clear();
    gl.setRenderTarget(null);
    frameCountRef.current = 0;
    passes.outputMaterial.uniforms.tInput.value =
      rtPairRef.current.read.texture;
  }, [
    gl,
    ks.resolutionScale,
    resVec,
    size.height,
    size.width,
    colorsState.hex.bg,
    passes,
  ]);

  useEffect(() => {
    return () => {
      rtPairRef.current.read.dispose();
      rtPairRef.current.write.dispose();
    };
  }, []);

  const orthoScene = useMemo(() => new THREE.Scene(), []);
  const orthoCam = useMemo(
    () => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    []
  );
  const quadMeshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(geo, passes.prePasses[0]?.material);
    orthoScene.add(mesh);
    quadMeshRef.current = mesh;
    return () => {
      orthoScene.remove(mesh);
      geo.dispose();
    };
  }, [passes, orthoScene]);

  useEffect(() => {
    return () => {
      passes.prePasses.forEach((p) => p.material.dispose());
      passes.outputMaterial.dispose();
    };
  }, [passes]);

  useEffect(() => {
    const track = isMobile ? 0 : 1;
    passes.prePasses.forEach((p) => {
      if (p.material.uniforms.uTrackMouse) {
        p.material.uniforms.uTrackMouse.value = track;
      }
    });
    passes.vignetteMaterial.uniforms.uPos.value.copy(DEFAULT_LIGHT_CENTER);
    const bokeh = passes.prePasses.find((p) => p.name === "bokeh");
    bokeh?.material.uniforms.uPos.value.copy(DEFAULT_LIGHT_CENTER);
  }, [isMobile, passes]);

  const smoothMouse = useMemo(() => new THREE.Vector2(0.5, 0.5), []);
  const targetMouse = useMemo(() => new THREE.Vector2(0.5, 0.5), []);
  const restMouse = useMemo(() => new THREE.Vector2(0.5, 0.5), []);
  const curUv = useMemo(() => new THREE.Vector2(0.5, 0.5), []);

  const bgCur = useMemo(() => initial.bg.clone(), [initial]);
  const bgTarget = useMemo(() => initial.bg.clone(), [initial]);
  const vigCur = useMemo(() => initial.vignette.clone(), [initial]);
  const vigTarget = useMemo(() => initial.vignette.clone(), [initial]);
  const outCur = useMemo(() => initial.output.clone(), [initial]);
  const outTarget = useMemo(() => initial.output.clone(), [initial]);

  useEffect(() => {
    bgTarget.copy(colorsState.vec.bg);
    vigTarget.copy(colorsState.vec.vignette);
    outTarget.copy(colorsState.vec.output);
  }, [colorsState, bgTarget, vigTarget, outTarget]);

  useFrame((state) => {
    const rt = rtPairRef.current;
    const mesh = quadMeshRef.current;
    if (!rt || !mesh) return;

    timeUniform.value = state.clock.getElapsedTime();

    if (isMobile) {
      posVec.copy(DEFAULT_LIGHT_CENTER);
      passes.mouseConsumers.forEach((p) => {
        p.material.uniforms.uMousePos?.value.copy(DEFAULT_LIGHT_CENTER);
      });
    } else {
      curUv.set(
        THREE.MathUtils.clamp(uvRef.current.x, 0, 1),
        THREE.MathUtils.clamp(uvRef.current.y, 0, 1)
      );
      targetMouse.copy(insideRef.current ? curUv : restMouse);
      const alpha = insideRef.current ? ks.smoothing : ks.leaveSmoothing;
      smoothMouse.lerp(targetMouse, alpha);
      posVec.copy(smoothMouse);
      passes.mouseConsumers.forEach((p) => {
        p.material.uniforms.uMousePos?.value.copy(smoothMouse);
      });
    }

    bgCur.lerp(bgTarget, ks.smoothing);
    vigCur.lerp(vigTarget, ks.smoothing);
    outCur.lerp(outTarget, ks.smoothing);

    passes.vignetteMaterial.uniforms.uVignetteColor.value.copy(vigCur);
    passes.vignetteMaterial.uniforms.uClearColor.value.copy(bgCur);
    passes.outputMaterial.uniforms.uBgColor.value.copy(bgCur);
    passes.outputMaterial.uniforms.uOutputColor.value.copy(outCur);

    const ov = normalizeOverlay01(getOverlayProgress());
    if (ov >= 0.98) return;

    const div = Math.max(frameSkipDivisor(ov, false), 2);
    if (frameCountRef.current++ % div === 0) {
      for (const pass of passes.prePasses) {
        if (pass.material.uniforms.tInput) {
          pass.material.uniforms.tInput.value = rt.read.texture;
        }
        mesh.material = pass.material;
        gl.setRenderTarget(rt.write);
        gl.render(orthoScene, orthoCam);
        gl.setRenderTarget(null);
        const tmp = rt.read;
        rt.read = rt.write;
        rt.write = tmp;
      }
      passes.outputMaterial.uniforms.tInput.value = rt.read.texture;
    }
  }, -2);

  return (
    <mesh frustumCulled={false} renderOrder={-10}>
      <planeGeometry args={[2, 2]} />
      <primitive object={passes.outputMaterial} attach="material" />
    </mesh>
  );
}

export function DotOverlayLayer({
  overlayColors = ["#0F1111", "#FBFAF4"] as [string, string],
  overlayPixelSize = 4,
  overlayRadiusScale = 0.9,
}: {
  overlayColors?: [string, string];
  overlayPixelSize?: number;
  overlayRadiusScale?: number;
}) {
  const { resolvedTheme } = useThemeMode();
  const size = useThree((s) => s.size);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const [darkHex, lightHex] = overlayColors;

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 1 },
      uPixelSize: { value: overlayPixelSize },
      uRadiusScale: { value: overlayRadiusScale },
      uResolution: { value: new THREE.Vector2(1, 1) },
    }),
    [overlayPixelSize, overlayRadiusScale]
  );

  useLayoutEffect(() => {
    matRef.current?.uniforms.uColor.value.set(
      resolvedTheme === "dark" ? darkHex : lightHex
    );
  }, [resolvedTheme, darkHex, lightHex]);

  useLayoutEffect(() => {
    matRef.current?.uniforms.uResolution.value.set(
      Math.max(1, size.width),
      Math.max(1, size.height)
    );
  }, [size.width, size.height]);

  useFrame(() => {
    const val = normalizeOverlay01(getOverlayProgress());
    if (matRef.current) {
      matRef.current.visible = val > 0;
      matRef.current.uniforms.uOpacity.value = val;
    }
  }, -2);

  return (
    <mesh renderOrder={10} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `}
        fragmentShader={`
          precision highp float;
          varying vec2 vUv;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uPixelSize;
          uniform float uRadiusScale;
          uniform vec2 uResolution;

          void main() {
            float a = clamp(uOpacity, 0.0, 1.0);
            vec2 normalizedPixelSize = vec2(
              uPixelSize / max(uResolution.x, 1.0),
              uPixelSize / max(uResolution.y, 1.0)
            );
            vec2 safePixelSize = max(normalizedPixelSize, vec2(1e-6));
            vec2 cellUV = fract(vUv / safePixelSize);
            float radius = uRadiusScale * a;
            float distanceFromCenter = distance(cellUV, vec2(0.5));
            float aa = fwidth(distanceFromCenter) * 1.5;
            float circleMask = smoothstep(radius, radius - aa, distanceFromCenter);
            gl_FragColor = vec4(uColor, circleMask);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}
