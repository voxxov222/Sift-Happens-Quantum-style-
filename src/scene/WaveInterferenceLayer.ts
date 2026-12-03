import * as THREE from 'three';
import { BasisStateInfo } from '../quantum/Simulator';

const MAX_WAVE_SOURCES = 32;
const MAX_PINS = 8;

const WAVE_VERTEX_SHADER = `
varying vec3 vLocalPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vLocalPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WAVE_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uOpacity;
uniform int uNumSources;
uniform vec4 uSources[${MAX_WAVE_SOURCES}]; // x, z, re, im
uniform float uSliceZ;
uniform float uShowSliceLine;
uniform float uIsSlicePlane;
uniform float uDoubleSlit;
uniform float uFreqMhz;
uniform float uResonanceRadius;
uniform float uUvSpectrum;
uniform int uPinCount;
uniform vec2 uPins[${MAX_PINS}];

varying vec3 vLocalPos;
varying vec2 vUv;

vec3 spectralHue(float t) {
  // Smooth rainbow through UV violet
  vec3 cRed = vec3(1.0, 0.22, 0.12);
  vec3 cAmber = vec3(1.0, 0.72, 0.12);
  vec3 cGreen = vec3(0.12, 0.92, 0.56);
  vec3 cCyan = vec3(0.08, 0.85, 0.98);
  vec3 cUV = vec3(0.56, 0.28, 1.0);

  if (t < 0.25) return mix(cRed, cAmber, t / 0.25);
  if (t < 0.5) return mix(cAmber, cGreen, (t - 0.25) / 0.25);
  if (t < 0.75) return mix(cGreen, cCyan, (t - 0.5) / 0.25);
  return mix(cCyan, cUV, (t - 0.75) / 0.25);
}

void main() {
  vec2 pos = uIsSlicePlane > 0.5
    ? vec2(vLocalPos.x, uSliceZ)
    : vec2(vLocalPos.x, -vLocalPos.y);

  float radialDist = length(pos);
  if (uIsSlicePlane < 0.5 && radialDist > 1.85) {
    discard;
  }

  vec2 psi = vec2(0.0);
  float scalarSum = 0.0;
  float freqNorm = clamp(log2(max(0.1, uFreqMhz) / 0.1) / log2(12000.0), 0.0, 1.0);
  float waveK = mix(9.5, 26.0, freqNorm);
  float omega = mix(2.2, 5.4, freqNorm);

  if (uDoubleSlit > 0.5) {
    // Coherent double-slit wave interference from left & right apertures at z = +0.52 radiating toward -z detector screen
    vec2 slitL = vec2(-0.26, 0.52);
    vec2 slitR = vec2(0.26, 0.52);
    vec4 s0 = uNumSources > 0 ? uSources[0] : vec4(0.0, 0.0, 0.707, 0.0);
    vec4 s1 = uNumSources > 1 ? uSources[1] : vec4(0.0, 0.0, 0.707, 0.0);
    vec2 ampL = length(s0.zw) > 0.01 ? s0.zw : vec2(0.707, 0.0);
    vec2 ampR = length(s1.zw) > 0.01 ? s1.zw : vec2(0.707, 0.0);

    float dL = length(pos - slitL);
    float dR = length(pos - slitR);
    if (uIsSlicePlane > 0.5) {
      dL = sqrt(dL * dL + vLocalPos.y * vLocalPos.y * 0.35);
      dR = sqrt(dR * dR + vLocalPos.y * vLocalPos.y * 0.35);
    }

    float tL = waveK * dL - omega * uTime;
    float tR = waveK * dR - omega * uTime;

    vec2 wL = vec2(ampL.x * cos(tL) - ampL.y * sin(tL), ampL.x * sin(tL) + ampL.y * cos(tL)) / (0.42 + 0.85 * dL);
    vec2 wR = vec2(ampR.x * cos(tR) - ampR.y * sin(tR), ampR.x * sin(tR) + ampR.y * cos(tR)) / (0.42 + 0.85 * dR);

    // Diffract strongly from front barrier (+0.52) back toward detector (-1.16)
    float forwardMask = pos.y < 0.52 ? 1.0 : 0.22;
    psi = (wL + wR) * forwardMask;
    scalarSum = (length(wL) + length(wR)) * forwardMask;
  } else {
    for (int i = 0; i < ${MAX_WAVE_SOURCES}; i++) {
      if (i >= uNumSources) break;
      vec4 src = uSources[i];
      float amp = length(src.zw);
      if (amp < 0.005) continue;

      float d = length(pos - src.xy);
      if (uIsSlicePlane > 0.5) {
        d = sqrt(d * d + vLocalPos.y * vLocalPos.y * 0.45);
      }

      float travel = waveK * d - omega * uTime;
      float c = cos(travel);
      float s = sin(travel);
      vec2 contrib = vec2(
        src.z * c - src.w * s,
        src.z * s + src.w * c
      );
      float falloff = 1.0 / (0.65 + 1.15 * d);
      vec2 w = contrib * falloff;
      psi += w;
      scalarSum += length(w);
    }
  }

  // Add subtle harmonic ripples from placed Light-Ray Pins
  for (int p = 0; p < ${MAX_PINS}; p++) {
    if (p >= uPinCount) break;
    float dp = length(pos - uPins[p]);
    float tp = waveK * 1.15 * dp - omega * 1.3 * uTime;
    float env = exp(-dp * 2.2) * 0.42;
    vec2 wp = vec2(cos(tp), sin(tp)) * env;
    psi += wp;
    scalarSum += env;
  }

  // Resonance zone standing-wave amplification inside uResonanceRadius
  float resDist = abs(radialDist - uResonanceRadius);
  float insideZone = smoothstep(uResonanceRadius + 0.15, uResonanceRadius - 0.15, radialDist);
  float zoneBoost = 1.0 + 0.55 * insideZone;
  psi *= zoneBoost;

  float density = dot(psi, psi);
  float phase = atan(psi.y, psi.x);
  float constructive = smoothstep(0.02, 0.85, density);
  float fringe = 0.5 + 0.5 * cos(phase);

  // Phase cancellation ratio: 0 where opposing waves cancel out (|psi| << scalarSum), 1 where coherent
  float coherence = clamp(length(psi) / max(0.001, scalarSum * zoneBoost), 0.0, 1.0);

  vec3 troughColor = vec3(0.02, 0.05, 0.14);
  vec3 color;

  if (uUvSpectrum > 0.5) {
    // UV Rainbow Color Cancellation Spectrum: opposing phases cancel colors to dark nodal fringes
    float specT = fract(freqNorm * 0.72 + (phase + 3.14159265) / 6.2831853 * 0.45);
    vec3 rainbow = spectralHue(specT);
    float cancelFactor = smoothstep(0.18, 0.92, coherence);
    color = mix(vec3(0.01, 0.015, 0.04), rainbow * (0.45 + 0.9 * constructive), cancelFactor * constructive);
    // Subtle UV rim glow at high MHz
    color += vec3(0.32, 0.12, 0.65) * freqNorm * constructive * cancelFactor * 0.35;
  } else {
    vec3 crestCyan = vec3(0.08, 0.78, 0.94);
    vec3 crestViolet = vec3(0.45, 0.35, 0.96);
    vec3 phaseTint = mix(crestViolet, crestCyan, fringe);
    color = mix(troughColor, phaseTint, constructive);
  }

  // Coordinate grid + resonance zone perimeter ring + slice indicator
  float gridX = smoothstep(0.96, 1.0, abs(cos(pos.x * 9.424)));
  float gridZ = smoothstep(0.96, 1.0, abs(cos(pos.y * 9.424)));
  color += vec3(0.06, 0.14, 0.25) * max(gridX, gridZ) * 0.32;

  if (uIsSlicePlane < 0.5) {
    float zoneRing = exp(-resDist * 32.0) * 0.45;
    color += vec3(0.22, 0.85, 0.95) * zoneRing;
  }

  if (uIsSlicePlane < 0.5 && uShowSliceLine > 0.5) {
    float sliceDist = abs(pos.y - uSliceZ);
    float lineGlow = exp(-sliceDist * 38.0);
    color += vec3(0.95, 0.65, 0.15) * lineGlow;
  }

  float edgeFade = uIsSlicePlane > 0.5
    ? smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) *
      smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.9, vUv.y)
    : smoothstep(1.85, 1.35, radialDist);

  float alpha = uOpacity * edgeFade * (0.28 + 0.72 * constructive);
  if (uIsSlicePlane > 0.5) {
    alpha = max(alpha, 0.14 * edgeFade);
  }

  gl_FragColor = vec4(color, alpha);
}
`;

