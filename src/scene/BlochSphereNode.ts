import * as THREE from 'three';
import { ReducedQubitState } from '../quantum/Simulator';

const SPHERE_RADIUS = 0.24;
const AXIS_EXTENT = SPHERE_RADIUS * 1.24;
const ARC_SEGMENTS = 28;

// Shared geometries across all qubit Bloch spheres
const SHARED_SPHERE_GEO = new THREE.SphereGeometry(SPHERE_RADIUS, 36, 24);
const SHARED_POLE_GEO = new THREE.SphereGeometry(0.017, 16, 12);
const SHARED_TIP_GEO = new THREE.SphereGeometry(0.021, 18, 14);
const SHARED_HALO_GEO = new THREE.SphereGeometry(0.036, 16, 12);
const SHARED_SHAFT_GEO = new THREE.CylinderGeometry(0.0085, 0.0085, 1, 14);
SHARED_SHAFT_GEO.translate(0, 0.5, 0);
const SHARED_COLLAPSE_RING_GEO = new THREE.TorusGeometry(SPHERE_RADIUS * 1.06, 0.0045, 10, 48);
const SHARED_SELECT_RING_GEO = new THREE.TorusGeometry(SPHERE_RADIUS * 1.18, 0.0038, 8, 56);
const SHARED_SPIN_RING_GEO = new THREE.TorusGeometry(0.038, 0.0032, 8, 28);
const SHARED_SPIN_DOT_GEO = new THREE.SphereGeometry(0.007, 8, 6);
const SHARED_PROXY_GEO = new THREE.SphereGeometry(SPHERE_RADIUS * 1.08, 16, 12);
const SHARED_TIP_PROXY_GEO = new THREE.SphereGeometry(0.068, 12, 10);

const _upVec = new THREE.Vector3(0, 1, 0);
const _tmpDir = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

function createLabelSprite(text: string, color: string, scale = 0.075): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '600 42px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * 2, scale, 1);
  return sprite;
}

function buildCirclePoints(radius: number, plane: 'xy' | 'xz', segments = 72): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    if (plane === 'xz') {
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    } else {
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
    }
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/**
 * Converts Bloch coordinates (rx, ry, rz) to Three.js local coordinates:
 * Bloch +Z (|0>) -> +Y_three
 * Bloch +Y (|+i>) -> +X_three (axis labeled y)
 * Bloch +X (|+>) -> +Z_three (axis labeled x)
 */
export function blochToThree(
  rx: number,
  ry: number,
  rz: number,
  radius = SPHERE_RADIUS,
  out = new THREE.Vector3()
): THREE.Vector3 {
  return out.set(ry * radius, rz * radius, rx * radius);
}

export function threeLocalToAngles(localPos: THREE.Vector3): { theta: number; phi: number } {
  const len = localPos.length();
  if (len < 1e-6) return { theta: 0, phi: 0 };
  const nz = Math.max(-1, Math.min(1, localPos.y / len));
  const theta = Math.acos(nz);
  // rx = localPos.z, ry = localPos.x
  let phi = Math.atan2(localPos.x, localPos.z);
  if (phi < 0) phi += Math.PI * 2;
  return { theta, phi };
}

export class BlochSphereNode extends THREE.Group {
  public readonly qubitIndex: number;
  public readonly radius = SPHERE_RADIUS;

  public readonly bodyProxy: THREE.Mesh;
  public readonly tipHandle: THREE.Mesh;

  private readonly shellMat: THREE.MeshPhysicalMaterial;
  private readonly meridianMat: THREE.LineBasicMaterial;
  private readonly equatorMat: THREE.LineDashedMaterial;
  private readonly axisMat: THREE.LineBasicMaterial;
  private readonly shaftMat: THREE.MeshStandardMaterial;
  private readonly tipMat: THREE.MeshStandardMaterial;
  private readonly dualShaftMat: THREE.MeshStandardMaterial;
  private readonly dualTipMat: THREE.MeshStandardMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly selectRingMat: THREE.MeshBasicMaterial;
  private readonly collapseRingMat: THREE.MeshBasicMaterial;

