import * as THREE from 'three';
import * as xb from 'xrblocks';

import { SingleGateName } from '../quantum/Simulator';
import { QuantumUniverseScene, UniverseSnapshot } from '../scene/QuantumUniverseScene';
import { threeLocalToAngles } from '../scene/BlochSphereNode';

type OrbGateAction = SingleGateName | 'CNOT' | 'M';

interface GateOrbEntry {
  action: OrbGateAction;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  label: THREE.Sprite;
  homeLocalPos: THREE.Vector3;
  colorHex: number;
  grabbedByController: THREE.Object3D | null;
}

const ORB_SPECS: Array<{ action: OrbGateAction; color: number }> = [
  { action: 'X', color: 0xf43f5e },
  { action: 'Y', color: 0xf59e0b },
  { action: 'Z', color: 0x3b82f6 },
  { action: 'H', color: 0x22d3ee },
  { action: 'S', color: 0xa855f7 },
  { action: 'T', color: 0x10b981 },
  { action: 'CNOT', color: 0xec4899 },
  { action: 'M', color: 0xeab308 },
];

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _plane = new THREE.Plane();
const _planeNormal = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function createOrbLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, 64, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.055, 0.028, 1);
  sprite.position.set(0, 0.036, 0);
  sprite.xb = { pointerEvents: 'none' };
  return sprite;
}

export class QuantumXRController extends xb.Script {
  private readonly sceneRef: QuantumUniverseScene;
  private unsubscribeSnap?: () => void;
  private unsubscribeHaptic?: () => void;

  private wristCard!: xb.UICard;
  private wristTitle!: xb.UIText;
  private wristReadout!: xb.UIText;
  private wristPanelGroup = new THREE.Group();

  private palmMenuGroup = new THREE.Group();
  private gateOrbs: GateOrbEntry[] = [];
  private orbGeo = new THREE.SphereGeometry(0.022, 18, 14);

  private activeControllerTipDrag = new Map<THREE.Object3D, number>();
  private activeNodeRotate = new Map<THREE.Object3D, { qubit: number; lastX: number; lastY: number }>();
  private squeezingControllers = new Set<THREE.Object3D>();
  private twoHandInitialDist: number | null = null;
  private twoHandInitialScale = 1;

  constructor(sceneRef: QuantumUniverseScene) {
    super();
    this.sceneRef = sceneRef;
    this.name = 'Quantum XR Controller';
  }

  init(): void {
    this.buildWristPanel();
    this.buildPalmGateOrbs();

    this.unsubscribeSnap = this.sceneRef.subscribe((snap) => this.updateWristPanel(snap));
    this.unsubscribeHaptic = this.sceneRef.onHaptic((intensity, durationMs) =>
      this.triggerWebXRHaptics(intensity, durationMs)
    );
  }