const SURFACE_VERTEX_SHADER = `
uniform float uTime;
uniform int uNumSources;
uniform vec4 uSources[${MAX_WAVE_SOURCES}];
uniform float uFreqMhz;
varying float vDensity;
varying float vPhase;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec2 pos = vec2(position.x, position.z);
  float freqNorm = clamp(log2(max(0.1, uFreqMhz) / 0.1) / log2(12000.0), 0.0, 1.0);
  float waveK = mix(7.5, 19.0, freqNorm);
  float omega = mix(2.0, 5.0, freqNorm);

  vec2 psi = vec2(0.0);
  for (int i = 0; i < ${MAX_WAVE_SOURCES}; i++) {
    if (i >= uNumSources) break;
    vec4 src = uSources[i];
    float amp = length(src.zw);
    if (amp < 0.005) continue;
    float d = length(pos - src.xy);
    float travel = waveK * d - omega * uTime;
    float c = cos(travel);
    float s = sin(travel);
    float falloff = 1.0 / (0.65 + 1.15 * d);
    psi += vec2(src.z * c - src.w * s, src.z * s + src.w * c) * falloff;
  }

  float density = dot(psi, psi);
  vDensity = density;
  vPhase = atan(psi.y, psi.x);
  vec3 displaced = position;
  displaced.y += min(0.38, density * 0.28);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

const SURFACE_FRAGMENT_SHADER = `
uniform float uUvSpectrum;
uniform float uSliceZ;
varying float vDensity;
varying float vPhase;
varying vec2 vUv;