  private readonly vectorShaft: THREE.Mesh;
  private readonly vectorTip: THREE.Mesh;
  private readonly dualShaft: THREE.Mesh;
  private readonly dualTip: THREE.Mesh;
  private readonly northSpinGroup: THREE.Group;
  private readonly southSpinGroup: THREE.Group;
  private readonly tipHalo: THREE.Mesh;
  private readonly selectRing: THREE.Mesh;
  private readonly collapseRing: THREE.Mesh;

  private readonly thetaArcLine: THREE.Line;
  private readonly thetaArcPos: Float32Array;
  private readonly phiArcLine: THREE.Line;
  private readonly phiArcPos: Float32Array;
  private readonly projLine: THREE.Line;
  private readonly projPos: Float32Array;

  private readonly psiLabel: THREE.Sprite;
  private readonly thetaLabel: THREE.Sprite;
  private readonly phiLabel: THREE.Sprite;
  private readonly qubitLabel: THREE.Sprite;
  private readonly zeroLabel: THREE.Sprite;
  private readonly oneLabel: THREE.Sprite;
  private readonly orbitalGroup: THREE.Group;
  private readonly orbitalRings: THREE.Mesh[] = [];
  private readonly pedestalGroup: THREE.Group;
  private readonly superpositionGroup: THREE.Group;
  private readonly ghostZeroArc: THREE.Line;
  private readonly ghostOneArc: THREE.Line;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private collapseProgress = -1;
  private highlightMode: 'normal' | 'focused' | 'dimmed' | 'partner' = 'normal';
  private isSelected = false;
  private dualVectorEnabled = false;
  private orbitalCloudEnabled = false;
  private realityInterferenceEnabled = false;
  private interiorMode = false;