  private buildWristPanel(): void {
    this.wristTitle = new xb.UIText({
      text: 'QUBIT q0',
      pointerEvents: 'none',
      style: { fontSize: 22, fontWeight: 'bold', color: '#22d3ee' },
    });

    this.wristReadout = new xb.UIText({
      text: 'P(|0⟩): 100.0% · P(|1⟩): 0.0%\n|r|: 1.000 · Pure state',
      pointerEvents: 'none',
      style: {
        fontSize: 16,
        lineHeight: 1.35,
        whiteSpace: 'pre-line',
        color: '#e2e8f0',
      },
    });

    const mkBtn = (label: string, onClick: () => void) =>
      new xb.UIButton({
        label,
        style: { flexGrow: 1, minWidth: 56 },
        onClick,
      });

    this.wristCard = new xb.UICard({
      size: { width: 0.28, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 8,
        padding: 12,
      },
      children: [
        this.wristTitle,
        this.wristReadout,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 6 },
          children: [
            mkBtn('H', () => {
              const s = this.sceneRef.getSnapshot();
              this.sceneRef.applySingleGate(s.selectedQubit, 'H');
            }),
            mkBtn('X', () => {
              const s = this.sceneRef.getSnapshot();
              this.sceneRef.applySingleGate(s.selectedQubit, 'X');
            }),
            mkBtn('Z', () => {
              const s = this.sceneRef.getSnapshot();
              this.sceneRef.applySingleGate(s.selectedQubit, 'Z');
            }),
          ],
        }),
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 6 },
          children: [
            mkBtn('Measure', () => {
              const s = this.sceneRef.getSnapshot();
              this.sceneRef.measureQubit(s.selectedQubit);
            }),
            mkBtn('Isolate', () => {
              const s = this.sceneRef.getSnapshot();
              this.sceneRef.setIsolateMode(!s.isolateMode);
            }),
            mkBtn('Reset', () => this.sceneRef.resetRegister()),
          ],
        }),
      ],
    });

    this.wristCard.add(new xb.FaceCamera({ mode: 'spherical', smoothing: 0.25 }));
    this.wristPanelGroup.add(this.wristCard);
    this.wristPanelGroup.visible = false;
    this.add(this.wristPanelGroup);
  }

  private buildPalmGateOrbs(): void {
    this.palmMenuGroup.visible = false;
    this.add(this.palmMenuGroup);

    const cols = 4;
    ORB_SPECS.forEach((spec, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1.5) * 0.068;
      const y = (1 - row) * 0.072;
      const z = -Math.abs(col - 1.5) * 0.015;
      const home = new THREE.Vector3(x, y, z);

      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(this.orbGeo, mat);
      mesh.position.copy(home);
      mesh.name = `Gate Orb ${spec.action}`;
      mesh.xb = { manipulation: true };

      const label = createOrbLabel(spec.action);
      mesh.add(label);

      const entry: GateOrbEntry = {
        action: spec.action,
        mesh,
        material: mat,
        label,
        homeLocalPos: home,
        colorHex: spec.color,
        grabbedByController: null,
      };
      mesh.userData = { role: 'gate-orb', orbEntry: entry };

      this.palmMenuGroup.add(mesh);
      this.gateOrbs.push(entry);
    });
  }

  private updateWristPanel(snap: UniverseSnapshot): void {
    if (!this.wristTitle || !this.wristReadout) return;
    const st = this.sceneRef.simulator.getReducedState(snap.selectedQubit);
    const mixed = st.length < 0.96 ? 'Entangled/Mixed' : 'Pure';
    const meas = snap.lastMeasurement
      ? `\nLast: ${snap.lastMeasurement.bitstring} (${snap.lastMeasurement.sourceLabel})`
      : '';
    this.wristTitle.text = `QUBIT q${snap.selectedQubit} · ${mixed}`;
    this.wristReadout.text =
      `P(|0⟩): ${(st.prob0 * 100).toFixed(1)}%  P(|1⟩): ${(st.prob1 * 100).toFixed(1)}%\n` +
      `|r|: ${st.length.toFixed(3)}  θ:${st.theta.toFixed(2)}  φ:${st.phi.toFixed(2)}${meas}`;
  }

  private triggerWebXRHaptics(intensity: number, durationMs: number): void {
    const session = xb.core.renderer?.xr?.getSession?.();
    if (!session) return;
    for (const source of session.inputSources) {
      const actuator = source.gamepad?.hapticActuators?.[0];
      if (actuator && typeof actuator.pulse === 'function') {
        void actuator.pulse(Math.min(1, Math.max(0.1, intensity)), durationMs);
      }
    }
  }

  private isOrbDescendant(obj: THREE.Object3D | undefined): GateOrbEntry | null {
    let cur: THREE.Object3D | null | undefined = obj;
    while (cur) {
      if (cur.userData?.role === 'gate-orb') {
        return cur.userData.orbEntry as GateOrbEntry;
      }
      cur = cur.parent;
    }
    return null;
  }

  private findTargetQubitFromEvent(event: xb.SelectEvent): { role: 'tip' | 'body'; qubit: number } | null {
    const candidates = [event.target, event.surface];
    for (const obj of candidates) {
      if (!obj) continue;
      if (obj.userData?.role === 'qubit-tip') {
        return { role: 'tip', qubit: obj.userData.qubitIndex as number };
      }
      if (obj.userData?.role === 'qubit-body') {
        return { role: 'body', qubit: obj.userData.qubitIndex as number };
      }
    }
    return null;
  }

  onSelectStart(event: xb.SelectEvent): void {
    const controller = event.source.controller;
    const orb = this.isOrbDescendant(event.target ?? event.surface);
    if (orb) {
      orb.grabbedByController = controller;
      orb.material.emissiveIntensity = 2.4;
      event.stopPropagation();
      return;
    }

    const hit = this.findTargetQubitFromEvent(event);
    if (hit) {
      this.sceneRef.selectQubit(hit.qubit);
      if (hit.role === 'tip') {
        this.activeControllerTipDrag.set(controller, hit.qubit);
        event.stopPropagation();
      } else {
        this.activeNodeRotate.set(controller, {
          qubit: hit.qubit,
          lastX: controller.position.x,
          lastY: controller.position.y,
        });
      }
    }
  }

  onSelecting(event: xb.SelectEvent): void {
    const controller = event.source.controller;

    // 1. Update dragged state vector tip |psi>
    const tipQubit = this.activeControllerTipDrag.get(controller);
    if (tipQubit !== undefined) {
      const node = this.sceneRef.qubitNodes[tipQubit];
      if (node) {
        this.updateTipFromRay(controller, tipQubit, node);
      }
      return;
    }

    // 2. Rotate / nudge grabbed node when holding select on its body
    const rotEntry = this.activeNodeRotate.get(controller);
    if (rotEntry) {
      const node = this.sceneRef.qubitNodes[rotEntry.qubit];
      if (node) {
        const dx = controller.position.x - rotEntry.lastX;
        const dy = controller.position.y - rotEntry.lastY;
        rotEntry.lastX = controller.position.x;
        rotEntry.lastY = controller.position.y;
        node.rotation.y += dx * 2.5;
        node.rotation.x += dy * 2.5;
      }
    }
  }

  onSelectEnd(event: xb.SelectEvent): void {
    const controller = event.source.controller;
    this.activeControllerTipDrag.delete(controller);
    this.activeNodeRotate.delete(controller);

    // Check if user dropped a gate orb onto any Bloch sphere
    for (const orb of this.gateOrbs) {
      if (orb.grabbedByController === controller) {
        orb.grabbedByController = null;
        orb.material.emissiveIntensity = 1.55;
        orb.mesh.getWorldPosition(_vecA);

        let nearestQubit = -1;
        let nearestDist = 0.34;
        for (const node of this.sceneRef.qubitNodes) {
          node.getWorldPosition(_vecB);
          const dist = _vecA.distanceTo(_vecB);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestQubit = node.qubitIndex;
          }
        }

        if (nearestQubit >= 0) {
          this.applyOrbGate(orb.action, nearestQubit);
          this.triggerWebXRHaptics(0.5, 55);
        }

        // Reattach and snap back smoothly
        if (orb.mesh.parent !== this.palmMenuGroup) {
          this.palmMenuGroup.add(orb.mesh);
        }
        orb.mesh.position.copy(orb.homeLocalPos);
      }
    }
  }

  onSqueezeStart(event: xb.SelectEvent): void {
    this.squeezingControllers.add(event.source.controller);
    if (this.squeezingControllers.size >= 2) {
      const [c1, c2] = Array.from(this.squeezingControllers);
      c1.getWorldPosition(_vecA);
      c2.getWorldPosition(_vecB);
      this.twoHandInitialDist = Math.max(0.05, _vecA.distanceTo(_vecB));
      this.twoHandInitialScale = this.sceneRef.universeRoot.scale.x;
    }
  }

  onSqueezing(event: xb.SelectEvent): void {
    // Two-controller squeeze -> scale the entire quantum universe
    if (this.squeezingControllers.size >= 2 && this.twoHandInitialDist) {
      const [c1, c2] = Array.from(this.squeezingControllers);
      c1.getWorldPosition(_vecA);
      c2.getWorldPosition(_vecB);
      const dist = _vecA.distanceTo(_vecB);
      const ratio = dist / this.twoHandInitialDist;
      const nextScale = Math.max(0.45, Math.min(2.2, this.twoHandInitialScale * ratio));
      this.sceneRef.universeRoot.scale.setScalar(nextScale);
      return;
    }

    // Single-controller squeeze -> ray-pointer controls cross-section slice plane
    const controller = event.source.controller;
    _rayOrigin.setFromMatrixPosition(controller.matrixWorld);
    _rayDir.set(0, 0, -1).transformDirection(controller.matrixWorld).normalize();
    this.sceneRef.universeRoot.getWorldPosition(_vecA);
    _planeNormal.set(0, 0, 1);
    _plane.setFromNormalAndCoplanarPoint(_planeNormal, _vecA);
    _raycaster.set(_rayOrigin, _rayDir);
    if (_raycaster.ray.intersectPlane(_plane, _hit)) {
      const localX = (_hit.x - _vecA.x) / Math.max(0.2, this.sceneRef.universeRoot.scale.x);
      this.sceneRef.setCrossSectionOffset(localX);
    }
  }

  onSqueezeEnd(event: xb.SelectEvent): void {
    this.squeezingControllers.delete(event.source.controller);
    if (this.squeezingControllers.size < 2) {
      this.twoHandInitialDist = null;
    }
  }

  private updateTipFromRay(
    controller: THREE.Object3D,
    qubit: number,
    node: THREE.Object3D & { radius: number }
  ): void {
    _rayOrigin.setFromMatrixPosition(controller.matrixWorld);
    _rayDir.set(0, 0, -1).transformDirection(controller.matrixWorld).normalize();
    _raycaster.set(_rayOrigin, _rayDir);

    node.getWorldPosition(_vecA);
    _sphere.set(_vecA, node.radius * this.sceneRef.universeRoot.scale.x);

    let hasHit = _raycaster.ray.intersectSphere(_sphere, _hit) !== null;
    if (!hasHit) {
      _planeNormal.copy(_rayOrigin).sub(_vecA).normalize();
      _plane.setFromNormalAndCoplanarPoint(_planeNormal, _vecA);
      hasHit = _raycaster.ray.intersectPlane(_plane, _hit) !== null;
    }

    if (hasHit) {
      _vecB.copy(_hit);
      node.worldToLocal(_vecB);
      const { theta, phi } = threeLocalToAngles(_vecB);
      const snap = this.sceneRef.getSnapshot();
      this.sceneRef.simulator.setQubitStateAngles(qubit, theta, phi, snap.influenceMode);
      this.sceneRef.syncVisualsFromSimulator();
      this.sceneRef.notifyListeners(true);
    }
  }

  private applyOrbGate(action: OrbGateAction, qubit: number): void {
    this.sceneRef.selectQubit(qubit);
    if (action === 'M') {
      this.sceneRef.measureQubit(qubit);
    } else if (action === 'CNOT') {
      const target = (qubit + 1) % this.sceneRef.simulator.numQubits;
      this.sceneRef.applyMultiGate('CNOT', [qubit, target]);
    } else {
      this.sceneRef.applySingleGate(qubit, action);
    }
  }

  update(): void {
    const xrActive = Boolean(xb.core.renderer?.xr?.isPresenting || xb.core.simulatorRunning);
    this.wristPanelGroup.visible = xrActive;
    this.palmMenuGroup.visible = xrActive;

    if (!xrActive) return;

    const hands = xb.core.user?.hands;
    const leftWrist = hands?.getWrist?.(xb.Handedness.LEFT);
    const rightWrist = hands?.getWrist?.(xb.Handedness.RIGHT);

    // Position Wrist Panel on left wrist (or fallback to left side of viewer)
    if (leftWrist && leftWrist.visible) {
      leftWrist.getWorldPosition(_vecA);
      this.wristPanelGroup.position.lerp(_vecB.set(_vecA.x, _vecA.y + 0.14, _vecA.z), 0.35);
    } else {
      const ctrl0 = xb.core.input?.controllers?.[0];
      if (ctrl0 && ctrl0.position.lengthSq() > 0.001) {
        ctrl0.getWorldPosition(_vecA);
        this.wristPanelGroup.position.lerp(_vecB.set(_vecA.x - 0.06, _vecA.y + 0.15, _vecA.z - 0.05), 0.25);
      } else {
        this.wristPanelGroup.position.set(-0.68, 1.12, -1.18);
      }
    }

    // Position Palm Gate Orbs above right palm/wrist (or right side of viewer)
    if (rightWrist && rightWrist.visible) {
      rightWrist.getWorldPosition(_vecA);
      this.palmMenuGroup.position.lerp(_vecB.set(_vecA.x, _vecA.y + 0.12, _vecA.z - 0.06), 0.35);
    } else {
      const ctrl1 = xb.core.input?.controllers?.[1];
      if (ctrl1 && ctrl1.position.lengthSq() > 0.001) {
        ctrl1.getWorldPosition(_vecA);
        this.palmMenuGroup.position.lerp(_vecB.set(_vecA.x + 0.04, _vecA.y + 0.12, _vecA.z - 0.06), 0.25);
      } else {
        this.palmMenuGroup.position.set(0.64, 1.12, -1.18);
      }
    }

    // Two-hand pinch distance universe scaling when hand tracking joints are active
    const leftIndex = hands?.getIndexTip?.(xb.Handedness.LEFT);
    const leftThumb = hands?.getThumbTip?.(xb.Handedness.LEFT);
    const rightIndex = hands?.getIndexTip?.(xb.Handedness.RIGHT);
    const rightThumb = hands?.getThumbTip?.(xb.Handedness.RIGHT);

    if (leftIndex && leftThumb && rightIndex && rightThumb) {
      leftIndex.getWorldPosition(_vecA);
      leftThumb.getWorldPosition(_vecB);
      const leftPinch = _vecA.distanceTo(_vecB) < 0.032;

      rightIndex.getWorldPosition(_vecC);
      rightThumb.getWorldPosition(_hit);
      const rightPinch = _vecC.distanceTo(_hit) < 0.032;

      if (leftPinch && rightPinch && this.activeControllerTipDrag.size === 0) {
        const span = _vecA.distanceTo(_vecC);
        if (this.twoHandInitialDist === null) {
          this.twoHandInitialDist = Math.max(0.08, span);
          this.twoHandInitialScale = this.sceneRef.universeRoot.scale.x;
        } else {
          const nextScale = Math.max(
            0.45,
            Math.min(2.2, this.twoHandInitialScale * (span / this.twoHandInitialDist))
          );
          this.sceneRef.universeRoot.scale.setScalar(nextScale);
        }
      } else if (this.squeezingControllers.size < 2) {
        this.twoHandInitialDist = null;
      }
    }

    // Gently float non-grabbed orbs and snap any displaced orbs back home when not grabbed
    const t = xb.core.elapsedTime || performance.now() * 0.001;
    for (let i = 0; i < this.gateOrbs.length; i++) {
      const orb = this.gateOrbs[i];
      if (!orb.grabbedByController) {
        _mat4.identity();
        orb.mesh.position.lerp(
          _vecA.set(
            orb.homeLocalPos.x,
            orb.homeLocalPos.y + Math.sin(t * 2.2 + i) * 0.004,
            orb.homeLocalPos.z
          ),
          0.2
        );
      }
    }
  }

  dispose(): void {
    this.unsubscribeSnap?.();
    this.unsubscribeHaptic?.();
    this.orbGeo.dispose();
    for (const orb of this.gateOrbs) {
      orb.material.dispose();
      orb.label.material.map?.dispose();
      orb.label.material.dispose();
    }
  }
}