void main() {
  float glow = smoothstep(0.02, 0.75, vDensity);
  vec3 baseCol = uUvSpectrum > 0.5
    ? mix(vec3(0.08, 0.45, 0.95), vec3(0.68, 0.25, 1.0), 0.5 + 0.5 * cos(vPhase))
    : mix(vec3(0.04, 0.35, 0.72), vec3(0.16, 0.92, 0.98), glow);
  float alpha = clamp(0.18 + glow * 0.78, 0.15, 0.92);
  gl_FragColor = vec4(baseCol * (0.7 + 0.8 * glow), alpha);
}
`;

export class WaveInterferenceLayer extends THREE.Group {
  private readonly floorPlane: THREE.Mesh;
  private readonly floorMat: THREE.ShaderMaterial;
  private readonly slicePlane: THREE.Mesh;
  private readonly sliceMat: THREE.ShaderMaterial;
  private readonly sliceFrame: THREE.LineLoop;
  private readonly doubleSlitGroup = new THREE.Group();
  private readonly surfacePlotMesh: THREE.Mesh;
  private readonly surfacePlotMat: THREE.ShaderMaterial;
  private readonly wave1DGroup = new THREE.Group();
  private readonly wave1DRealLine: THREE.Line;
  private readonly wave1DImagLine: THREE.Line;
  private readonly wave1DRealPos: Float32Array;
  private readonly wave1DImagPos: Float32Array;
  private readonly benchRibbonMeshes: THREE.Mesh[] = [];
  private readonly benchRibbonBaseZ: Float32Array[] = [];
  private detectorMat!: THREE.ShaderMaterial;

  private readonly sourceVecs: THREE.Vector4[];
  private readonly pinVecs: THREE.Vector2[];
  private activeSourceCount = 0;
  private waveVisible = true;
  private sliceVisible = true;
  private surfacePlotVisible = false;
  private sliceZOffset = 0;
  private doubleSlitMode = false;
  private freqMhz = 420;
  private resonanceRadius = 0.85;
  private uvSpectrumMode = false;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    super();
    this.name = 'Wave interference layer';

    this.sourceVecs = Array.from({ length: MAX_WAVE_SOURCES }, () => new THREE.Vector4());
    this.pinVecs = Array.from({ length: MAX_PINS }, () => new THREE.Vector2());

    this.floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.78 },
        uNumSources: { value: 0 },
        uSources: { value: this.sourceVecs },
        uSliceZ: { value: 0 },
        uShowSliceLine: { value: 1 },
        uIsSlicePlane: { value: 0 },
        uDoubleSlit: { value: 0 },
        uFreqMhz: { value: this.freqMhz },
        uResonanceRadius: { value: this.resonanceRadius },
        uUvSpectrum: { value: 0 },
        uPinCount: { value: 0 },
        uPins: { value: this.pinVecs },
      },
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const floorGeo = new THREE.PlaneGeometry(3.8, 3.8, 1, 1);
    this.floorPlane = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorPlane.rotation.x = -Math.PI / 2;
    this.floorPlane.position.y = -0.52;
    this.floorPlane.renderOrder = 1;
    this.add(this.floorPlane);

    // Cross-section vertical slicing plane
    this.sliceMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.68 },
        uNumSources: { value: 0 },
        uSources: { value: this.sourceVecs },
        uSliceZ: { value: 0 },
        uShowSliceLine: { value: 0 },
        uIsSlicePlane: { value: 1 },
        uDoubleSlit: { value: 0 },
        uFreqMhz: { value: this.freqMhz },
        uResonanceRadius: { value: this.resonanceRadius },
        uUvSpectrum: { value: 0 },
        uPinCount: { value: 0 },
        uPins: { value: this.pinVecs },
      },
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const sliceGeo = new THREE.PlaneGeometry(2.6, 1.1, 1, 1);
    this.slicePlane = new THREE.Mesh(sliceGeo, this.sliceMat);
    this.slicePlane.position.set(0, 0.04, 0);
    this.slicePlane.renderOrder = 3;
    this.add(this.slicePlane);

    const framePts = [
      new THREE.Vector3(-1.3, -0.55, 0),
      new THREE.Vector3(1.3, -0.55, 0),
      new THREE.Vector3(1.3, 0.55, 0),
      new THREE.Vector3(-1.3, 0.55, 0),
    ];
    const frameGeo = new THREE.BufferGeometry().setFromPoints(framePts);
    const frameMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
    });
    this.sliceFrame = new THREE.LineLoop(frameGeo, frameMat);
    this.slicePlane.add(this.sliceFrame);

    // 2D Wireframe Probability Density Heightfield Surface (instrument plot style)
    this.surfacePlotMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNumSources: { value: 0 },
        uSources: { value: this.sourceVecs },
        uFreqMhz: { value: this.freqMhz },
        uUvSpectrum: { value: 0 },
        uSliceZ: { value: 0 },
      },
      vertexShader: SURFACE_VERTEX_SHADER,
      fragmentShader: SURFACE_FRAGMENT_SHADER,
      wireframe: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const surfGeo = new THREE.PlaneGeometry(2.6, 2.6, 30, 22);
    surfGeo.rotateX(-Math.PI / 2);
    this.surfacePlotMesh = new THREE.Mesh(surfGeo, this.surfacePlotMat);
    this.surfacePlotMesh.position.y = -0.49;
    this.surfacePlotMesh.visible = false;
    this.surfacePlotMesh.renderOrder = 2;
    this.add(this.surfacePlotMesh);
    this.disposables.push(surfGeo, this.surfacePlotMat);

    // 1D Modulated Wave-Function Cross-Section Plot mounted along the slice plane
    const segs1D = 64;
    this.wave1DRealPos = new Float32Array(segs1D * 3);
    this.wave1DImagPos = new Float32Array(segs1D * 3);
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.wave1DRealPos, 3));
    const rMat = new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.95 });
    this.wave1DRealLine = new THREE.Line(rGeo, rMat);

    const iGeo = new THREE.BufferGeometry();
    iGeo.setAttribute('position', new THREE.BufferAttribute(this.wave1DImagPos, 3));
    const iMat = new THREE.LineBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.78 });
    this.wave1DImagLine = new THREE.Line(iGeo, iMat);

    this.wave1DGroup.add(this.wave1DRealLine, this.wave1DImagLine);
    this.wave1DGroup.position.set(0, -0.02, 0);
    this.add(this.wave1DGroup);
    this.disposables.push(rGeo, rMat, iGeo, iMat);

    // Physical 3D Optical Bench Double-Slit Barrier, Laser Emitter, Wave Ribbons & Detector Screen
    this.buildDoubleSlitGeometry();
    this.doubleSlitGroup.visible = false;
    this.add(this.doubleSlitGroup);
  }

  private buildDoubleSlitGeometry(): void {
    const graphiteMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.42,
      metalness: 0.68,
    });
    const anodizedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.78,
    });
    const slitRimMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
    });

    // Optical bench base rail + twin guide tracks (z = +1.05 to -1.24)
    const benchBedGeo = new THREE.BoxGeometry(0.68, 0.036, 2.34);
    const benchBed = new THREE.Mesh(benchBedGeo, graphiteMat);
    benchBed.position.set(0, -0.545, -0.09);
    this.doubleSlitGroup.add(benchBed);

    const trackGeo = new THREE.BoxGeometry(0.028, 0.018, 2.28);
    for (const tx of [-0.26, 0.26]) {
      const track = new THREE.Mesh(trackGeo, anodizedMat);
      track.position.set(tx, -0.518, -0.09);
      this.doubleSlitGroup.add(track);
    }

    // Photon / Laser Source Emitter Assembly at z = +0.95
    const emitterGroup = new THREE.Group();
    emitterGroup.position.set(0, -0.34, 0.95);
    const housingGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.22, 20);
    housingGeo.rotateX(Math.PI / 2);
    const housing = new THREE.Mesh(housingGeo, anodizedMat);
    const nozzleGeo = new THREE.CylinderGeometry(0.042, 0.058, 0.07, 18);
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzle = new THREE.Mesh(nozzleGeo, graphiteMat);
    nozzle.position.z = -0.14;
    const emitterPedestalGeo = new THREE.CylinderGeometry(0.026, 0.045, 0.17, 16);
    const emitterPedestal = new THREE.Mesh(emitterPedestalGeo, graphiteMat);
    emitterPedestal.position.y = -0.105;
    const lensGlowGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16);
    lensGlowGeo.rotateX(Math.PI / 2);
    const lensGlowMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const lensGlow = new THREE.Mesh(lensGlowGeo, lensGlowMat);
    lensGlow.position.z = -0.176;
    emitterGroup.add(housing, nozzle, emitterPedestal, lensGlow);
    this.doubleSlitGroup.add(emitterGroup);

    // Coherent Laser Beam + Focusing Collimator Lens at z = +0.72
    const laserBeamGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.44, 10);
    laserBeamGeo.rotateX(Math.PI / 2);
    const laserBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laserBeam = new THREE.Mesh(laserBeamGeo, laserBeamMat);
    laserBeam.position.set(0, -0.34, 0.72);
    this.doubleSlitGroup.add(laserBeam);

    const lensRingGeo = new THREE.TorusGeometry(0.072, 0.012, 10, 28);
    const lensRing = new THREE.Mesh(lensRingGeo, anodizedMat);
    lensRing.position.set(0, -0.34, 0.72);
    const lensGlassGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.012, 24);
    lensGlassGeo.rotateX(Math.PI / 2);
    const lensGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
    });
    const lensGlass = new THREE.Mesh(lensGlassGeo, lensGlassMat);
    lensGlass.position.set(0, -0.34, 0.72);
    const lensPost = new THREE.Mesh(emitterPedestalGeo, graphiteMat);
    lensPost.position.set(0, -0.445, 0.72);
    this.doubleSlitGroup.add(lensRing, lensGlass, lensPost);

    // Precision Dual-Slit Barrier at z = +0.52 leaving two open apertures at x = -0.26 and x = +0.26
    const segSpecs: Array<[number, number, number]> = [
      [-0.84, 0.98, 0.52],
      [0.0, 0.34, 0.52],
      [0.84, 0.98, 0.52],
    ];
    for (const [cx, width, cz] of segSpecs) {
      const geo = new THREE.BoxGeometry(width, 0.36, 0.036);
      const mesh = new THREE.Mesh(geo, graphiteMat);
      mesh.position.set(cx, -0.34, cz);
      this.doubleSlitGroup.add(mesh);
      this.disposables.push(geo);
    }

    // Thin glowing aperture frame posts flanking each slit
    const postGeo = new THREE.BoxGeometry(0.016, 0.37, 0.044);
    for (const sx of [-0.26, 0.26]) {
      for (const side of [-0.055, 0.055]) {
        const post = new THREE.Mesh(postGeo, slitRimMat);
        post.position.set(sx + side, -0.34, 0.52);
        this.doubleSlitGroup.add(post);
      }
    }

    // 3D Multi-Ribbon Undulating Interference Wave Sheets between slits (z=+0.48) and detector (z=-1.14)
    const ribbonCount = 5;
    for (let r = 0; r < ribbonCount; r++) {
      const ribbonGeo = new THREE.PlaneGeometry(2.15, 1.56, 36, 18);
      ribbonGeo.rotateX(-Math.PI / 2);
      const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
      const baseZ = new Float32Array(posAttr.count * 2);
      for (let v = 0; v < posAttr.count; v++) {
        baseZ[v * 2] = posAttr.getX(v);
        baseZ[v * 2 + 1] = posAttr.getZ(v);
      }
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? 0xf43f5e : 0x22d3ee,
        wireframe: true,
        transparent: true,
        opacity: 0.22 + (1 - r / ribbonCount) * 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.position.set(0, -0.44 + r * 0.055, -0.33);
      this.doubleSlitGroup.add(ribbonMesh);
      this.benchRibbonMeshes.push(ribbonMesh);
      this.benchRibbonBaseZ.push(baseZ);
      this.disposables.push(ribbonGeo, ribbonMat);
    }

    // Rear Phosphor Detector Screen at z = -1.16 rendering live interference fringes via shader
    this.detectorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.94 },
        uNumSources: { value: 0 },
        uSources: { value: this.sourceVecs },
        uSliceZ: { value: -1.16 },
        uShowSliceLine: { value: 0 },
        uIsSlicePlane: { value: 1 },
        uDoubleSlit: { value: 1 },
        uFreqMhz: { value: this.freqMhz },
        uResonanceRadius: { value: this.resonanceRadius },
        uUvSpectrum: { value: 0 },
        uPinCount: { value: 0 },
        uPins: { value: this.pinVecs },
      },
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const screenGeo = new THREE.PlaneGeometry(2.5, 0.62, 1, 1);
    const screen = new THREE.Mesh(screenGeo, this.detectorMat);
    screen.position.set(0, -0.22, -1.16);
    screen.renderOrder = 2;
    this.doubleSlitGroup.add(screen);

    const backingGeo = new THREE.BoxGeometry(2.6, 0.68, 0.04);
    const backing = new THREE.Mesh(backingGeo, anodizedMat);
    backing.position.set(0, -0.22, -1.19);
    this.doubleSlitGroup.add(backing);

    this.disposables.push(
      graphiteMat,
      anodizedMat,
      benchBedGeo,
      trackGeo,
      housingGeo,
      nozzleGeo,
      emitterPedestalGeo,
      lensGlowGeo,
      lensGlowMat,
      laserBeamGeo,
      laserBeamMat,
      lensRingGeo,
      lensGlassGeo,
      lensGlassMat,
      slitRimMat,
      postGeo,
      this.detectorMat,
      screenGeo,
      backingGeo
    );
  }

  public getFloorMesh(): THREE.Mesh {
    return this.floorPlane;
  }

  public setWaveEnabled(enabled: boolean): void {
    this.waveVisible = enabled;
    this.floorPlane.visible = enabled;
  }

  public setSliceEnabled(enabled: boolean): void {
    this.sliceVisible = enabled;
    this.slicePlane.visible = enabled;
    this.wave1DGroup.visible = enabled;
    this.floorMat.uniforms.uShowSliceLine.value = enabled ? 1 : 0;
  }

  public setSurfacePlotEnabled(enabled: boolean): void {
    this.surfacePlotVisible = enabled;
    this.surfacePlotMesh.visible = enabled;
  }

  public isSurfacePlotEnabled(): boolean {
    return this.surfacePlotVisible;
  }

  public setCrossSectionOffset(zOffset: number): void {
    this.sliceZOffset = Math.max(-1.2, Math.min(1.2, zOffset));
    this.slicePlane.position.z = this.sliceZOffset;
    this.wave1DGroup.position.z = this.sliceZOffset;
    this.floorMat.uniforms.uSliceZ.value = this.sliceZOffset;
    this.sliceMat.uniforms.uSliceZ.value = this.sliceZOffset;
    this.surfacePlotMat.uniforms.uSliceZ.value = this.sliceZOffset;
  }

  public setDoubleSlitMode(enabled: boolean): void {
    this.doubleSlitMode = enabled;
    this.doubleSlitGroup.visible = enabled;
    const val = enabled ? 1 : 0;
    this.floorMat.uniforms.uDoubleSlit.value = val;
    this.sliceMat.uniforms.uDoubleSlit.value = val;
    this.detectorMat.uniforms.uDoubleSlit.value = val;
  }

  public isDoubleSlitMode(): boolean {
    return this.doubleSlitMode;
  }

  public setFreqMhz(mhz: number): void {
    this.freqMhz = Math.max(0.1, Math.min(1200, mhz));
    this.floorMat.uniforms.uFreqMhz.value = this.freqMhz;
    this.sliceMat.uniforms.uFreqMhz.value = this.freqMhz;
    this.detectorMat.uniforms.uFreqMhz.value = this.freqMhz;
    this.surfacePlotMat.uniforms.uFreqMhz.value = this.freqMhz;
  }

  public getFreqMhz(): number {
    return this.freqMhz;
  }

  public setResonanceZone(radius: number): void {
    this.resonanceRadius = Math.max(0.25, Math.min(1.6, radius));
    this.floorMat.uniforms.uResonanceRadius.value = this.resonanceRadius;
    this.sliceMat.uniforms.uResonanceRadius.value = this.resonanceRadius;
    this.detectorMat.uniforms.uResonanceRadius.value = this.resonanceRadius;
  }

  public getResonanceZone(): number {
    return this.resonanceRadius;
  }

  public setUvSpectrumMode(enabled: boolean): void {
    this.uvSpectrumMode = enabled;
    const val = enabled ? 1 : 0;
    this.floorMat.uniforms.uUvSpectrum.value = val;
    this.sliceMat.uniforms.uUvSpectrum.value = val;
    this.detectorMat.uniforms.uUvSpectrum.value = val;
    this.surfacePlotMat.uniforms.uUvSpectrum.value = val;
  }

  public isUvSpectrumMode(): boolean {
    return this.uvSpectrumMode;
  }

  public setLightRayPins(positions: THREE.Vector3[]): void {
    const count = Math.min(MAX_PINS, positions.length);
    for (let i = 0; i < count; i++) {
      this.pinVecs[i].set(positions[i].x, positions[i].z);
    }
    this.floorMat.uniforms.uPinCount.value = count;
    this.sliceMat.uniforms.uPinCount.value = count;
    this.detectorMat.uniforms.uPinCount.value = count;
  }

  /**
   * Maps the top active basis states onto coherent wave source positions in the universe plane.
   */
  public updateFromState(basisStates: BasisStateInfo[]): void {
    const count = Math.min(MAX_WAVE_SOURCES, basisStates.length);
    this.activeSourceCount = count;

    for (let i = 0; i < count; i++) {
      const b = basisStates[i];
      const angle = (b.index / Math.max(1, basisStates.length)) * Math.PI * 2;
      const radius = 0.28 + 0.55 * ((b.index % 3) / 2);
      const sx = Math.cos(angle) * radius;
      const sz = Math.sin(angle) * radius;
      this.sourceVecs[i].set(sx, sz, b.re, b.im);
    }

    this.floorMat.uniforms.uNumSources.value = count;
    this.sliceMat.uniforms.uNumSources.value = count;
    this.detectorMat.uniforms.uNumSources.value = count;
    this.surfacePlotMat.uniforms.uNumSources.value = count;
  }

  /**
   * Computes peak & mean probability density |Psi|^2 along the current cross-section slice on CPU
   * so HUD telemetry stays synced with the GPU shader.
   */
  public sampleSliceMetrics(time: number): { peakDensity: number; meanDensity: number } {
    if (this.activeSourceCount === 0) return { peakDensity: 0, meanDensity: 0 };
    let peak = 0;
    let sum = 0;
    const samples = 16;
    const freqNorm = Math.max(
      0,
      Math.min(1, Math.log2(Math.max(0.1, this.freqMhz) / 0.1) / Math.log2(12000))
    );
    const waveK = 9.5 + (26.0 - 9.5) * freqNorm;
    const omega = 2.2 + (5.4 - 2.2) * freqNorm;

    for (let s = 0; s < samples; s++) {
      const x = -1.2 + (s / (samples - 1)) * 2.4;
      let psiRe = 0;
      let psiIm = 0;
      for (let i = 0; i < this.activeSourceCount; i++) {
        const src = this.sourceVecs[i];
        const ampSq = src.z * src.z + src.w * src.w;
        if (ampSq < 1e-5) continue;
        const d = Math.hypot(x - src.x, this.sliceZOffset - src.y);
        const travel = waveK * d - omega * time;
        const c = Math.cos(travel);
        const sn = Math.sin(travel);
        const falloff = 1.0 / (0.65 + 1.15 * d);
        psiRe += (src.z * c - src.w * sn) * falloff;
        psiIm += (src.z * sn + src.w * c) * falloff;
      }
      const density = psiRe * psiRe + psiIm * psiIm;
      if (density > peak) peak = density;
      sum += density;
    }

    return {
      peakDensity: peak,
      meanDensity: sum / samples,
    };
  }

  private update1DCrossSectionCurve(elapsed: number): void {
    const segs = 64;
    const freqNorm = Math.max(
      0,
      Math.min(1, Math.log2(Math.max(0.1, this.freqMhz) / 0.1) / Math.log2(12000))
    );
    const waveK = 9.5 + (26.0 - 9.5) * freqNorm;
    const omega = 2.2 + (5.4 - 2.2) * freqNorm;

    for (let s = 0; s < segs; s++) {
      const x = -1.24 + (s / (segs - 1)) * 2.48;
      let psiRe = 0;
      let psiIm = 0;
      for (let i = 0; i < this.activeSourceCount; i++) {
        const src = this.sourceVecs[i];
        if (src.z * src.z + src.w * src.w < 1e-5) continue;
        const d = Math.hypot(x - src.x, this.sliceZOffset - src.y);
        const travel = waveK * d - omega * elapsed;
        const c = Math.cos(travel);
        const sn = Math.sin(travel);
        const falloff = 1.0 / (0.65 + 1.15 * d);
        psiRe += (src.z * c - src.w * sn) * falloff;
        psiIm += (src.z * sn + src.w * c) * falloff;
      }
      const o = s * 3;
      this.wave1DRealPos[o] = x;
      this.wave1DRealPos[o + 1] = Math.max(-0.42, Math.min(0.42, psiRe * 0.24));
      this.wave1DRealPos[o + 2] = 0.01;

      this.wave1DImagPos[o] = x;
      this.wave1DImagPos[o + 1] = Math.max(-0.42, Math.min(0.42, psiIm * 0.24));
      this.wave1DImagPos[o + 2] = -0.01;
    }
    this.wave1DRealLine.geometry.attributes.position.needsUpdate = true;
    this.wave1DImagLine.geometry.attributes.position.needsUpdate = true;
  }

  private updateBenchWaveRibbons(elapsed: number): void {
    const freqNorm = Math.max(
      0,
      Math.min(1, Math.log2(Math.max(0.1, this.freqMhz) / 0.1) / Math.log2(12000))
    );
    const waveK = 10.0 + 12.0 * freqNorm;
    const omega = 2.6 + 2.4 * freqNorm;

    for (let r = 0; r < this.benchRibbonMeshes.length; r++) {
      const mesh = this.benchRibbonMeshes[r];
      const baseXZ = this.benchRibbonBaseZ[r];
      const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(this.uvSpectrumMode ? 0xa855f7 : r % 2 === 0 ? 0xf43f5e : 0x22d3ee);

      for (let v = 0; v < posAttr.count; v++) {
        const lx = baseXZ[v * 2];
        const lz = baseXZ[v * 2 + 1];
        const worldZ = lz - 0.33;
        const dL = Math.hypot(lx + 0.26, worldZ - 0.52);
        const dR = Math.hypot(lx - 0.26, worldZ - 0.52);
        const wSum = Math.sin(waveK * dL - omega * elapsed) + Math.sin(waveK * dR - omega * elapsed);
        const envelope = Math.max(0, 1 - Math.abs(lx) * 0.55) * 0.055;
        posAttr.setY(v, wSum * envelope);
      }
      posAttr.needsUpdate = true;
    }
  }

  public update(elapsed: number): void {
    if (this.waveVisible) {
      this.floorMat.uniforms.uTime.value = elapsed;
    }
    if (this.sliceVisible) {
      this.sliceMat.uniforms.uTime.value = elapsed;
      this.update1DCrossSectionCurve(elapsed);
    }
    if (this.surfacePlotVisible) {
      this.surfacePlotMat.uniforms.uTime.value = elapsed;
    }
    if (this.doubleSlitMode) {
      this.detectorMat.uniforms.uTime.value = elapsed;
      this.updateBenchWaveRibbons(elapsed);
    }
  }

  public dispose(): void {
    this.floorPlane.geometry.dispose();
    this.floorMat.dispose();
    this.slicePlane.geometry.dispose();
    this.sliceMat.dispose();
    this.sliceFrame.geometry.dispose();
    (this.sliceFrame.material as THREE.Material).dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
