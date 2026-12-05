import * as THREE from "three";

import {
  exciteModes,
  fieldContrast,
  hzFromMidi,
  noteOf,
  sampleEnergy,
  sampleField,
  sweepContrast,
  type CymaticWave,
  type FieldGrid,
  type PlateMode,
  type PlateShape,
  type SweepPoint,
} from "./field";
import "./cymatics.css";

type ViewId = "oblique" | "plan" | "speaker" | "interior" | "4d";

const GRAIN_COUNT = 2800;
const GRID = 72;

const VERT = `
varying vec2 vUv;
varying float vAmp;
uniform sampler2D uEnv;
uniform float uPhase;
uniform float uOffset;
uniform float uLift;
uniform float uDrive;
void main() {
  vUv = uv;
  float e = texture2D(uEnv, uv).r * 2.0 - 1.0;
  vAmp = e;
  vec3 p = position;
  p.z += e * sin(uPhase + uOffset) * uLift * uDrive;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = `
varying vec2 vUv;
varying float vAmp;
uniform float uRound;
uniform float uAlpha;
uniform float uDrive;
void main() {
  if (uRound > 0.5 && length(vUv * 2.0 - 1.0) > 1.0) discard;
  float a = abs(vAmp);
  float glow = smoothstep(0.02, 0.4, a);
  vec3 light = mix(vec3(0.1, 0.85, 0.95), vec3(1.0, 0.78, 0.32), a);
  vec3 base = vec3(0.02, 0.025, 0.04);
  float lit = glow * (0.18 + 0.82 * uDrive);
  vec3 col = mix(base, light, lit);
  float alpha = uAlpha * (0.35 + 0.65 * lit);
  gl_FragColor = vec4(col, alpha);
}
`;

interface ControlsProbe {
  getYaw: () => number;
  getSpeed: () => number;
  getPosition: () => { x: number; y: number; z: number };
  setKeys: (codes: string[]) => void;
}

declare global {
  interface Window {
    __controlsTest?: ControlsProbe;
  }
}

function sandTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 14);
  g.addColorStop(0, "#f4e4c4");
  g.addColorStop(1, "rgba(196, 164, 106, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(16, 16, 14, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMaterial(tex: THREE.Texture, offset: number, alpha: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uEnv: { value: tex },
      uPhase: { value: 0 },
      uOffset: { value: offset },
      uLift: { value: 0.28 },
      uDrive: { value: 0 },
      uRound: { value: 0 },
      uAlpha: { value: alpha },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: alpha > 0.9,
    side: THREE.DoubleSide,
  });
}

export class CymaticsLab {
  private readonly root = document.createElement("div");
  private readonly canvas = document.createElement("canvas");
  private readonly metrics = document.createElement("pre");
  private readonly spark = document.createElement("canvas");
  private readonly scope = document.createElement("canvas");
  private readonly keyRow = document.createElement("div");
  private readonly hzReadout = document.createElement("strong");
  private readonly pitchReadout = document.createElement("strong");
  private readonly vibReadout = document.createElement("strong");
  private hzInput!: HTMLInputElement;
  private pitchInput!: HTMLInputElement;
  private vibInput!: HTMLInputElement;
  private waveSelect!: HTMLSelectElement;
  private plateSelect!: HTMLSelectElement;
  private playBtn!: HTMLButtonElement;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private plateMats: THREE.ShaderMaterial[] = [];
  private envTex: THREE.DataTexture | null = null;
  private cone: THREE.Mesh | null = null;
  private stack: THREE.Group | null = null;
  private grains: THREE.Points | null = null;
  private grainPos!: Float32Array;
  private grainVel!: Float32Array;

  private hz = 273;
  private volume = 0.75;
  private wave: CymaticWave = "sine";
  private plate: PlateShape = "square";
  private view: ViewId = "oblique";
  private modes: PlateMode[] = [];
  private grid: FieldGrid | null = null;
  private sweep: SweepPoint[] | null = null;
  private playing = false;
  private audio: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private waveBuf = new Uint8Array(1024);
  private level = 0;
  private pulse = 0;
  private frame = 0;
  private last = 0;
  private heading = 0;
  private tilt = -0.35;
  private look: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  private qaKeys: Set<string> | null = null;
  private speed = 0;
  private probe: ControlsProbe | null = null;
  private openState = false;
  private syncing = false;

  constructor() {
    this.root.className = "cym-root";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Light cymatics chamber");
    this.canvas.className = "cym-canvas";
    this.canvas.setAttribute("aria-label", "Cymatics plate, sand, and speaker");
    this.metrics.className = "cym-metrics";
    this.spark.className = "cym-spark";
    this.spark.width = 320;
    this.spark.height = 96;
    this.scope.className = "cym-spark";
    this.scope.width = 320;
    this.scope.height = 72;
    this.keyRow.className = "cym-keys";
    this.root.append(this.canvas, this.buildChrome());
    document.body.append(this.root);
    this.root.addEventListener("keydown", this.onKeyDown);
    this.root.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", this.clearKeys);
  }

  open(): void {
    if (!this.renderer) this.mountWorld();
    this.retune();
    this.scatterSand();
    this.applyView("oblique");
    this.root.hidden = false;
    this.openState = true;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    this.probe = {
      getYaw: () => this.heading,
      getSpeed: () => this.speed,
      getPosition: () => {
        const p = this.camera?.position;
        return { x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0 };
      },
      setKeys: (codes) => {
        this.qaKeys = codes.length ? new Set(codes) : null;
      },
    };
    window.__controlsTest = this.probe;
    this.paintBench();
  }

  dispose(): void {
    this.close();
    window.removeEventListener("keydown", this.onKeyDown, true);
    window.removeEventListener("keyup", this.onKeyUp, true);
    window.removeEventListener("blur", this.clearKeys);
    this.renderer?.dispose();
    this.root.remove();
  }

  private close(): void {
    this.openState = false;
    cancelAnimationFrame(this.frame);
    this.stopTone();
    this.root.hidden = true;
    this.clearKeys();
    if (window.__controlsTest === this.probe) delete window.__controlsTest;
  }

  private buildChrome(): HTMLElement {
    const top = document.createElement("header");
    top.className = "cym-top";
    top.innerHTML = `<div><small>LIGHT CYMATICS</small><h1>The tone drives the plate</h1><p>Play a key or slide the pitch. Sand and light follow the sound. Z X C V B N M play C–B.</p></div>`;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn";
    close.textContent = "Close";
    close.addEventListener("click", () => this.close());
    top.append(close);

    const bench = document.createElement("aside");
    bench.className = "cym-bench";
    const title = document.createElement("h2");
    title.textContent = "BENCHMARKS";
    bench.append(title, this.metrics, this.scope, this.spark);

    const tools = document.createElement("footer");
    tools.className = "cym-tools";
    this.playBtn = document.createElement("button");
    this.playBtn.type = "button";
    this.playBtn.className = "btn btn-primary";
    this.playBtn.textContent = "Play sound";
    this.playBtn.addEventListener("click", () => this.toggleTone());

    this.waveSelect = document.createElement("select");
    this.waveSelect.setAttribute("aria-label", "Waveform");
    for (const [value, label] of [["sine", "Sine"], ["square", "Square"], ["saw", "Saw"]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      this.waveSelect.append(option);
    }
    this.waveSelect.addEventListener("change", () => {
      this.wave = this.waveSelect.value as CymaticWave;
      this.retune();
    });

    this.plateSelect = document.createElement("select");
    this.plateSelect.setAttribute("aria-label", "Plate shape");
    for (const [value, label] of [["square", "Square plate"], ["round", "Round plate"]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      this.plateSelect.append(option);
    }
    this.plateSelect.addEventListener("change", () => {
      this.plate = this.plateSelect.value as PlateShape;
      this.retune();
      this.scatterSand();
    });

    this.pitchInput = this.slider(24, 96, 0.01, String(noteOf(this.hz).midi));
    this.hzInput = this.slider(30, 1200, 1, String(this.hz));
    this.vibInput = this.slider(0, 1, 0.01, String(this.volume));
    this.pitchInput.addEventListener("input", () => {
      if (this.syncing) return;
      this.hz = hzFromMidi(Number(this.pitchInput.value));
      this.syncSliders(false);
      this.retune();
    });
    this.hzInput.addEventListener("input", () => {
      if (this.syncing) return;
      this.hz = Number(this.hzInput.value);
      this.syncSliders(true);
      this.retune();
    });
    this.vibInput.addEventListener("input", () => {
      this.volume = Number(this.vibInput.value);
      this.vibReadout.textContent = this.volume.toFixed(2);
      this.pushAudio();
    });

    const views = document.createElement("div");
    views.className = "cym-views";
    for (const [id, label] of [
      ["oblique", "Oblique"],
      ["plan", "Plan"],
      ["speaker", "Speaker"],
      ["interior", "Interior"],
      ["4d", "4D"],
    ] as Array<[ViewId, string]>) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = label;
      button.addEventListener("click", () => this.applyView(id));
      views.append(button);
    }

    const sweep = document.createElement("button");
    sweep.type = "button";
    sweep.className = "btn";
    sweep.textContent = "Sweep";
    sweep.addEventListener("click", () => this.runSweep(sweep));
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "btn";
    reset.textContent = "Reset sand";
    reset.addEventListener("click", () => this.scatterSand());

    const row = document.createElement("div");
    row.className = "cym-tool-row";
    row.append(
      this.playBtn,
      this.labeled("Tone", this.waveSelect),
      this.labeled("Plate", this.plateSelect),
      this.labeled("Pitch", this.pitchInput, this.pitchReadout),
      this.labeled("Frequency", this.hzInput, this.hzReadout),
      this.labeled("Volume", this.vibInput, this.vibReadout),
      this.labeled("Perspective", views),
      sweep,
      reset,
    );
    tools.append(row);

    const move = document.createElement("div");
    move.className = "cym-move";
    move.append(
      this.pad("q", "Dn"),
      this.pad("w", "Fwd"),
      this.pad("e", "Up"),
      this.pad("a", "Left"),
      this.pad("s", "Back"),
      this.pad("d", "Right"),
    );

    this.buildKeys();
    tools.prepend(this.keyRow);
    const wrap = document.createElement("div");
    wrap.append(top, bench, tools, move);
    return wrap;
  }

  private labeled(name: string, control: HTMLElement, readout?: HTMLElement): HTMLElement {
    const label = document.createElement("label");
    label.className = "cym-tool";
    const span = document.createElement("span");
    span.textContent = name;
    label.append(span, control);
    if (readout) label.append(readout);
    return label;
  }

  private slider(min: number, max: number, step: number, value: string): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = value;
    return input;
  }

  private pad(code: string, label: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = label;
    const down = (event: PointerEvent) => {
      event.preventDefault();
      this.keys.add(code);
      button.setPointerCapture(event.pointerId);
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", () => this.keys.delete(code));
    button.addEventListener("pointercancel", () => this.keys.delete(code));
    return button;
  }

  private syncSliders(fromHz: boolean): void {
    this.syncing = true;
    if (fromHz) this.pitchInput.value = String(noteOf(this.hz).midi);
    else this.hzInput.value = String(Math.round(this.hz));
    const note = noteOf(this.hz);
    this.pitchReadout.textContent = `${note.name} ${note.cents >= 0 ? "+" : ""}${note.cents}¢`;
    this.hzReadout.textContent = `${this.hz.toFixed(1)} Hz`;
    this.vibReadout.textContent = this.volume.toFixed(2);
    this.syncing = false;
  }

  private mountWorld(): void {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x03060f, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x03060f, 0.085);
    scene.add(new THREE.HemisphereLight(0x8ecbff, 0x070910, 0.55));
    const key = new THREE.SpotLight(0xfff1dd, 18, 12, 0.7, 0.4, 1);
    key.position.set(0.4, 4.2, 1.2);
    key.target.position.set(0, 0.9, 0);
    scene.add(key, key.target);
    const rim = new THREE.PointLight(0x22d3ee, 6, 8);
    rim.position.set(-1.6, 1.4, 1.2);
    scene.add(rim);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
    this.camera = camera;

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(8, 48),
      new THREE.MeshStandardMaterial({ color: 0x070910, roughness: 0.95, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const data = new Uint8Array(GRID * GRID * 4);
    const tex = new THREE.DataTexture(data, GRID, GRID, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.envTex = tex;

    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4, 80, 80), makeMaterial(tex, 0, 1));
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 0.96;
    scene.add(plate);
    this.plateMats.push(plate.material as THREE.ShaderMaterial);

    const stack = new THREE.Group();
    for (let i = 1; i <= 8; i++) {
      const mat = makeMaterial(tex, (i / 8) * Math.PI * 2, 0.55);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2, 48, 48), mat);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(0, 0.96, -i * 0.78);
      stack.add(sheet);
      this.plateMats.push(mat);
    }
    stack.visible = false;
    scene.add(stack);
    this.stack = stack;

    const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x12141c, roughness: 0.55, metalness: 0.35 });
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.92), cabinetMat);
    cabinet.position.set(0, 0.28, 0);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.42, metalness: 0.2 });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 0.16, 40), coneMat);
    cone.position.set(0, 0.52, 0);
    const dust = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.02, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xc4a56a, roughness: 0.8 }),
    );
    dust.rotation.x = Math.PI / 2;
    dust.position.y = 0.6;
    scene.add(cabinet, cone, dust);
    this.cone = cone;

    this.grainPos = new Float32Array(GRAIN_COUNT * 3);
    this.grainVel = new Float32Array(GRAIN_COUNT * 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.grainPos, 3));
    const grains = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: sandTexture(),
    color: 0xc4a56a,
        size: 0.012,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    scene.add(grains);
    this.grains = grains;

    this.canvas.addEventListener("pointerdown", (event) => {
      this.look = { x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (!this.look) return;
      this.heading -= (event.clientX - this.look.x) * 0.004;
      this.tilt = Math.max(-1.25, Math.min(1.15, this.tilt - (event.clientY - this.look.y) * 0.004));
      this.look = { x: event.clientX, y: event.clientY };
    });
    const endLook = () => {
      this.look = null;
    };
    this.canvas.addEventListener("pointerup", endLook);
    this.canvas.addEventListener("pointercancel", endLook);
    window.addEventListener("resize", this.resize);
    this.resize();
  }

  private resize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  private retune(): void {
    this.modes = exciteModes(this.hz, this.wave, 1, this.plate);
    this.grid = sampleField(this.modes, this.plate, GRID);
    this.writeTexture();
    const round = this.plate === "round" ? 1 : 0;
    for (const mat of this.plateMats) mat.uniforms.uRound.value = round;
    this.syncSliders(true);
    this.pushAudio();
    this.markKey();
    this.paintBench();
  }

  private writeTexture(): void {
    if (!this.envTex || !this.grid) return;
    const data = this.envTex.image.data as Uint8Array;
    const max = this.grid.maxAbs;
    for (let i = 0; i < this.grid.envelope.length; i++) {
      const encoded = Math.round(((this.grid.envelope[i] / max) * 0.5 + 0.5) * 255);
      data[i * 4] = encoded;
      data[i * 4 + 1] = encoded;
      data[i * 4 + 2] = encoded;
      data[i * 4 + 3] = 255;
    }
    this.envTex.needsUpdate = true;
  }

  private scatterSand(): void {
    for (let i = 0; i < GRAIN_COUNT; i++) {
      let x = Math.random() * 2 - 1;
      let y = Math.random() * 2 - 1;
      if (this.plate === "round") {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * 0.92;
        x = Math.cos(a) * r;
        y = Math.sin(a) * r;
      }
      this.grainPos[i * 3] = x * 1.15;
      this.grainPos[i * 3 + 1] = 0.99;
      this.grainPos[i * 3 + 2] = y * 1.15;
      this.grainVel[i * 2] = 0;
      this.grainVel[i * 2 + 1] = 0;
    }
    this.grains?.geometry.attributes.position.needsUpdate && (this.grains.geometry.attributes.position.needsUpdate = true);
  }

  private applyView(id: ViewId): void {
    this.view = id;
    if (this.stack) this.stack.visible = id === "4d";
    const camera = this.camera;
    if (!camera) return;
    const presets: Record<ViewId, [number, number, number, number, number, number]> = {
      oblique: [1.55, 1.85, 2.35, 0, 0.95, 0],
      plan: [0, 3.55, 0.02, 0, 0.9, 0],
      speaker: [0.15, 0.48, 1.45, 0, 0.5, 0],
      interior: [0.05, 1.08, 0.35, 0, 0.98, -0.9],
      "4d": [0.35, 1.9, 2.8, 0, 1.0, -1.6],
    };
    const [px, py, pz, lx, ly, lz] = presets[id];
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    this.heading = euler.y;
    this.tilt = euler.x;
    this.paintBench();
  }

  private held(): Set<string> {
    return this.qaKeys ?? this.keys;
  }

  private tick = (now: number): void => {
    if (!this.openState || !this.renderer || !this.scene || !this.camera) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.sampleSound(dt);
    const drive = this.level;
    for (const mat of this.plateMats) {
      mat.uniforms.uPhase.value = this.pulse;
      mat.uniforms.uLift.value = 0.08 + this.volume * 0.34;
      mat.uniforms.uDrive.value = drive;
    }
    if (this.cone) this.cone.position.y = 0.52 + Math.sin(this.pulse) * drive * this.volume * 0.08;
    this.stepSand(dt);
    this.stepCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawScope();
    if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) this.paintBench();
    this.frame = requestAnimationFrame(this.tick);
  };

  private stepSand(dt: number): void {
    if (!this.grid || !this.grains) return;
    const drive = this.level;
    const hop = drive * this.volume;
    const mobility = drive * this.volume * 0.45;
    for (let i = 0; i < GRAIN_COUNT; i++) {
      let x = this.grainPos[i * 3] / 1.15;
      let y = this.grainPos[i * 3 + 2] / 1.15;
      const sample = sampleEnergy(this.grid, x, y);
      const scale = mobility / (this.grid.maxAbs * this.grid.maxAbs + 0.25);
      this.grainVel[i * 2] += -sample.gx * scale * dt;
      this.grainVel[i * 2 + 1] += -sample.gy * scale * dt;
      this.grainVel[i * 2] *= 0.9;
      this.grainVel[i * 2 + 1] *= 0.9;
      x += this.grainVel[i * 2] * dt;
      y += this.grainVel[i * 2 + 1] * dt;
      if (this.plate === "round") {
        const r = Math.hypot(x, y);
        if (r > 0.94) {
          x *= 0.94 / r;
          y *= 0.94 / r;
        }
      } else {
        x = Math.max(-0.96, Math.min(0.96, x));
        y = Math.max(-0.96, Math.min(0.96, y));
      }
      const norm = sample.energy / (this.grid.maxAbs * this.grid.maxAbs + 1e-6);
      this.grainPos[i * 3] = x * 1.15;
      this.grainPos[i * 3 + 1] = 0.985 + norm * hop * 0.09;
      this.grainPos[i * 3 + 2] = y * 1.15;
    }
    this.grains.geometry.attributes.position.needsUpdate = true;
  }

  private stepCamera(dt: number): void {
    const camera = this.camera;
    if (!camera) return;
    camera.rotation.set(this.tilt, this.heading, 0, "YXZ");
    const keys = this.held();
    const forward = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    const right = new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading));
    const movement = new THREE.Vector3();
    if (keys.has("w") || keys.has("KeyW") || keys.has("arrowup")) movement.add(forward);
    if (keys.has("s") || keys.has("KeyS") || keys.has("arrowdown")) movement.sub(forward);
    if (keys.has("d") || keys.has("KeyD") || keys.has("arrowright")) movement.add(right);
    if (keys.has("a") || keys.has("KeyA") || keys.has("arrowleft")) movement.sub(right);
    if (keys.has("e") || keys.has("KeyE")) movement.y += 1;
    if (keys.has("q") || keys.has("KeyQ")) movement.y -= 1;
    const beforeX = camera.position.x;
    const beforeZ = camera.position.z;
    if (movement.lengthSq() > 0) camera.position.addScaledVector(movement.normalize(), dt * 1.7);
    camera.position.y = THREE.MathUtils.clamp(camera.position.y, 0.2, 6);
    this.speed = Math.hypot(camera.position.x - beforeX, camera.position.z - beforeZ) / dt;
  }

  private paintBench(): void {
    const top = this.modes[0];
    const note = noteOf(this.hz);
    let lock = 0;
    if (this.grid) {
      let settled = 0;
      const limit = this.grid.maxAbs * this.grid.maxAbs * 0.18;
      for (let i = 0; i < GRAIN_COUNT; i++) {
        const sample = sampleEnergy(this.grid, this.grainPos[i * 3] / 1.15, this.grainPos[i * 3 + 2] / 1.15);
        if (sample.energy < limit) settled++;
      }
      lock = settled / GRAIN_COUNT;
    }
    const contrast = this.grid ? fieldContrast(this.grid) : 0;
    const viewLine = this.view === "4d" ? "4D · time is the depth axis" : this.view;
    this.metrics.textContent = [
      `${note.name}  ${this.hz.toFixed(1)} Hz  ${note.cents >= 0 ? "+" : ""}${note.cents}¢`,
      top ? `Mode (${top.m},${top.n})  ${top.freq.toFixed(1)} Hz` : "No mode",
      top ? `Detune ${(this.hz - top.freq).toFixed(1)} Hz` : "",
      `Contrast ${contrast.toFixed(3)}`,
      `Sand on nodes ${(lock * 100).toFixed(0)}%`,
      `Speaker drive ${(this.level * 100).toFixed(0)}%`,
      `Excursion ${(this.level * this.volume * 4.5).toFixed(2)} mm`,
      `View ${viewLine}`,
      this.playing ? "Sound is moving the plate" : "Silent — play a note to drive the sand",
      "",
      this.sweep ? this.peakLines() : "Sweep to rank resonant pitches.",
    ]
      .filter(Boolean)
      .join("\n");
    this.drawSpark();
  }

  private peakLines(): string {
    if (!this.sweep) return "";
    const ranked = [...this.sweep].sort((a, b) => b.contrast - a.contrast).slice(0, 4);
    return ["Peaks", ...ranked.map((p) => `${p.hz.toFixed(0)} Hz  (${p.mode})  ${p.contrast.toFixed(2)}`)].join("\n");
  }

  private drawSpark(): void {
    const ctx = this.spark.getContext("2d");
    if (!ctx) return;
    const w = this.spark.width;
    const h = this.spark.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050814";
    ctx.fillRect(0, 0, w, h);
    const series = this.sweep;
    if (!series || series.length < 2) {
      ctx.fillStyle = "#6c81a6";
      ctx.font = "12px monospace";
      ctx.fillText("Contrast vs Hz", 12, 28);
      return;
    }
    const max = Math.max(...series.map((p) => p.contrast), 0.01);
    ctx.beginPath();
    series.forEach((p, i) => {
      const x = (i / (series.length - 1)) * (w - 16) + 8;
      const y = h - 12 - (p.contrast / max) * (h - 24);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  private runSweep(button: HTMLButtonElement): void {
    button.disabled = true;
    button.textContent = "Sweeping";
    window.setTimeout(() => {
      this.sweep = sweepContrast(40, 900, 48, this.wave, this.plate);
      button.disabled = false;
      button.textContent = "Sweep";
      this.paintBench();
    }, 30);
  }

  private toggleTone(): void {
    if (this.playing) this.stopTone();
    else this.startTone();
  }

  private startTone(): void {
    const audio = this.audio ?? new AudioContext();
    this.audio = audio;
    void audio.resume();
    this.osc?.stop();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = this.wave === "saw" ? "sawtooth" : this.wave;
    osc.frequency.value = this.hz;
    gain.gain.value = 0;
    osc.connect(gain);
    const analyser = this.analyser ?? audio.createAnalyser();
    analyser.fftSize = 2048;
    this.waveBuf = new Uint8Array(analyser.fftSize);
    gain.connect(analyser).connect(audio.destination);
    osc.start();
    this.osc = osc;
    this.gain = gain;
    this.analyser = analyser;
    this.playing = true;
    this.playBtn.textContent = "Stop sound";
    this.pushAudio();
    this.markKey();
  }

  private stopTone(): void {
    this.playing = false;
    try {
      this.osc?.stop();
    } catch {
      /* already stopped */
    }
    this.osc = null;
    this.level = 0;
    if (this.playBtn) this.playBtn.textContent = "Play sound";
    this.markKey();
  }

  private pushAudio(): void {
    if (!this.audio || !this.osc || !this.gain || !this.playing) return;
    const now = this.audio.currentTime;
    this.osc.frequency.setTargetAtTime(this.hz, now, 0.03);
    this.osc.type = this.wave === "saw" ? "sawtooth" : this.wave;
    const loud = (this.wave === "sine" ? 0.16 : 0.07) * this.volume;
    this.gain.gain.setTargetAtTime(loud, now, 0.04);
  }

  private buildKeys(): void {
    const black = new Set([1, 3, 6, 8, 10]);
    for (let midi = 48; midi <= 72; midi++) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = black.has(midi % 12) ? "cym-key cym-key-black" : "cym-key";
      button.textContent = noteOf(hzFromMidi(midi)).name;
      button.addEventListener("click", () => this.playNote(midi));
      this.keyRow.append(button);
    }
  }

  private playNote(midi: number): void {
    this.hz = hzFromMidi(midi);
    this.syncSliders(true);
    this.retune();
    if (!this.playing) this.startTone();
    else this.pushAudio();
    this.markKey();
  }

  private markKey(): void {
    const midi = this.playing ? noteOf(this.hz).midi : -1;
    this.keyRow.querySelectorAll("button").forEach((button, index) => {
      button.classList.toggle("is-on", index + 48 === midi);
    });
  }

  private sampleSound(dt: number): void {
    let target = 0;
    if (this.playing && this.volume > 0.001 && this.analyser) {
      this.analyser.getByteTimeDomainData(this.waveBuf);
      let sum = 0;
      for (let i = 0; i < this.waveBuf.length; i++) {
        const sample = (this.waveBuf[i] - 128) / 128;
        sum += sample * sample;
      }
      const measured = Math.min(1, Math.sqrt(sum / this.waveBuf.length) * 4.2);
      target = measured > 0.03 ? measured : this.volume;
    }
    this.level += (target - this.level) * Math.min(1, dt * 8);
    const rate = this.playing ? Math.min(7, 1.1 + this.hz / 200) : 0.35;
    this.pulse += dt * rate * Math.PI * 2;
  }

  private drawScope(): void {
    const ctx = this.scope.getContext("2d");
    if (!ctx) return;
    const w = this.scope.width;
    const h = this.scope.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050814";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = this.playing ? "#f3c96c" : "#355671";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const data = this.waveBuf;
    const n = Math.max(1, data.length);
    for (let i = 0; i < w; i++) {
      const sample = data.length ? (data[Math.floor((i / w) * (n - 1))] - 128) / 128 : 0;
      const y = h / 2 - sample * (h * 0.42) * (this.playing ? 1 : 0);
      if (i) ctx.lineTo(i, y);
      else ctx.moveTo(i, y);
    }
    ctx.stroke();
  }

  private mapKey(event: KeyboardEvent): string {
    const arrows: Record<string, string> = {
      ArrowUp: "w",
      ArrowDown: "s",
      ArrowLeft: "a",
      ArrowRight: "d",
    };
    if (arrows[event.code]) return arrows[event.code];
    return event.key.toLowerCase();
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.key === "Escape") {
      this.close();
      return;
    }
    const tones: Record<string, number> = { z: 60, x: 62, c: 64, v: 65, b: 67, n: 69, m: 71, ",": 72 };
    const key = this.mapKey(event);
    if (tones[key] && !event.repeat) {
      event.preventDefault();
      this.playNote(tones[key]);
      return;
    }
    if ("wasdqe".includes(key) && key.length === 1) {
      event.preventDefault();
      event.stopPropagation();
      this.keys.add(key);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(this.mapKey(event));
  };

  private clearKeys = (): void => {
    this.keys.clear();
    this.qaKeys = null;
  };
}
