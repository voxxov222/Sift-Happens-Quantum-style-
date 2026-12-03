import * as THREE from 'three';
import {
  CLOSED_VORTEX_SEQUENCE,
  OPEN_VORTEX_SEQUENCE,
  VortexSequenceMode,
  frequencyMhzToSpectralColor,
} from '../quantum/ErrorCorrection';
import { AcousticMetrics } from '../audio/QuantumSoundEngine';

export interface LightRayPin {
  id: number;
  position: THREE.Vector3;
  group: THREE.Group;
}

const MAX_PINS = 8;

const _dummy = new THREE.Object3D();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpColor = new THREE.Color();
const VORTEX_RING_RADIUS = 1.12;

export class FourDOverlayNode extends THREE.Group {
  // 1. 4D Tesseract (Hypercube) Projection
  private readonly tesseractGroup = new THREE.Group();
  private readonly tesseractEdges: THREE.LineSegments;
  private readonly tesseractEdgePos: Float32Array;
  private readonly tesseractNodes: THREE.InstancedMesh;
  private readonly hyperVerts: Array<[number, number, number, number]> = [];
  private readonly hyperEdges: Array<[number, number]> = [];
  private readonly projectedVerts: THREE.Vector3[] = [];

  // 2. 64-Tetrahedron Vector Matrix + Vortex Ring (124875 / 142857) + Information Catalyst
  private readonly vortexGroup = new THREE.Group();
  private readonly matrix64Lines: THREE.LineSegments;
  private readonly vortexRingNodes: THREE.InstancedMesh;
  private readonly vortexPathLine: THREE.Line;
  private readonly vortexPathPos: Float32Array;
  private readonly triad369Lines: THREE.LineSegments;
  private readonly catalystBeam: THREE.Mesh;
  private readonly catalystOrb: THREE.Mesh;
  private readonly catalystTrail: THREE.Line;
  private readonly catalystTrailPos: Float32Array;

  // 3. Quasicrystal Morphing Lattice + Light-Ray Pins
  private readonly quasicrystalGroup = new THREE.Group();
  private readonly quasiWire: THREE.LineSegments;
  private readonly quasiBasePositions: Float32Array;
  private readonly quasiSolidMesh: THREE.Mesh;
  private readonly quasiSolidBase: Float32Array;
  private readonly pinsGroup = new THREE.Group();
  public readonly pins: LightRayPin[] = [];
  private nextPinId = 1;

  // 4. Star in a Jar (Sonoluminescence / Soloilluminess Core)
  private readonly starJarGroup = new THREE.Group();
  private readonly jarPlasmaCore: THREE.Mesh;
  private readonly jarFlashHalo: THREE.Mesh;
  private readonly jarCymaticRings: THREE.Mesh[] = [];
  private readonly jarParticles: THREE.Points;

  // State toggles
  private tesseractVisible = false;
  private vortexMatrixVisible = false;
  private vortexMode: VortexSequenceMode = 'open';
  private vortexStep = 0;
  private vortexTimer = 0;
  private catalystEnabled = false;
  private catalystSpeed = 2.5;
  private catalystProgress = 0;
  private quasicrystalVisible = false;
  private starJarVisible = false;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    super();
    this.name = '4D & Geometric Overlays';