  constructor(qubitIndex: number) {
    super();
    this.qubitIndex = qubitIndex;
    this.name = `Qubit q${qubitIndex}`;

    // 1. Translucent outer glass sphere shell
    this.shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e3a5f,
      emissive: 0x0b2545,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.19,
      roughness: 0.18,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const shell = new THREE.Mesh(SHARED_SPHERE_GEO, this.shellMat);
    shell.renderOrder = 2;
    this.add(shell);
    this.disposables.push(this.shellMat);

    // 2. Meridian rings (vertical + orthogonal) and dashed equator
    this.meridianMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.64,
    });
    const meridianGeo = buildCirclePoints(SPHERE_RADIUS, 'xy', 72);
    const meridianXY = new THREE.Line(meridianGeo, this.meridianMat);
    const meridianZY = new THREE.Line(meridianGeo, this.meridianMat);
    meridianZY.rotation.y = Math.PI / 2;
    this.add(meridianXY, meridianZY);
    this.disposables.push(this.meridianMat, meridianGeo);

    this.equatorMat = new THREE.LineDashedMaterial({
      color: 0xcbd5e1,
      dashSize: 0.022,
      gapSize: 0.018,
      transparent: true,
      opacity: 0.72,
    });
    const eqGeo = buildCirclePoints(SPHERE_RADIUS, 'xz', 72);
    const equator = new THREE.Line(eqGeo, this.equatorMat);
    equator.computeLineDistances();
    this.add(equator);
    this.disposables.push(this.equatorMat, eqGeo);

    // 3. Axes (x, y, z) matching reference screenshot
    this.axisMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.78,
    });
    const axesGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -AXIS_EXTENT, 0),
      new THREE.Vector3(0, AXIS_EXTENT, 0),
      new THREE.Vector3(-AXIS_EXTENT, 0, 0),
      new THREE.Vector3(AXIS_EXTENT, 0, 0),
      new THREE.Vector3(0, 0, -AXIS_EXTENT),
      new THREE.Vector3(0, 0, AXIS_EXTENT),
    ]);
    const axesLines = new THREE.LineSegments(axesGeo, this.axisMat);
    this.add(axesLines);
    this.disposables.push(this.axisMat, axesGeo);

    // Axis text labels: x (+Z_three), y (+X_three)
    const xLabel = createLabelSprite('x', '#cbd5e1', 0.054);
    xLabel.position.set(0, -0.02, AXIS_EXTENT + 0.032);
    const yLabel = createLabelSprite('y', '#cbd5e1', 0.054);
    yLabel.position.set(AXIS_EXTENT + 0.032, -0.015, 0);
    this.add(xLabel, yLabel);
    this.disposables.push(xLabel.material, xLabel.material.map!, yLabel.material, yLabel.material.map!);

    // 4. North Pole |0> (Green) and South Pole |1> (Red)
    const zeroMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const zeroNode = new THREE.Mesh(SHARED_POLE_GEO, zeroMat);
    zeroNode.position.set(0, SPHERE_RADIUS, 0);
    this.zeroLabel = createLabelSprite('|0⟩', '#34d399', 0.062);
    this.zeroLabel.position.set(0, SPHERE_RADIUS + 0.046, 0);
    this.add(zeroNode, this.zeroLabel);
    this.disposables.push(zeroMat, this.zeroLabel.material, this.zeroLabel.material.map!);

    const oneMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const oneNode = new THREE.Mesh(SHARED_POLE_GEO, oneMat);
    oneNode.position.set(0, -SPHERE_RADIUS, 0);
    this.oneLabel = createLabelSprite('|1⟩', '#fb7185', 0.062);
    this.oneLabel.position.set(0, -SPHERE_RADIUS - 0.048, 0);
    this.add(oneNode, this.oneLabel);
    this.disposables.push(oneMat, this.oneLabel.material, this.oneLabel.material.map!);

    // 4b. Opposite-Spin North (+1/2 CCW) & South (-1/2 CW) Vortex Rings
    this.northSpinGroup = new THREE.Group();
    this.northSpinGroup.position.set(0, SPHERE_RADIUS, 0);
    const northSpinMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const northSpinRing = new THREE.Mesh(SHARED_SPIN_RING_GEO, northSpinMat);
    northSpinRing.rotation.x = Math.PI / 2;
    this.northSpinGroup.add(northSpinRing);
    for (let k = 0; k < 2; k++) {
      const dot = new THREE.Mesh(SHARED_SPIN_DOT_GEO, northSpinMat);
      dot.position.set(k === 0 ? 0.038 : -0.038, 0, 0);
      this.northSpinGroup.add(dot);
    }
    this.add(this.northSpinGroup);
    this.disposables.push(northSpinMat);

    this.southSpinGroup = new THREE.Group();
    this.southSpinGroup.position.set(0, -SPHERE_RADIUS, 0);
    const southSpinMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const southSpinRing = new THREE.Mesh(SHARED_SPIN_RING_GEO, southSpinMat);
    southSpinRing.rotation.x = Math.PI / 2;
    this.southSpinGroup.add(southSpinRing);
    for (let k = 0; k < 2; k++) {
      const dot = new THREE.Mesh(SHARED_SPIN_DOT_GEO, southSpinMat);
      dot.position.set(0, 0, k === 0 ? 0.038 : -0.038);
      this.southSpinGroup.add(dot);
    }
    this.add(this.southSpinGroup);
    this.disposables.push(southSpinMat);

    // 5. Cyan State Vector |psi> shaft & glowing sphere tip + Dual antipodal opposite-spin partner
    this.shaftMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.1,
      roughness: 0.15,
      metalness: 0.15,
    });
    this.vectorShaft = new THREE.Mesh(SHARED_SHAFT_GEO, this.shaftMat);
    this.add(this.vectorShaft);

    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.4,
      roughness: 0.12,
    });
    this.vectorTip = new THREE.Mesh(SHARED_TIP_GEO, this.tipMat);
    this.add(this.vectorTip);

    this.dualShaftMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.75,
      roughness: 0.2,
    });
    this.dualShaft = new THREE.Mesh(SHARED_SHAFT_GEO, this.dualShaftMat);
    this.dualShaft.visible = false;
    this.add(this.dualShaft);

    this.dualTipMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.9,
      roughness: 0.16,
    });
    this.dualTip = new THREE.Mesh(SHARED_TIP_GEO, this.dualTipMat);
    this.dualTip.scale.setScalar(0.76);
    this.dualTip.visible = false;
    this.add(this.dualTip);

    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.tipHalo = new THREE.Mesh(SHARED_HALO_GEO, this.haloMat);
    this.add(this.tipHalo);

    this.psiLabel = createLabelSprite('|ψ⟩', '#67e8f9', 0.056);
    this.add(this.psiLabel);
    this.disposables.push(
      this.shaftMat,
      this.tipMat,
      this.dualShaftMat,
      this.dualTipMat,
      this.haloMat,
      this.psiLabel.material,
      this.psiLabel.material.map!
    );

    // 6. Orange theta arc, Blue phi arc, and Dashed projection lines
    this.thetaArcPos = new Float32Array((ARC_SEGMENTS + 1) * 3);
    const thetaGeo = new THREE.BufferGeometry();
    thetaGeo.setAttribute('position', new THREE.BufferAttribute(this.thetaArcPos, 3));
    const thetaMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92 });
    this.thetaArcLine = new THREE.Line(thetaGeo, thetaMat);
    this.thetaLabel = createLabelSprite('θ', '#fbbf24', 0.048);
    this.add(this.thetaArcLine, this.thetaLabel);
    this.disposables.push(thetaGeo, thetaMat, this.thetaLabel.material, this.thetaLabel.material.map!);

    this.phiArcPos = new Float32Array((ARC_SEGMENTS + 1) * 3);
    const phiGeo = new THREE.BufferGeometry();
    phiGeo.setAttribute('position', new THREE.BufferAttribute(this.phiArcPos, 3));
    const phiMat = new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.92 });
    this.phiArcLine = new THREE.Line(phiGeo, phiMat);
    this.phiLabel = createLabelSprite('φ', '#60a5fa', 0.048);
    this.add(this.phiArcLine, this.phiLabel);
    this.disposables.push(phiGeo, phiMat, this.phiLabel.material, this.phiLabel.material.map!);

    // Dashed projection: 3 points (tip -> equator point -> center)
    this.projPos = new Float32Array(3 * 3);
    const projGeo = new THREE.BufferGeometry();
    projGeo.setAttribute('position', new THREE.BufferAttribute(this.projPos, 3));
    const projMat = new THREE.LineDashedMaterial({
      color: 0x7dd3fc,
      dashSize: 0.016,
      gapSize: 0.012,
      transparent: true,
      opacity: 0.72,
    });
    this.projLine = new THREE.Line(projGeo, projMat);
    this.add(this.projLine);
    this.disposables.push(projGeo, projMat);

    // 7. Qubit badge label + selection ring + collapse shockwave ring
    this.qubitLabel = createLabelSprite(`q${qubitIndex}`, '#e2e8f0', 0.056);
    this.qubitLabel.position.set(-SPHERE_RADIUS * 0.92, SPHERE_RADIUS * 0.92, 0);
    this.add(this.qubitLabel);
    this.disposables.push(this.qubitLabel.material, this.qubitLabel.material.map!);

    this.selectRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.selectRing = new THREE.Mesh(SHARED_SELECT_RING_GEO, this.selectRingMat);
    this.selectRing.rotation.x = Math.PI / 2;
    this.add(this.selectRing);

    this.collapseRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.collapseRing = new THREE.Mesh(SHARED_COLLAPSE_RING_GEO, this.collapseRingMat);
    this.collapseRing.rotation.x = Math.PI / 2;
    this.collapseRing.visible = false;
    this.add(this.collapseRing);
    this.disposables.push(this.selectRingMat, this.collapseRingMat);

    // 8. Invisible raycast proxies for direct interaction (body selection + tip dragging)
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.bodyProxy = new THREE.Mesh(SHARED_PROXY_GEO, proxyMat);
    this.bodyProxy.name = `qubit-body-${qubitIndex}`;
    this.bodyProxy.userData = { role: 'qubit-body', qubitIndex };
    this.add(this.bodyProxy);

    this.tipHandle = new THREE.Mesh(SHARED_TIP_PROXY_GEO, proxyMat);
    this.tipHandle.name = `qubit-tip-${qubitIndex}`;
    this.tipHandle.userData = { role: 'qubit-tip', qubitIndex };
    this.add(this.tipHandle);
    this.disposables.push(proxyMat);

    // 9. Volumetric Orbital Probability Cloud Lobes (inspired by Bloch optical instrument)
    this.orbitalGroup = new THREE.Group();
    this.orbitalGroup.visible = false;
    const lobeGeo = new THREE.TorusGeometry(SPHERE_RADIUS * 0.46, 0.036, 12, 36);
    for (let k = 0; k < 3; k++) {
      const lobeMat = new THREE.MeshBasicMaterial({
        color: k === 1 ? 0x38bdf8 : 0x22d3ee,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(lobeGeo, lobeMat);
      ring.rotation.set(k * (Math.PI / 3), k * 0.72, 0);
      this.orbitalRings.push(ring);
      this.orbitalGroup.add(ring);
      this.disposables.push(lobeMat);
    }
    this.disposables.push(lobeGeo);
    this.add(this.orbitalGroup);

    // 10. Dark Machined Instrument Gimbal Collar (under South Pole)
    this.pedestalGroup = new THREE.Group();
    this.pedestalGroup.position.set(0, -SPHERE_RADIUS - 0.075, 0);
    this.pedestalGroup.visible = false;
    const pedGeo = new THREE.CylinderGeometry(0.11, 0.135, 0.026, 24);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.78,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    const pedGlowGeo = new THREE.TorusGeometry(0.118, 0.004, 8, 32);
    pedGlowGeo.rotateX(Math.PI / 2);
    const pedGlowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
    });
    const pedGlow = new THREE.Mesh(pedGlowGeo, pedGlowMat);
    pedGlow.position.y = 0.012;
    this.pedestalGroup.add(pedMesh, pedGlow);
    this.add(this.pedestalGroup);
    this.disposables.push(pedGeo, pedMat, pedGlowGeo, pedGlowMat);

    // 11. Reality Interference Superposition Ghost Paths (|0> & |1> branch forks)
    this.superpositionGroup = new THREE.Group();
    this.superpositionGroup.visible = false;
    const ghostZeroGeo = buildCirclePoints(SPHERE_RADIUS * 0.88, 'xy', 36);
    const ghostZeroMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.32,
    });
    this.ghostZeroArc = new THREE.Line(ghostZeroGeo, ghostZeroMat);
    const ghostOneGeo = buildCirclePoints(SPHERE_RADIUS * 0.88, 'xy', 36);
    const ghostOneMat = new THREE.LineBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.32,
    });
    this.ghostOneArc = new THREE.Line(ghostOneGeo, ghostOneMat);
    this.ghostOneArc.rotation.y = Math.PI / 2;
    this.superpositionGroup.add(this.ghostZeroArc, this.ghostOneArc);
    this.add(this.superpositionGroup);
    this.disposables.push(ghostZeroGeo, ghostZeroMat, ghostOneGeo, ghostOneMat);
  }

  public updateFromReducedState(state: ReducedQubitState): void {
    const rLen = Math.max(0.02, state.length);
    blochToThree(state.rx, state.ry, state.rz, SPHERE_RADIUS, _tmpVec);
    // Keep exact length proportional to purity/entanglement
    const actualLen = rLen * SPHERE_RADIUS;

    if (actualLen > 0.005) {
      _tmpDir.copy(_tmpVec).normalize();
      _tmpQuat.setFromUnitVectors(_upVec, _tmpDir);
      this.vectorShaft.quaternion.copy(_tmpQuat);
      this.vectorShaft.scale.set(1, actualLen, 1);
      this.vectorShaft.visible = true;

      if (this.dualVectorEnabled) {
        _tmpDir.negate();
        _tmpQuat.setFromUnitVectors(_upVec, _tmpDir);
        this.dualShaft.quaternion.copy(_tmpQuat);
        this.dualShaft.scale.set(0.82, actualLen, 0.82);
        this.dualShaft.visible = true;
        this.dualTip.position.copy(_tmpVec).negate();
        this.dualTip.visible = true;
      } else {
        this.dualShaft.visible = false;
        this.dualTip.visible = false;
      }
    } else {
      this.vectorShaft.visible = false;
      this.dualShaft.visible = false;
      this.dualTip.visible = false;
    }

    this.vectorTip.position.copy(_tmpVec);
    this.tipHalo.position.copy(_tmpVec);
    this.tipHandle.position.copy(_tmpVec);
    this.psiLabel.position.set(_tmpVec.x + 0.042, _tmpVec.y - 0.032, _tmpVec.z + 0.02);

    // Update projection line: tip -> equator -> center
    const eqX = _tmpVec.x;
    const eqZ = _tmpVec.z;
    this.projPos[0] = _tmpVec.x;
    this.projPos[1] = _tmpVec.y;
    this.projPos[2] = _tmpVec.z;
    this.projPos[3] = eqX;
    this.projPos[4] = 0;
    this.projPos[5] = eqZ;
    this.projPos[6] = 0;
    this.projPos[7] = 0;
    this.projPos[8] = 0;
    this.projLine.geometry.attributes.position.needsUpdate = true;
    this.projLine.computeLineDistances();

    // Update orange theta arc from +Y to direction of state vector
    const theta = state.theta;
    const phi = state.phi;
    const thetaVisRadius = SPHERE_RADIUS * 0.34;
    if (theta > 0.05) {
      this.thetaArcLine.visible = true;
      this.thetaLabel.visible = true;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      for (let i = 0; i <= ARC_SEGMENTS; i++) {
        const t = (i / ARC_SEGMENTS) * theta;
        const sT = Math.sin(t) * thetaVisRadius;
        const cT = Math.cos(t) * thetaVisRadius;
        this.thetaArcPos[i * 3] = sT * sinP;
        this.thetaArcPos[i * 3 + 1] = cT;
        this.thetaArcPos[i * 3 + 2] = sT * cosP;
      }
      this.thetaArcLine.geometry.attributes.position.needsUpdate = true;
      const midT = theta * 0.5;
      const lblR = thetaVisRadius * 1.38;
      this.thetaLabel.position.set(
        Math.sin(midT) * Math.sin(phi) * lblR,
        Math.cos(midT) * lblR,
        Math.sin(midT) * Math.cos(phi) * lblR
      );
    } else {
      this.thetaArcLine.visible = false;
      this.thetaLabel.visible = false;
    }

    // Update blue phi arc on equatorial XZ plane from +Z (x-axis) toward +X (y-axis)
    const phiVisRadius = SPHERE_RADIUS * 0.3;
    if (Math.sin(theta) > 0.08 && phi > 0.05) {
      this.phiArcLine.visible = true;
      this.phiLabel.visible = true;
      for (let i = 0; i <= ARC_SEGMENTS; i++) {
        const a = (i / ARC_SEGMENTS) * phi;
        this.phiArcPos[i * 3] = Math.sin(a) * phiVisRadius;
        this.phiArcPos[i * 3 + 1] = 0;
        this.phiArcPos[i * 3 + 2] = Math.cos(a) * phiVisRadius;
      }
      this.phiArcLine.geometry.attributes.position.needsUpdate = true;
      const midPhi = phi * 0.5;
      const lblR = phiVisRadius * 1.42;
      this.phiLabel.position.set(Math.sin(midPhi) * lblR, 0.015, Math.cos(midPhi) * lblR);
    } else {
      this.phiArcLine.visible = false;
      this.phiLabel.visible = false;
    }

    // Tint vector slightly warmer/brighter if mixed/entangled inside sphere
    if (state.length < 0.85) {
      this.haloMat.color.setHex(0xa855f7);
      this.haloMat.opacity = 0.28;
    } else {
      this.haloMat.color.setHex(0x22d3ee);
      this.haloMat.opacity = 0.2;
    }
  }

  public setSelected(selected: boolean): void {
    this.isSelected = selected;
    this.applyHighlightVisuals();
  }

  public setDualVectorMode(enabled: boolean): void {
    this.dualVectorEnabled = enabled;
    if (!enabled) {
      this.dualShaft.visible = false;
      this.dualTip.visible = false;
    }
  }

  public setOrbitalCloudMode(enabled: boolean): void {
    this.orbitalCloudEnabled = enabled;
    this.orbitalGroup.visible = enabled;
    this.pedestalGroup.visible = enabled;
  }

  public setRealityInterferenceMode(enabled: boolean): void {
    this.realityInterferenceEnabled = enabled;
    this.superpositionGroup.visible = enabled;
  }

  public setInteriorFocus(interior: boolean): void {
    this.interiorMode = interior;
    this.shellMat.side = interior ? THREE.DoubleSide : THREE.FrontSide;
    this.applyHighlightVisuals();
  }

  public setHighlightMode(mode: 'normal' | 'focused' | 'dimmed' | 'partner'): void {
    this.highlightMode = mode;
    this.applyHighlightVisuals();
  }

  private applyHighlightVisuals(): void {
    const dim = this.highlightMode === 'dimmed';
    this.shellMat.opacity = this.interiorMode
      ? 0.08
      : dim
        ? 0.04
        : this.isSelected
          ? 0.24
          : 0.15;
    this.meridianMat.opacity = dim ? 0.14 : this.isSelected ? 0.72 : 0.48;
    this.equatorMat.opacity = dim ? 0.14 : 0.55;
    this.axisMat.opacity = dim ? 0.18 : 0.65;
    this.shaftMat.emissiveIntensity = dim ? 0.35 : this.isSelected ? 2.1 : 1.6;
    this.tipMat.emissiveIntensity = dim ? 0.4 : 2.1;
    this.selectRingMat.opacity = this.isSelected ? 0.88 : this.highlightMode === 'partner' ? 0.45 : 0;
    this.selectRingMat.color.setHex(this.isSelected ? 0x22d3ee : 0xa855f7);
    this.psiLabel.material.opacity = dim ? 0.2 : 1;
    this.qubitLabel.material.opacity = dim ? 0.28 : 1;
    this.zeroLabel.material.opacity = dim ? 0.25 : 1;
    this.oneLabel.material.opacity = dim ? 0.25 : 1;
  }

  public triggerCollapseAnimation(outcome: 0 | 1): void {
    this.collapseProgress = 0;
    this.collapseRing.visible = true;
    this.collapseRingMat.color.setHex(outcome === 0 ? 0x10b981 : 0xf43f5e);
    this.collapseRing.scale.setScalar(0.5);
    this.collapseRingMat.opacity = 1;
  }

  public triggerCorrectionPulse(): void {
    this.collapseProgress = 0;
    this.collapseRing.visible = true;
    this.collapseRingMat.color.setHex(0xfde047);
    this.collapseRing.scale.setScalar(0.6);
    this.collapseRingMat.opacity = 1;
  }

  public stepAnimation(dt: number, elapsed: number): void {
    // Opposite-spin North (+CCW) & South (-CW) rotation
    this.northSpinGroup.rotation.y = elapsed * 2.2;
    this.southSpinGroup.rotation.y = -elapsed * 2.2;

    if (this.isSelected) {
      this.selectRing.rotation.z = elapsed * 0.7;
    }

    if (this.orbitalCloudEnabled) {
      const dimScale = this.highlightMode === 'dimmed' ? 0.55 : 1.0;
      for (let k = 0; k < this.orbitalRings.length; k++) {
        const ring = this.orbitalRings[k];
        ring.rotation.y += dt * (0.45 + k * 0.25);
        ring.rotation.x += dt * (0.28 - k * 0.14);
        const pulse = (0.86 + 0.18 * Math.sin(elapsed * 2.4 + k * 1.3)) * dimScale;
        ring.scale.setScalar(pulse);
      }
    }

    if (this.realityInterferenceEnabled) {
      this.ghostZeroArc.rotation.z = Math.sin(elapsed * 1.4) * 0.35;
      this.ghostOneArc.rotation.z = -Math.cos(elapsed * 1.4) * 0.35;
      const gScale = 0.88 + 0.08 * Math.sin(elapsed * 3.1 + this.qubitIndex);
      this.superpositionGroup.scale.setScalar(gScale);
    }

    if (this.collapseProgress >= 0) {
      this.collapseProgress += dt * 2.2;
      if (this.collapseProgress >= 1) {
        this.collapseProgress = -1;
        this.collapseRing.visible = false;
      } else {
        const s = 0.7 + this.collapseProgress * 1.1;
        this.collapseRing.scale.setScalar(s);
        this.collapseRingMat.opacity = 1 - this.collapseProgress;
      }
    }
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
