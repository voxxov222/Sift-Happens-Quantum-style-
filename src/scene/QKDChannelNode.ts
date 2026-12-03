import * as THREE from 'three';
import { EveAttackMode, QKDProtocolId } from '../quantum/QKDSimulator';

const PULSE_COUNT = 16;

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _pos = new THREE.Vector3();

export class QKDChannelNode extends THREE.Group {
  private readonly fiberMesh: THREE.Mesh;
  private readonly fiberMat: THREE.MeshBasicMaterial;
  private readonly aliceStation = new THREE.Group();
  private readonly centerRelay = new THREE.Group();
  private readonly bobStation = new THREE.Group();
  private readonly eveNode = new THREE.Group();
  private readonly eveTapBeam: THREE.Mesh;
  private readonly photonPulses: THREE.InstancedMesh;

  private readonly curve: THREE.CatmullRomCurve3;
  private protocol: QKDProtocolId = 'bb84';
  private attackMode: EveAttackMode = 'none';
  private eveRate = 0;
  private aborted = false;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    super();
    this.name = 'QKD Optical Channel';
    this.visible = false;

    const pAlice = new THREE.Vector3(-1.35, -0.22, 0.25);
    const pMid = new THREE.Vector3(0, -0.14, 0.42);
    const pBob = new THREE.Vector3(1.35, -0.22, 0.25);
    this.curve = new THREE.CatmullRomCurve3([pAlice, pMid, pBob]);

    // Fiber optical conduit tube
    const tubeGeo = new THREE.TubeGeometry(this.curve, 40, 0.011, 8, false);
    this.fiberMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fiberMesh = new THREE.Mesh(tubeGeo, this.fiberMat);
    this.add(this.fiberMesh);

    const graphiteMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.38,
      metalness: 0.72,
    });
    const aliceAccent = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const bobAccent = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const midAccent = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const eveMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });

    const cylGeo = new THREE.CylinderGeometry(0.055, 0.072, 0.14, 18);
    const ringGeo = new THREE.TorusGeometry(0.068, 0.008, 8, 24);
    ringGeo.rotateX(Math.PI / 2);

    // Alice TX
    const aBase = new THREE.Mesh(cylGeo, graphiteMat);
    const aRing = new THREE.Mesh(ringGeo, aliceAccent);
    aRing.position.y = 0.075;
    this.aliceStation.add(aBase, aRing);
    this.aliceStation.position.copy(pAlice).setY(-0.34);

    // Bob RX
    const bBase = new THREE.Mesh(cylGeo, graphiteMat);
    const bRing = new THREE.Mesh(ringGeo, bobAccent);
    bRing.position.y = 0.075;
    this.bobStation.add(bBase, bRing);
    this.bobStation.position.copy(pBob).setY(-0.34);

    // Central Untrusted / Entanglement Source Relay
    const cGeo = new THREE.OctahedronGeometry(0.065, 0);
    const cBody = new THREE.Mesh(cGeo, graphiteMat);
    const cRing = new THREE.Mesh(ringGeo, midAccent);
    this.centerRelay.add(cBody, cRing);
    this.centerRelay.position.copy(pMid);

    // Eve Interceptor Probe + Tap Beam
    const eGeo = new THREE.OctahedronGeometry(0.055, 0);
    const eBody = new THREE.Mesh(eGeo, eveMat);
    this.eveNode.add(eBody);
    this.eveNode.position.set(0.0, 0.22, 0.42);
    this.eveNode.visible = false;

    const tapGeo = new THREE.CylinderGeometry(0.006, 0.012, 0.36, 8);
    const tapMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.eveTapBeam = new THREE.Mesh(tapGeo, tapMat);
    this.eveTapBeam.position.set(0, 0.04, 0.42);
    this.eveTapBeam.visible = false;

    // Instanced photon pulses along fiber
    const pGeo = new THREE.SphereGeometry(0.022, 10, 8);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.photonPulses = new THREE.InstancedMesh(pGeo, pMat, PULSE_COUNT);

    this.add(
      this.aliceStation,
      this.centerRelay,
      this.bobStation,
      this.eveNode,
      this.eveTapBeam,
      this.photonPulses
    );

    this.disposables.push(
      tubeGeo,
      this.fiberMat,
      graphiteMat,
      aliceAccent,
      bobAccent,
      midAccent,
      eveMat,
      cylGeo,
      ringGeo,
      cGeo,
      eGeo,
      tapGeo,
      tapMat,
      pGeo,
      pMat
    );
  }

  public setChannelState(params: {
    visible: boolean;
    protocol: QKDProtocolId;
    attackMode: EveAttackMode;
    eveRate: number;
    aborted: boolean;
  }): void {
    this.visible = params.visible;
    this.protocol = params.protocol;
    this.attackMode = params.attackMode;
    this.eveRate = params.eveRate;
    this.aborted = params.aborted;

    const eveActive = this.attackMode !== 'none' && this.eveRate > 0.01;
    this.eveNode.visible = eveActive;
    this.eveTapBeam.visible = eveActive;

    this.fiberMat.color.setHex(
      this.aborted
        ? 0xf43f5e
        : this.protocol === 'tf_qkd'
          ? 0xf59e0b
          : this.protocol === 'e91' || this.protocol === 'di_qkd'
            ? 0xa855f7
            : 0x22d3ee
    );
  }

  public update(elapsed: number): void {
    if (!this.visible) return;

    this.centerRelay.rotation.y = elapsed * 1.1;
    if (this.eveNode.visible) {
      this.eveNode.rotation.y = -elapsed * 2.2;
      this.eveNode.position.y = 0.22 + Math.sin(elapsed * 3.2) * 0.035;
    }

    const bidirectional =
      this.protocol === 'e91' ||
      this.protocol === 'di_qkd' ||
      this.protocol === 'mdi_qkd' ||
      this.protocol === 'tf_qkd';

    for (let i = 0; i < PULSE_COUNT; i++) {
      const phase = ((elapsed * 0.42 + i / PULSE_COUNT) % 1 + 1) % 1;
      let u = phase;
      if (bidirectional) {
        // Entanglement radiates from center (0.5) to Alice (0) and Bob (1), or twin-field converges to center (0.5)
        const dirRight = i % 2 === 0;
        if (this.protocol === 'mdi_qkd' || this.protocol === 'tf_qkd') {
          u = dirRight ? phase * 0.5 : 1 - phase * 0.5;
        } else {
          u = dirRight ? 0.5 + phase * 0.5 : 0.5 - phase * 0.5;
        }
      }
      this.curve.getPointAt(u, _pos);
      _dummy.position.copy(_pos);
      const scale = this.aborted && i % 3 === 0 ? 1.35 : 0.85 + 0.25 * Math.sin(elapsed * 6 + i);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.photonPulses.setMatrixAt(i, _dummy.matrix);

      const eveCorrupted = this.eveNode.visible && (i / PULSE_COUNT) < this.eveRate && u > 0.45;
      _tmpColor.setHex(
        eveCorrupted
          ? 0xf43f5e
          : i % 2 === 0
            ? 0x22d3ee
            : 0xfbbf24
      );
      this.photonPulses.setColorAt(i, _tmpColor);
    }

    this.photonPulses.instanceMatrix.needsUpdate = true;
    if (this.photonPulses.instanceColor) this.photonPulses.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