    // --- Build 4D Tesseract ---
    for (let i = 0; i < 16; i++) {
      this.hyperVerts.push([
        i & 1 ? 1 : -1,
        i & 2 ? 1 : -1,
        i & 4 ? 1 : -1,
        i & 8 ? 1 : -1,
      ]);
      this.projectedVerts.push(new THREE.Vector3());
    }
    for (let i = 0; i < 16; i++) {
      for (let bit = 0; bit < 4; bit++) {
        const j = i ^ (1 << bit);
        if (i < j) this.hyperEdges.push([i, j]);
      }
    }
    this.tesseractEdgePos = new Float32Array(this.hyperEdges.length * 2 * 3);
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(this.tesseractEdgePos, 3));
    const tMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
    });
    this.tesseractEdges = new THREE.LineSegments(tGeo, tMat);

    const tNodeGeo = new THREE.SphereGeometry(0.022, 10, 8);
    const tNodeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
    });
    this.tesseractNodes = new THREE.InstancedMesh(tNodeGeo, tNodeMat, 16);
    this.tesseractGroup.add(this.tesseractEdges, this.tesseractNodes);
    this.tesseractGroup.visible = false;
    this.add(this.tesseractGroup);
    this.disposables.push(tGeo, tMat, tNodeGeo, tNodeMat);

    // --- Build 64-Tetrahedron / Vector-Equilibrium Matrix & Vortex Sequence ---
    const matrix64Geo = this.build64TetrahedronGeometry(0.84);
    const matrix64Mat = new THREE.LineBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.34,
    });
    this.matrix64Lines = new THREE.LineSegments(matrix64Geo, matrix64Mat);

    const vNodeGeo = new THREE.OctahedronGeometry(0.032, 0);
    const vNodeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.3,
      roughness: 0.25,
    });
    this.vortexRingNodes = new THREE.InstancedMesh(vNodeGeo, vNodeMat, 9);
    for (let d = 1; d <= 9; d++) {
      const angle = ((d - 1) / 9) * Math.PI * 2;
      _dummy.position.set(
        Math.sin(angle) * VORTEX_RING_RADIUS,
        -0.14,
        Math.cos(angle) * VORTEX_RING_RADIUS
      );
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.vortexRingNodes.setMatrixAt(d - 1, _dummy.matrix);
      _tmpColor.setHex(d % 3 === 0 ? 0xa855f7 : 0x38bdf8);
      this.vortexRingNodes.setColorAt(d - 1, _tmpColor);
    }
    this.vortexRingNodes.instanceMatrix.needsUpdate = true;
    if (this.vortexRingNodes.instanceColor) this.vortexRingNodes.instanceColor.needsUpdate = true;

    this.vortexPathPos = new Float32Array(7 * 3);
    const vPathGeo = new THREE.BufferGeometry();
    vPathGeo.setAttribute('position', new THREE.BufferAttribute(this.vortexPathPos, 3));
    const vPathMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    });
    this.vortexPathLine = new THREE.Line(vPathGeo, vPathMat);

    // Inner 3-6-9 Dual-Triad Web + Center 9 Axis matching the Infinite Doubling diagram
    const hexAngles = [0, 1, 2, 3, 4, 5].map((k) => (k / 6) * Math.PI * 2);
    const rOuter = VORTEX_RING_RADIUS;
    const rInner = VORTEX_RING_RADIUS * 0.48;
    const triadPts: number[] = [];
    // Two interlocking 3-6-9 triangles + spokes through center 9
    for (let k = 0; k < 6; k++) {
      const a1 = hexAngles[k];
      const a2 = hexAngles[(k + 2) % 6];
      triadPts.push(
        Math.sin(a1) * rInner, -0.14, Math.cos(a1) * rInner,
        Math.sin(a2) * rInner, -0.14, Math.cos(a2) * rInner
      );
      triadPts.push(
        Math.sin(a1) * rOuter, -0.14, Math.cos(a1) * rOuter,
        0, -0.14, 0
      );
    }
    const triadGeo = new THREE.BufferGeometry();
    triadGeo.setAttribute('position', new THREE.Float32BufferAttribute(triadPts, 3));
    const triadMat = new THREE.LineBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.48,
    });
    this.triad369Lines = new THREE.LineSegments(triadGeo, triadMat);

    const beamGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 8);
    beamGeo.translate(0, 0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.catalystBeam = new THREE.Mesh(beamGeo, beamMat);
    this.catalystBeam.visible = false;

    const orbGeo = new THREE.SphereGeometry(0.038, 14, 10);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.catalystOrb = new THREE.Mesh(orbGeo, orbMat);
    this.catalystOrb.visible = false;

    this.catalystTrailPos = new Float32Array(12 * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.catalystTrailPos, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
    });
    this.catalystTrail = new THREE.Line(trailGeo, trailMat);
    this.catalystTrail.visible = false;

    this.vortexGroup.add(
      this.matrix64Lines,
      this.vortexRingNodes,
      this.vortexPathLine,
      this.triad369Lines,
      this.catalystBeam,
      this.catalystOrb,
      this.catalystTrail
    );
    this.vortexGroup.visible = false;
    this.add(this.vortexGroup);
    this.rebuildVortexPath();
    this.disposables.push(
      matrix64Geo,
      matrix64Mat,
      vNodeGeo,
      vNodeMat,
      vPathGeo,
      vPathMat,
      triadGeo,
      triadMat,
      beamGeo,
      beamMat,
      orbGeo,
      orbMat,
      trailGeo,
      trailMat
    );

    // --- Build Morphing Quasicrystal Lattice & Light-Ray Pins ---
    const ico = new THREE.IcosahedronGeometry(0.96, 1);
    const wireGeo = new THREE.WireframeGeometry(ico);
    this.quasiBasePositions = new Float32Array(wireGeo.attributes.position.array);
    const quasiWireMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
    });
    this.quasiWire = new THREE.LineSegments(wireGeo, quasiWireMat);

    const solidIco = new THREE.IcosahedronGeometry(0.58, 1);
    this.quasiSolidBase = new Float32Array(solidIco.attributes.position.array);
    const quasiSolidMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.14,
      roughness: 0.2,
      metalness: 0.2,
      flatShading: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.quasiSolidMesh = new THREE.Mesh(solidIco, quasiSolidMat);

    ico.dispose();
    this.quasicrystalGroup.add(this.quasiWire, this.quasiSolidMesh);
    this.quasicrystalGroup.visible = false;
    this.add(this.quasicrystalGroup, this.pinsGroup);
    this.disposables.push(wireGeo, quasiWireMat, solidIco, quasiSolidMat);

    // --- Build Star in a Jar (Sonoluminescence Multi-Part Composite Group) ---
    this.starJarGroup.position.set(0, -0.22, 0.12);

    // Part 1: Outer glass jar sphere
    const jarGlassGeo = new THREE.SphereGeometry(0.19, 28, 20);
    const jarGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.18,
      roughness: 0.12,
      metalness: 0.05,
      depthWrite: false,
    });
    const jarGlass = new THREE.Mesh(jarGlassGeo, jarGlassMat);

    // Part 2 & 3: Acoustic emitter top & bottom transducer collars
    const collarGeo = new THREE.CylinderGeometry(0.085, 0.105, 0.028, 24);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.42,
      metalness: 0.55,
    });
    const topCollar = new THREE.Mesh(collarGeo, collarMat);
    topCollar.position.y = 0.188;
    const bottomCollar = new THREE.Mesh(collarGeo, collarMat);
    bottomCollar.rotation.x = Math.PI;
    bottomCollar.position.y = -0.188;

    // Part 4: Central cavitation plasma star core
    const plasmaGeo = new THREE.SphereGeometry(0.052, 24, 18);
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.5,
      roughness: 0.1,
    });
    this.jarPlasmaCore = new THREE.Mesh(plasmaGeo, plasmaMat);

    // Part 5: Sonoluminescence UV flash halo
    const flashGeo = new THREE.SphereGeometry(0.11, 20, 14);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.jarFlashHalo = new THREE.Mesh(flashGeo, flashMat);

    // Part 6: Three cymatic standing-wave acoustic rings
    const cymaticGeo = new THREE.TorusGeometry(0.145, 0.0045, 10, 48);
    for (let r = 0; r < 3; r++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: r === 0 ? 0x22d3ee : r === 1 ? 0xa855f7 : 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(cymaticGeo, rMat);
      ring.rotation.set(r * 1.04, r * 0.78, 0);
      this.jarCymaticRings.push(ring);
      this.starJarGroup.add(ring);
      this.disposables.push(rMat);
    }

    // Part 7: Equatorial acoustic particle dust belt inside the jar
    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2;
      const rad = 0.075 + ((i * 37) % 10) * 0.007;
      pPos[i * 3] = Math.cos(a) * rad;
      pPos[i * 3 + 1] = (((i * 19) % 11) - 5) * 0.012;
      pPos[i * 3 + 2] = Math.sin(a) * rad;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa5f3fc,
      size: 0.014,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.jarParticles = new THREE.Points(pGeo, pMat);

    this.starJarGroup.add(
      jarGlass,
      topCollar,
      bottomCollar,
      this.jarPlasmaCore,
      this.jarFlashHalo,
      this.jarParticles
    );
    this.starJarGroup.visible = false;
    this.add(this.starJarGroup);

    this.disposables.push(
      jarGlassGeo,
      jarGlassMat,
      collarGeo,
      collarMat,
      plasmaGeo,
      plasmaMat,
      flashGeo,
      flashMat,
      cymaticGeo,
      pGeo,
      pMat
    );
  }

  /**
   * Builds a concentric isotropic vector-equilibrium / 64-tetrahedron wireframe lattice.
   */
  private build64TetrahedronGeometry(outerRadius: number): THREE.BufferGeometry {
    const pts: number[] = [];
    const pushSeg = (a: THREE.Vector3, b: THREE.Vector3) => {
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    };

    const addStarTetrahedron = (center: THREE.Vector3, scale: number) => {
      const t1 = [
        new THREE.Vector3(1, 1, 1),
        new THREE.Vector3(1, -1, -1),
        new THREE.Vector3(-1, 1, -1),
        new THREE.Vector3(-1, -1, 1),
      ].map((v) => v.normalize().multiplyScalar(scale).add(center));

      const t2 = [
        new THREE.Vector3(-1, -1, -1),
        new THREE.Vector3(-1, 1, 1),
        new THREE.Vector3(1, -1, 1),
        new THREE.Vector3(1, 1, -1),
      ].map((v) => v.normalize().multiplyScalar(scale).add(center));

      for (const tet of [t1, t2]) {
        for (let i = 0; i < 4; i++) {
          for (let j = i + 1; j < 4; j++) {
            pushSeg(tet[i], tet[j]);
          }
        }
      }
    };

    // Inner + mid + outer concentric vector equilibrium star tetrahedra + 12 cuboctahedral vertices
    addStarTetrahedron(new THREE.Vector3(0, 0, 0), outerRadius * 0.38);
    addStarTetrahedron(new THREE.Vector3(0, 0, 0), outerRadius * 0.72);
    addStarTetrahedron(new THREE.Vector3(0, 0, 0), outerRadius);

    const offsets = [
      new THREE.Vector3(1, 1, 0),
      new THREE.Vector3(-1, 1, 0),
      new THREE.Vector3(1, -1, 0),
      new THREE.Vector3(-1, -1, 0),
      new THREE.Vector3(0, 1, 1),
      new THREE.Vector3(0, -1, 1),
      new THREE.Vector3(0, 1, -1),
      new THREE.Vector3(0, -1, -1),
    ];
    for (const dir of offsets) {
      addStarTetrahedron(dir.clone().normalize().multiplyScalar(outerRadius * 0.5), outerRadius * 0.25);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }

  public setTesseractVisible(visible: boolean): void {
    this.tesseractVisible = visible;
    this.tesseractGroup.visible = visible;
  }

  public isTesseractVisible(): boolean {
    return this.tesseractVisible;
  }

  public setVortexMatrixVisible(visible: boolean): void {
    this.vortexMatrixVisible = visible;
    this.vortexGroup.visible = visible;
    this.updateCatalystVisibility();
  }

  public isVortexMatrixVisible(): boolean {
    return this.vortexMatrixVisible;
  }

  public setVortexMode(mode: VortexSequenceMode): void {
    this.vortexMode = mode;
    this.rebuildVortexPath();
  }

  public getVortexMode(): VortexSequenceMode {
    return this.vortexMode;
  }

  public stepVortex(): number {
    this.vortexStep = (this.vortexStep + 1) % 6;
    return this.getActiveVortexDigit();
  }

  public getActiveVortexDigit(): number {
    const seq = this.vortexMode === 'open' ? OPEN_VORTEX_SEQUENCE : CLOSED_VORTEX_SEQUENCE;
    return seq[this.vortexStep % seq.length];
  }

  public setCatalystEnabled(enabled: boolean): void {
    this.catalystEnabled = enabled;
    if (enabled && !this.vortexMatrixVisible) {
      this.setVortexMatrixVisible(true);
    }
    this.updateCatalystVisibility();
  }

  public isCatalystEnabled(): boolean {
    return this.catalystEnabled;
  }

  public setCatalystSpeed(speed: number): void {
    this.catalystSpeed = Math.max(0.5, Math.min(10, speed));
  }

  public getCatalystSpeed(): number {
    return this.catalystSpeed;
  }

  public setQuasicrystalVisible(visible: boolean): void {
    this.quasicrystalVisible = visible;
    this.quasicrystalGroup.visible = visible;
  }

  public isQuasicrystalVisible(): boolean {
    return this.quasicrystalVisible;
  }

  public setStarJarVisible(visible: boolean): void {
    this.starJarVisible = visible;
    this.starJarGroup.visible = visible;
  }

  public isStarJarVisible(): boolean {
    return this.starJarVisible;
  }

  private updateCatalystVisibility(): void {
    const active = this.vortexMatrixVisible && this.catalystEnabled;
    this.catalystBeam.visible = active;
    this.catalystOrb.visible = active;
    this.catalystTrail.visible = active;
  }

  private digitAngleRad(digit: number): number {
    // Align 1-2-4-8-7-5 on exact 6-point hexagram vertices matching Infinite Doubling diagram
    const hexSlot: Record<number, number> = { 1: 0, 2: 1, 4: 2, 8: 3, 7: 4, 5: 5 };
    if (digit in hexSlot) {
      return (hexSlot[digit] / 6) * Math.PI * 2;
    }
    return ((digit - 1) / 9) * Math.PI * 2;
  }

  private rebuildVortexPath(): void {
    const seq = this.vortexMode === 'open' ? OPEN_VORTEX_SEQUENCE : CLOSED_VORTEX_SEQUENCE;
    for (let i = 0; i <= 6; i++) {
      const digit = seq[i % 6];
      const angle = this.digitAngleRad(digit);
      this.vortexPathPos[i * 3] = Math.sin(angle) * VORTEX_RING_RADIUS;
      this.vortexPathPos[i * 3 + 1] = -0.14;
      this.vortexPathPos[i * 3 + 2] = Math.cos(angle) * VORTEX_RING_RADIUS;
    }
    this.vortexPathLine.geometry.attributes.position.needsUpdate = true;
    const mat = this.vortexPathLine.material as THREE.LineBasicMaterial;
    mat.color.setHex(this.vortexMode === 'open' ? 0x22d3ee : 0xf59e0b);
  }

  public addLightRayPin(localPos: THREE.Vector3): LightRayPin {
    if (this.pins.length >= MAX_PINS) {
      const oldest = this.pins.shift()!;
      this.disposePinGroup(oldest.group);
      this.pinsGroup.remove(oldest.group);
    }

    const group = new THREE.Group();
    group.position.set(localPos.x, -0.52, localPos.z);

    const beamGeo = new THREE.CylinderGeometry(0.008, 0.014, 0.96, 12);
    beamGeo.translate(0, 0.48, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);

    const headGeo = new THREE.OctahedronGeometry(0.042, 0);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 0.96;

    const ringGeo = new THREE.TorusGeometry(0.075, 0.004, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;

    group.add(beam, head, ring);
    this.pinsGroup.add(group);

    const pin: LightRayPin = {
      id: this.nextPinId++,
      position: localPos.clone(),
      group,
    };
    this.pins.push(pin);

    // Ensure quasicrystal morphing field appears when user pins light rays
    if (!this.quasicrystalVisible) {
      this.setQuasicrystalVisible(true);
    }
    return pin;
  }

  public clearPins(): void {
    for (const p of this.pins) {
      this.disposePinGroup(p.group);
      this.pinsGroup.remove(p.group);
    }
    this.pins.length = 0;
  }

  private disposePinGroup(group: THREE.Group): void {
    group.traverse((child) => {
      const m = child as THREE.Mesh;
      m.geometry?.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material?.dispose();
      }
    });
  }

  public update(
    dt: number,
    elapsed: number,
    params: {
      selectedTheta: number;
      selectedPhi: number;
      decoherence: number;
      freqMhz: number;
      resonanceZone: number;
      acoustic: AcousticMetrics;
    }
  ): void {
    // 1. Update 4D Tesseract rotation & perspective projection
    if (this.tesseractVisible) {
      const aXW = elapsed * 0.42 + params.selectedPhi * 0.5;
      const aYW = elapsed * 0.27 + params.selectedTheta * 0.4;
      const aZW = elapsed * 0.19;
      const c1 = Math.cos(aXW);
      const s1 = Math.sin(aXW);
      const c2 = Math.cos(aYW);
      const s2 = Math.sin(aYW);
      const c3 = Math.cos(aZW);
      const s3 = Math.sin(aZW);
      const scale = 0.72;

      for (let i = 0; i < 16; i++) {
        let [x, y, z, w] = this.hyperVerts[i];
        // XW plane rotation
        const x1 = x * c1 - w * s1;
        const w1 = x * s1 + w * c1;
        x = x1;
        w = w1;
        // YW plane rotation
        const y2 = y * c2 - w * s2;
        const w2 = y * s2 + w * c2;
        y = y2;
        w = w2;
        // ZW plane rotation
        const z3 = z * c3 - w * s3;
        const w3 = z * s3 + w * c3;
        z = z3;
        w = w3;

        const factor = scale / (2.5 - w * 0.75);
        this.projectedVerts[i].set(x * factor, y * factor, z * factor);
        _dummy.position.copy(this.projectedVerts[i]);
        _dummy.scale.setScalar(0.85 + 0.35 * (w + 1));
        _dummy.updateMatrix();
        this.tesseractNodes.setMatrixAt(i, _dummy.matrix);
      }
      this.tesseractNodes.instanceMatrix.needsUpdate = true;

      for (let e = 0; e < this.hyperEdges.length; e++) {
        const [iA, iB] = this.hyperEdges[e];
        const pA = this.projectedVerts[iA];
        const pB = this.projectedVerts[iB];
        const o = e * 6;
        this.tesseractEdgePos[o] = pA.x;
        this.tesseractEdgePos[o + 1] = pA.y;
        this.tesseractEdgePos[o + 2] = pA.z;
        this.tesseractEdgePos[o + 3] = pB.x;
        this.tesseractEdgePos[o + 4] = pB.y;
        this.tesseractEdgePos[o + 5] = pB.z;
      }
      this.tesseractEdges.geometry.attributes.position.needsUpdate = true;
    }

    // 2. Update 64-Tetrahedron Matrix, Vortex Sequence & Information Catalyst
    if (this.vortexMatrixVisible) {
      this.matrix64Lines.rotation.y = elapsed * (this.vortexMode === 'open' ? 0.14 : -0.11);
      const pulseScale = 1 + 0.04 * Math.sin(elapsed * 2.2) * (0.4 + params.resonanceZone);
      this.matrix64Lines.scale.setScalar(pulseScale);

      const seq = this.vortexMode === 'open' ? OPEN_VORTEX_SEQUENCE : CLOSED_VORTEX_SEQUENCE;
      if (this.catalystEnabled) {
        this.catalystProgress += dt * (0.55 * this.catalystSpeed);
        const totalSegs = 6;
        const wrapped = ((this.catalystProgress % totalSegs) + totalSegs) % totalSegs;
        const segIdx = Math.floor(wrapped);
        const segT = wrapped - segIdx;
        this.vortexStep = segIdx;

        const dA = seq[segIdx];
        const dB = seq[(segIdx + 1) % 6];
        const aA = this.digitAngleRad(dA);
        const aB = this.digitAngleRad(dB);
        _vA.set(Math.sin(aA) * VORTEX_RING_RADIUS, -0.14, Math.cos(aA) * VORTEX_RING_RADIUS);
        _vB.set(Math.sin(aB) * VORTEX_RING_RADIUS, -0.14, Math.cos(aB) * VORTEX_RING_RADIUS);

        this.catalystOrb.position.lerpVectors(_vA, _vB, segT);
        this.catalystOrb.position.y += Math.sin(segT * Math.PI) * 0.22;

        // Beam tracing along the active vortex segment from node A to catalyst orb
        this.catalystBeam.position.copy(_vA);
        _vB.copy(this.catalystOrb.position).sub(_vA);
        const beamLen = Math.max(0.03, _vB.length());
        _vB.normalize();
        this.catalystBeam.quaternion.setFromUnitVectors(_upAxis, _vB);
        this.catalystBeam.scale.set(1, beamLen, 1);

        // Shift trail history
        for (let k = 11; k > 0; k--) {
          this.catalystTrailPos[k * 3] = this.catalystTrailPos[(k - 1) * 3];
          this.catalystTrailPos[k * 3 + 1] = this.catalystTrailPos[(k - 1) * 3 + 1];
          this.catalystTrailPos[k * 3 + 2] = this.catalystTrailPos[(k - 1) * 3 + 2];
        }
        this.catalystTrailPos[0] = this.catalystOrb.position.x;
        this.catalystTrailPos[1] = this.catalystOrb.position.y;
        this.catalystTrailPos[2] = this.catalystOrb.position.z;
        this.catalystTrail.geometry.attributes.position.needsUpdate = true;
      } else {
        this.vortexTimer += dt;
        if (this.vortexTimer > 0.85) {
          this.vortexTimer = 0;
          this.vortexStep = (this.vortexStep + 1) % 6;
        }
      }

      const activeDigit = this.getActiveVortexDigit();
      for (let d = 1; d <= 9; d++) {
        const angle = this.digitAngleRad(d);
        const rad = d % 3 === 0 ? VORTEX_RING_RADIUS * 0.48 : VORTEX_RING_RADIUS;
        _dummy.position.set(
          Math.sin(angle) * rad,
          -0.14,
          Math.cos(angle) * rad
        );
        const isActive = d === activeDigit;
        _dummy.scale.setScalar(isActive ? 1.85 : 0.9);
        _dummy.rotation.y = elapsed * (isActive ? 2.4 : 0.6);
        _dummy.updateMatrix();
        this.vortexRingNodes.setMatrixAt(d - 1, _dummy.matrix);
        _tmpColor.setHex(isActive ? 0xfde047 : d % 3 === 0 ? 0xa855f7 : 0x38bdf8);
        this.vortexRingNodes.setColorAt(d - 1, _tmpColor);
      }
      this.vortexRingNodes.instanceMatrix.needsUpdate = true;
      if (this.vortexRingNodes.instanceColor) this.vortexRingNodes.instanceColor.needsUpdate = true;
    }

    // 3. Morph Quasicrystal Lattice from Pin anchors + MHz bandwidth + fluctuations
    if (this.quasicrystalVisible) {
      this.morphQuasicrystalBuffer(
        this.quasiWire.geometry.attributes.position as THREE.BufferAttribute,
        this.quasiBasePositions,
        elapsed,
        params.decoherence,
        params.freqMhz,
        params.resonanceZone,
        0.14
      );
      this.morphQuasicrystalBuffer(
        this.quasiSolidMesh.geometry.attributes.position as THREE.BufferAttribute,
        this.quasiSolidBase,
        elapsed,
        params.decoherence,
        params.freqMhz,
        params.resonanceZone,
        0.18
      );
      this.quasicrystalGroup.rotation.y = elapsed * 0.08;
    }

    // Animate Light-Ray Pins
    for (let i = 0; i < this.pins.length; i++) {
      const head = this.pins[i].group.children[1];
      if (head) {
        head.rotation.y = elapsed * 1.8 + i;
      }
    }

    // 4. Update Star-in-a-Jar (Sonoluminescence Core)
    if (this.starJarVisible) {
      const peak = params.acoustic.compressionPeak;
      const spec = frequencyMhzToSpectralColor(params.freqMhz, 0);
      const plasmaMat = this.jarPlasmaCore.material as THREE.MeshStandardMaterial;
      const flashMat = this.jarFlashHalo.material as THREE.MeshBasicMaterial;

      const coreScale = 0.72 + peak * 0.85;
      this.jarPlasmaCore.scale.setScalar(coreScale);
      plasmaMat.color.setRGB(
        0.3 + 0.7 * spec.r + 0.3 * peak,
        0.7 + 0.3 * spec.g,
        0.9 + 0.1 * spec.b
      );
      plasmaMat.emissive.setRGB(
        0.2 + 0.8 * peak,
        0.6 * spec.g + 0.35 * peak,
        0.95
      );
      plasmaMat.emissiveIntensity = 1.6 + peak * 3.8;

      this.jarFlashHalo.scale.setScalar(0.65 + peak * 1.55);
      flashMat.opacity = 0.14 + peak * 0.65;

      for (let r = 0; r < this.jarCymaticRings.length; r++) {
        const ring = this.jarCymaticRings[r];
        ring.rotation.x += dt * (0.6 + r * 0.35 + params.resonanceZone * 0.8);
        ring.rotation.y += dt * (0.45 - r * 0.2);
        const s = 0.88 + 0.16 * Math.sin(elapsed * (3.5 + r) + params.resonanceZone * 4) + peak * 0.12;
        ring.scale.setScalar(s);
      }
      this.jarParticles.rotation.y = elapsed * (0.65 + params.resonanceZone * 1.1);
    }
  }

  private morphQuasicrystalBuffer(
    attr: THREE.BufferAttribute,
    base: Float32Array,
    elapsed: number,
    decoherence: number,
    freqMhz: number,
    resonanceZone: number,
    amp: number
  ): void {
    const arr = attr.array as Float32Array;
    const phi = 1.61803398875;
    const k = 2.0 + Math.log10(Math.max(1, freqMhz)) * 1.4;

    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i];
      const by = base[i + 1];
      const bz = base[i + 2];

      // Golden-ratio quasicrystal standing-wave morph
      const quasiWave =
        Math.sin((bx + phi * by) * k + elapsed * 1.3) *
        Math.cos((by + phi * bz) * k - elapsed * 1.1);
      let scale = 1 + quasiWave * amp * (0.45 + resonanceZone * 0.8 + decoherence * 0.6);

      // Pull vertices gently toward nearby Light-Ray Pins
      for (let p = 0; p < this.pins.length; p++) {
        const pin = this.pins[p].position;
        const d = Math.hypot(bx - pin.x, bz - pin.z);
        scale += 0.22 * Math.exp(-d * 2.4) * Math.sin(elapsed * 2.8 - d * 4.0);
      }

      arr[i] = bx * scale;
      arr[i + 1] = by * scale;
      arr[i + 2] = bz * scale;
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.clearPins();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
