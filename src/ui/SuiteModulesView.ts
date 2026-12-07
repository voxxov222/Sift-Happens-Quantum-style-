import { QuantumSimulator, SingleGateName } from '../quantum/Simulator';
import {
  computeCHSHExperiment,
  computeInterferometerState,
  runShorPeriodFinding,
} from '../quantum/SuiteEngines';
import { QuantumUniverseScene } from '../scene/QuantumUniverseScene';

export type SwitchToUniverseFn = (qScript?: string, opts?: { wave?: boolean; doubleSlit?: boolean }) => void;

export class SuiteModulesController {
  private readonly scene: QuantumUniverseScene;
  private readonly openUniverse: SwitchToUniverseFn;

  // Bell Arena state
  private aliceA1 = 0;
  private aliceA2 = Math.PI / 2;
  private bobB1 = Math.PI / 4;
  private bobB2 = (3 * Math.PI) / 4;
  private bellVisibility = 1.0;
  private bellRaceRunning = false;
  private bellRaceRounds = 0;
  private bellRaceQuantumWins = 0;
  private bellRaceTimer: number | null = null;

  // Single-Qubit Lab state
  private readonly labSim = new QuantumSimulator(2);
  private labBellMode = false;
  private labRotAngle = Math.PI / 2;
  private labShots = 1024;
  private labCounts: Record<string, number> | null = null;
  private labHistory: string[] = [];

  // Quantum Timelines state
  private tlDeltaPhi = 0.0;
  private tlDistinguishability = 0.0;
  private tlSplitRatio = 0.5;
  private tlPinnedForks: Array<{ label: string; phi: number; d: number; pD0: number; v: number }> = [
    { label: 'Constructive Lock (0 rad)', phi: 0, d: 0, pD0: 1, v: 1 },
    { label: 'Destructive Null (π rad)', phi: Math.PI, d: 0, pD0: 0, v: 1 },
    { label: 'Which-Way Marked (D=1)', phi: 0, d: 1, pD0: 0.5, v: 0 },
  ];

  // Shor's Algorithm Lock Lab state
  private shorInput = '15';
  private shorBase = 7;

  // Studio Builder state
  private studioSweepTimer: number | null = null;
  private studioSweepActive = false;

  constructor(scene: QuantumUniverseScene, openUniverse: SwitchToUniverseFn) {
    this.scene = scene;
    this.openUniverse = openUniverse;
  }

  public dispose(): void {
    if (this.bellRaceTimer !== null) {
      window.clearInterval(this.bellRaceTimer);
      this.bellRaceTimer = null;
    }
    if (this.studioSweepTimer !== null) {
      window.clearInterval(this.studioSweepTimer);
      this.studioSweepTimer = null;
    }
  }

  // --- 1. Higher Mind Quantum Studio (3D Lab Builder Toolbar Overlay) ---
  public renderStudioOverlay(container: HTMLElement): void {
    container.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'studio-builder-panel';
    bar.setAttribute('aria-label', 'Quantum Studio 3D Lab Builder');

    const envRow = document.createElement('div');
    envRow.className = 'studio-builder-group';
    envRow.innerHTML = '<span class="studio-lbl">Skybox / World</span>';
    const envs: Array<{ id: 'entanglement_lab' | 'tesseract_core' | 'singularity' | 'multiverse_grid'; label: string }> = [
      { id: 'entanglement_lab', label: 'Entanglement Lab' },
      { id: 'tesseract_core', label: 'Tesseract 4D' },
      { id: 'singularity', label: 'Singularity Core' },
      { id: 'multiverse_grid', label: 'Multiverse Grid' },
    ];
    for (const e of envs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-gate';
      b.textContent = e.label;
      b.addEventListener('click', () => this.scene.loadEnvironment(e.id));
      envRow.appendChild(b);
    }

    const qRow = document.createElement('div');
    qRow.className = 'studio-builder-group';
    qRow.innerHTML = '<span class="studio-lbl">Instruments</span>';

    const bellBtn = document.createElement('button');
    bellBtn.type = 'button';
    bellBtn.className = 'btn btn-gate';
    bellBtn.textContent = 'Wire Bell Pair';
    bellBtn.addEventListener('click', () => this.scene.createBellPair(0, 1));

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'btn btn-gate';
    pinBtn.textContent = 'Toggle Pin Placement';
    pinBtn.addEventListener('click', () => {
      const snap = this.scene.getSnapshot();
      this.scene.setPinPlacementMode(!snap.pinPlacementMode);
      pinBtn.classList.toggle('btn-active', !snap.pinPlacementMode);
    });

    const sweepBtn = document.createElement('button');
    sweepBtn.type = 'button';
    sweepBtn.className = `btn btn-gate${this.studioSweepActive ? ' btn-active' : ' btn-primary'}`;
    sweepBtn.textContent = this.studioSweepActive ? 'Stop Phase Sweep' : 'Run Phase Sweep Agent';
    sweepBtn.addEventListener('click', () => {
      this.studioSweepActive = !this.studioSweepActive;
      if (this.studioSweepActive) {
        let step = 0;
        this.scene.runCommandScript('RESET; H q0; CNOT q0,q1');
        this.scene.setWaveFieldEnabled(true);
        this.studioSweepTimer = window.setInterval(() => {
          step++;
          const theta = Math.PI / 2 + 0.35 * Math.sin(step * 0.25);
          const phi = (step * 0.28) % (Math.PI * 2);
          this.scene.simulator.setQubitStateAngles(0, theta, phi, false);
          this.scene.syncVisualsFromSimulator();
          this.scene.notifyListeners(false);
        }, 120);
      } else if (this.studioSweepTimer !== null) {
        window.clearInterval(this.studioSweepTimer);
        this.studioSweepTimer = null;
      }
      this.renderStudioOverlay(container);
    });

    const fullBtn = document.createElement('button');
    fullBtn.type = 'button';
    fullBtn.className = 'btn btn-gate';
    fullBtn.textContent = 'Open Full Inspector';
    fullBtn.addEventListener('click', () => this.openUniverse());

    qRow.append(bellBtn, pinBtn, sweepBtn, fullBtn);
    bar.append(envRow, qRow);
    container.appendChild(bar);
  }

  // --- 2. The Bell Arena ---
  public renderBellArena(container: HTMLElement): void {
    container.innerHTML = '';
    const res = computeCHSHExperiment(
      this.aliceA1,
      this.aliceA2,
      this.bobB1,
      this.bobB2,
      this.bellVisibility
    );

    const wrap = document.createElement('div');
    wrap.className = 'module-workspace';

    // Header
    const head = document.createElement('div');
    head.className = 'module-header';
    head.innerHTML = `
      <div>
        <div class="readme-kicker">MODULE 02 · QUANTUM NON-LOCALITY &amp; CHSH INEQUALITY</div>
        <h2>The Bell Arena</h2>
        <p>Compare entangled Alice &amp; Bob Bloch measurement correlations against a classical Linear ML hidden-variable adversary.</p>
      </div>
      <div class="module-head-actions">
        <button type="button" class="btn btn-primary" id="bell-sync-3d">Load Bell Pair in 3D Universe</button>
        <button type="button" class="btn" id="bell-optimal-btn">Set Tsirelson Optimal Angles</button>
      </div>
    `;

    // Main 2-column grid
    const grid = document.createElement('div');
    grid.className = 'module-grid-2';

    // Left: Controls + CHSH Meter + Race Mode
    const leftCol = document.createElement('section');
    leftCol.className = 'module-panel';

    const pctQuantum = Math.min(100, (res.chshQuantum / 2.8284) * 100);
    const pctClassic = Math.min(100, (res.chshLinearML / 2.8284) * 100);

    leftCol.innerHTML = `
      <h3>CHSH Inequality Meter</h3>
      <div class="module-kpi-row">
        <div class="metric-cell">
          <span class="metric-label">QUANTUM S-VALUE</span>
          <span class="metric-value" style="color:${res.bellViolated ? 'var(--accent-emerald)' : 'var(--accent-amber)'}">${res.chshQuantum.toFixed(4)}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">LINEAR ML BOUND</span>
          <span class="metric-value">${res.chshLinearML.toFixed(4)}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">BELL STATUS</span>
          <span class="metric-value" style="color:${res.bellViolated ? 'var(--accent-cyan)' : 'var(--accent-rose)'}">${res.bellViolated ? 'VIOLATED (S > 2)' : 'CLASSICAL (S ≤ 2)'}</span>
        </div>
      </div>

      <div class="chsh-bars">
        <div class="chsh-bar-row">
          <span>Quantum Entangled (Tsirelson 2√2 = 2.828)</span>
          <div class="chsh-track">
            <div class="chsh-fill quantum" style="width:${pctQuantum.toFixed(1)}%"></div>
            <div class="chsh-bound-line" style="left:${((2 / 2.8284) * 100).toFixed(1)}%" title="Classical Limit S = 2.0"></div>
          </div>
        </div>
        <div class="chsh-bar-row">
          <span>Linear ML Adversary (Classical Limit 2.000)</span>
          <div class="chsh-track">
            <div class="chsh-fill classic" style="width:${pctClassic.toFixed(1)}%"></div>
            <div class="chsh-bound-line" style="left:${((2 / 2.8284) * 100).toFixed(1)}%"></div>
          </div>
        </div>
      </div>

      <div class="module-sliders" id="bell-sliders"></div>

      <div class="module-race-box">
        <div class="module-race-head">
          <strong>Adversary Race Mode</strong>
          <span class="mono-val">Rounds: ${this.bellRaceRounds} · Quantum Wins: ${this.bellRaceQuantumWins}</span>
        </div>
        <div class="row-gap">
          <button type="button" class="btn btn-primary" id="bell-race-toggle">${this.bellRaceRunning ? 'Pause Race' : 'Start Race Simulation'}</button>
          <button type="button" class="btn" id="bell-race-reset">Reset Tally</button>
        </div>
      </div>
    `;

    const slidersEl = leftCol.querySelector<HTMLElement>('#bell-sliders')!;
    const sliderDefs: Array<{ label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }> = [
      {
        label: `Alice Basis a₁ (${((this.aliceA1 * 180) / Math.PI).toFixed(0)}°)`,
        value: this.aliceA1,
        min: 0,
        max: Math.PI * 2,
        step: 0.02,
        onChange: (v) => (this.aliceA1 = v),
      },
      {
        label: `Alice Basis a₂ (${((this.aliceA2 * 180) / Math.PI).toFixed(0)}°)`,
        value: this.aliceA2,
        min: 0,
        max: Math.PI * 2,
        step: 0.02,
        onChange: (v) => (this.aliceA2 = v),
      },
      {
        label: `Bob Basis b₁ (${((this.bobB1 * 180) / Math.PI).toFixed(0)}°)`,
        value: this.bobB1,
        min: 0,
        max: Math.PI * 2,
        step: 0.02,
        onChange: (v) => (this.bobB1 = v),
      },
      {
        label: `Bob Basis b₂ (${((this.bobB2 * 180) / Math.PI).toFixed(0)}°)`,
        value: this.bobB2,
        min: 0,
        max: Math.PI * 2,
        step: 0.02,
        onChange: (v) => (this.bobB2 = v),
      },
      {
        label: `Channel Visibility (${Math.round(this.bellVisibility * 100)}%)`,
        value: this.bellVisibility,
        min: 0,
        max: 1,
        step: 0.02,
        onChange: (v) => (this.bellVisibility = v),
      },
    ];

    for (const def of sliderDefs) {
      const fg = document.createElement('label');
      fg.className = 'field-group';
      fg.innerHTML = `<span class="field-label"><span>${def.label}</span></span>`;
      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'range-input';
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step);
      input.value = String(def.value);
      input.addEventListener('input', () => {
        def.onChange(Number(input.value));
        this.renderBellArena(container);
      });
      fg.appendChild(input);
      slidersEl.appendChild(fg);
    }

    // Right: Correlator Matrix + 16x16 Collision / Correlation Matrix
    const rightCol = document.createElement('section');
    rightCol.className = 'module-panel';
    rightCol.innerHTML = `
      <h3>16×16 Phase Correlation &amp; Collision Matrix</h3>
      <p class="muted-note">Pairwise joint coincidence heatmap P(A=B | θ_A, θ_B) across 256 basis combinations.</p>
      <div class="matrix-16" id="bell-matrix-grid"></div>
      <div class="module-kpi-row" style="margin-top:12px;">
        <div class="metric-cell"><span class="metric-label">E(a₁,b₁)</span><span class="metric-value">${res.correlators.ab.toFixed(3)}</span></div>
        <div class="metric-cell"><span class="metric-label">E(a₁,b₂)</span><span class="metric-value">${res.correlators.abPrime.toFixed(3)}</span></div>
        <div class="metric-cell"><span class="metric-label">E(a₂,b₁)</span><span class="metric-value">${res.correlators.aPrimeB.toFixed(3)}</span></div>
        <div class="metric-cell"><span class="metric-label">E(a₂,b₂)</span><span class="metric-value">${res.correlators.aPrimeBPrime.toFixed(3)}</span></div>
      </div>
    `;

    const matrixEl = rightCol.querySelector<HTMLElement>('#bell-matrix-grid')!;
    res.matrix16x16.forEach((val, idx) => {
      const cell = document.createElement('div');
      cell.className = 'matrix-cell';
      const hue = val > 0.5 ? 188 : 345;
      const alpha = (0.14 + Math.abs(val - 0.5) * 1.65).toFixed(2);
      cell.style.background = `hsla(${hue}, 85%, 52%, ${alpha})`;
      cell.title = `Cell (${Math.floor(idx / 16)}, ${idx % 16}): P=${(val * 100).toFixed(1)}%`;
      matrixEl.appendChild(cell);
    });

    grid.append(leftCol, rightCol);
    wrap.append(head, grid);
    container.appendChild(wrap);

    head.querySelector('#bell-sync-3d')?.addEventListener('click', () => {
      this.openUniverse('RESET; H q0; CNOT q0,q1', { wave: true });
    });
    head.querySelector('#bell-optimal-btn')?.addEventListener('click', () => {
      this.aliceA1 = 0;
      this.aliceA2 = Math.PI / 2;
      this.bobB1 = Math.PI / 4;
      this.bobB2 = (3 * Math.PI) / 4;
      this.bellVisibility = 1.0;
      this.renderBellArena(container);
    });
    leftCol.querySelector('#bell-race-toggle')?.addEventListener('click', () => {
      this.bellRaceRunning = !this.bellRaceRunning;
      if (this.bellRaceRunning) {
        this.bellRaceTimer = window.setInterval(() => {
          this.bellRaceRounds += 100;
          const r = computeCHSHExperiment(
            this.aliceA1,
            this.aliceA2,
            this.bobB1,
            this.bobB2,
            this.bellVisibility
          );
          if (r.chshQuantum > r.chshLinearML) {
            this.bellRaceQuantumWins += 100;
          }
          if (container.isConnected) {
            this.renderBellArena(container);
          }
        }, 400);
      } else if (this.bellRaceTimer !== null) {
        window.clearInterval(this.bellRaceTimer);
        this.bellRaceTimer = null;
      }
      this.renderBellArena(container);
    });
    leftCol.querySelector('#bell-race-reset')?.addEventListener('click', () => {
      this.bellRaceRounds = 0;
      this.bellRaceQuantumWins = 0;
      this.renderBellArena(container);
    });
  }

  // --- 3. Single-Qubit Quantum Lab ---
  public renderSingleQubitLab(container: HTMLElement): void {
    container.innerHTML = '';
    const q0 = this.labSim.getReducedState(0);
    const probs = this.labSim.getProbabilities();

    // Build 2x2 reduced density matrix rho_0 from Bloch coordinates
    const rho00 = (1 + q0.rz) * 0.5;
    const rho11 = (1 - q0.rz) * 0.5;
    const rho01Re = q0.rx * 0.5;
    const rho01Im = -q0.ry * 0.5;

    const wrap = document.createElement('div');
    wrap.className = 'module-workspace';

    const head = document.createElement('div');
    head.className = 'module-header';
    head.innerHTML = `
      <div>
        <div class="readme-kicker">MODULE 03 · BLOCH CIRCUITS, PHASE WHEEL &amp; DENSITY MATRIX</div>
        <h2>Single-Qubit Quantum Lab</h2>
        <p>Step through unitary gates, observe equatorial phase wheels, sample 1024-shot histograms, and inspect the 2×2 density matrix heatmap.</p>
      </div>
      <div class="module-head-actions">
        <button type="button" class="btn btn-primary" id="lab-sync-3d">Open Circuit in 3D Universe</button>
        <button type="button" class="btn" id="lab-bell-toggle">${this.labBellMode ? 'Disable Bell Pair Mode' : 'Enable Bell Pair Mode'}</button>
        <button type="button" class="btn" id="lab-reset">Reset |0⟩</button>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'module-grid-2';

    // Left: Gate Circuit Controls + Phase Wheel SVG
    const leftCol = document.createElement('section');
    leftCol.className = 'module-panel';
    leftCol.innerHTML = `
      <h3>Unitary Gate Deck</h3>
      <div class="lab-gate-grid" id="lab-gates"></div>
      <div class="lab-wheel-row">
        <div>
          <h3>Equatorial Phase Wheel &amp; Bloch Vector</h3>
          <div class="module-kpi-row">
            <div class="metric-cell"><span class="metric-label">POLAR θ</span><span class="metric-value">${((q0.theta * 180) / Math.PI).toFixed(1)}°</span></div>
            <div class="metric-cell"><span class="metric-label">AZIMUTH φ</span><span class="metric-value">${((q0.phi * 180) / Math.PI).toFixed(1)}°</span></div>
            <div class="metric-cell"><span class="metric-label">PURITY |r|</span><span class="metric-value">${q0.length.toFixed(3)}</span></div>
            <div class="metric-cell"><span class="metric-label">S(ρ₀)</span><span class="metric-value">${q0.entropy.toFixed(3)}</span></div>
          </div>
        </div>
        <svg class="phase-wheel-svg" viewBox="0 0 120 120" aria-label="Qubit Phase Wheel">
          <circle cx="60" cy="60" r="46" fill="rgba(15,23,42,0.7)" stroke="rgba(56,189,248,0.3)" stroke-width="1.5"/>
          <line x1="14" y1="60" x2="106" y2="60" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,3"/>
          <line x1="60" y1="14" x2="60" y2="106" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,3"/>
          <line x1="60" y1="60" x2="${(60 + q0.rx * 44).toFixed(1)}" y2="${(60 - q0.ry * 44).toFixed(1)}" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>
          <circle cx="${(60 + q0.rx * 44).toFixed(1)}" cy="${(60 - q0.ry * 44).toFixed(1)}" r="5" fill="#22d3ee"/>
          <text x="108" y="63" fill="#9fb2d4" font-size="9">+X</text>
          <text x="56" y="11" fill="#9fb2d4" font-size="9">+Y</text>
        </svg>
      </div>
      <div class="terminal-console">${this.labHistory.length > 0 ? this.labHistory.join(' ; ') : 'State initialized to |00⟩'}</div>
    `;

    const gateRow = leftCol.querySelector<HTMLElement>('#lab-gates')!;
    const gates: SingleGateName[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'Rx', 'Ry', 'Rz'];
    for (const g of gates) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-gate';
      b.textContent = g;
      b.addEventListener('click', () => {
        this.labSim.applySingleGate(0, g, this.labRotAngle);
        this.labHistory.push(g === 'Rx' || g === 'Ry' || g === 'Rz' ? `${g}(${this.labRotAngle.toFixed(2)}) q0` : `${g} q0`);
        this.labCounts = null;
        this.renderSingleQubitLab(container);
      });
      gateRow.appendChild(b);
    }

    // Right: Shot Histogram + 2x2 Density Matrix Heatmap
    const rightCol = document.createElement('section');
    rightCol.className = 'module-panel';

    const p00 = probs[0];
    const p01 = probs[1];
    const p10 = probs[2];
    const p11 = probs[3];

    rightCol.innerHTML = `
      <div class="section-header">
        <h3>Shot Histogram (${this.labShots} shots)</h3>
        <button type="button" class="btn btn-primary" id="lab-sample-shots">Sample ${this.labShots} Shots</button>
      </div>
      <div class="hist-list" style="margin-top:8px;">
        ${[
          { label: '|00⟩', p: p00, c: this.labCounts?.['00'] },
          { label: '|01⟩', p: p01, c: this.labCounts?.['01'] },
          { label: '|10⟩', p: p10, c: this.labCounts?.['10'] },
          { label: '|11⟩', p: p11, c: this.labCounts?.['11'] },
        ]
          .map((row) => {
            const pct = this.labCounts ? ((row.c ?? 0) / this.labShots) * 100 : row.p * 100;
            const labelRight = this.labCounts ? `${row.c ?? 0}` : `${pct.toFixed(1)}%`;
            return `<div class="hist-row"><span>${row.label}</span><div class="hist-track"><div class="hist-fill" style="width:${pct.toFixed(1)}%"></div></div><span>${labelRight}</span></div>`;
          })
          .join('')}
      </div>

      <h3 style="margin-top:16px;">2×2 Reduced Density Matrix ρ₀ Heatmap</h3>
      <div class="density-grid">
        <div class="density-cell" style="background:rgba(34,211,238,${(0.1 + rho00 * 0.65).toFixed(2)})">
          <span>ρ₀₀</span>
          <strong>${rho00.toFixed(3)}</strong>
        </div>
        <div class="density-cell" style="background:rgba(16,185,129,${(0.1 + Math.hypot(rho01Re, rho01Im) * 0.9).toFixed(2)})">
          <span>ρ₀₁</span>
          <strong>${rho01Re.toFixed(2)}${rho01Im >= 0 ? '+' : ''}${rho01Im.toFixed(2)}i</strong>
        </div>
        <div class="density-cell" style="background:rgba(16,185,129,${(0.1 + Math.hypot(rho01Re, rho01Im) * 0.9).toFixed(2)})">
          <span>ρ₁₀</span>
          <strong>${rho01Re.toFixed(2)}${-rho01Im >= 0 ? '+' : ''}${(-rho01Im).toFixed(2)}i</strong>
        </div>
        <div class="density-cell" style="background:rgba(244,63,94,${(0.1 + rho11 * 0.65).toFixed(2)})">
          <span>ρ₁₁</span>
          <strong>${rho11.toFixed(3)}</strong>
        </div>
      </div>
    `;

    grid.append(leftCol, rightCol);
    wrap.append(head, grid);
    container.appendChild(wrap);

    head.querySelector('#lab-reset')?.addEventListener('click', () => {
      this.labSim.reset();
      this.labBellMode = false;
      this.labCounts = null;
      this.labHistory = [];
      this.renderSingleQubitLab(container);
    });
    head.querySelector('#lab-bell-toggle')?.addEventListener('click', () => {
      this.labBellMode = !this.labBellMode;
      this.labSim.reset();
      this.labHistory = [];
      if (this.labBellMode) {
        this.labSim.applySingleGate(0, 'H');
        this.labSim.applyCNOT(0, 1);
        this.labHistory = ['H q0', 'CNOT q0,q1'];
      }
      this.labCounts = null;
      this.renderSingleQubitLab(container);
    });
    head.querySelector('#lab-sync-3d')?.addEventListener('click', () => {
      const script = this.labHistory.length > 0 ? `RESET; ${this.labHistory.join('; ')}` : 'RESET';
      this.openUniverse(script, { wave: true });
    });
    rightCol.querySelector('#lab-sample-shots')?.addEventListener('click', () => {
      const counts: Record<string, number> = { '00': 0, '01': 0, '10': 0, '11': 0 };
      const labels = ['00', '01', '10', '11'];
      for (let i = 0; i < this.labShots; i++) {
        let r = Math.random();
        let chosen = 3;
        for (let k = 0; k < 4; k++) {
          r -= probs[k];
          if (r <= 0) {
            chosen = k;
            break;
          }
        }
        counts[labels[chosen]] += 1;
      }
      this.labCounts = counts;
      this.renderSingleQubitLab(container);
    });
  }

  // --- 4. Quantum Timelines ---
  public renderTimelines(container: HTMLElement): void {
    container.innerHTML = '';
    const res = computeInterferometerState(
      this.tlDeltaPhi,
      this.tlDistinguishability,
      this.tlSplitRatio
    );

    const wrap = document.createElement('div');
    wrap.className = 'module-workspace';

    const head = document.createElement('div');
    head.className = 'module-header';
    head.innerHTML = `
      <div>
        <div class="readme-kicker">MODULE 04 · INTERFEROMETRY &amp; COMPLEMENTARITY</div>
        <h2>Quantum Timelines</h2>
        <p>Four-station Mach-Zehnder interferometer: balance relative path phase Δφ, path distinguishability D, phasor superposition, and forked future states.</p>
      </div>
      <div class="module-head-actions">
        <button type="button" class="btn btn-primary" id="tl-sync-3d">Sync to 3D Double-Slit</button>
        <button type="button" class="btn" id="tl-pin-fork">Pin &amp; Fork Current Future</button>
      </div>
    `;

    // 4-Station Pipeline Bar
    const stations = document.createElement('div');
    stations.className = 'timeline-stations';
    stations.innerHTML = `
      <div class="station-box"><span>01 · SOURCE</span><strong>Photon |0⟩</strong></div>
      <div class="station-arrow">→</div>
      <div class="station-box"><span>02 · BEAM SPLITTER 1</span><strong>Split ${(this.tlSplitRatio * 100).toFixed(0)}/${((1 - this.tlSplitRatio) * 100).toFixed(0)}</strong></div>
      <div class="station-arrow">→</div>
      <div class="station-box"><span>03 · PATH RECORD</span><strong>D=${res.distinguishability.toFixed(2)} · V=${res.visibility.toFixed(2)}</strong></div>
      <div class="station-arrow">→</div>
      <div class="station-box"><span>04 · DETECTORS</span><strong>D₀ ${(res.probD0 * 100).toFixed(1)}% / D₁ ${(res.probD1 * 100).toFixed(1)}%</strong></div>
    `;

    const grid = document.createElement('div');
    grid.className = 'module-grid-2';

    // Left: Phase Steering + Quantum Eraser Sliders + Pin & Fork List
    const leftCol = document.createElement('section');
    leftCol.className = 'module-panel';
    leftCol.innerHTML = `
      <h3>Phase Steering &amp; Path Record Control</h3>
      <div class="module-sliders" id="tl-sliders"></div>
      <h3 style="margin-top:16px;">Pinned Futures (Compare Branches)</h3>
      <div class="stack-gap" id="tl-forks"></div>
    `;

    const slidersEl = leftCol.querySelector<HTMLElement>('#tl-sliders')!;
    const tlDefs = [
      {
        label: `Relative Phase Δφ (${((this.tlDeltaPhi * 180) / Math.PI).toFixed(0)}°)`,
        min: 0,
        max: Math.PI * 2,
        step: 0.05,
        value: this.tlDeltaPhi,
        onChange: (v: number) => (this.tlDeltaPhi = v),
      },
      {
        label: `Path Distinguishability D (${Math.round(this.tlDistinguishability * 100)}%)`,
        min: 0,
        max: 1,
        step: 0.02,
        value: this.tlDistinguishability,
        onChange: (v: number) => (this.tlDistinguishability = v),
      },
      {
        label: `Beam Splitter Ratio (${Math.round(this.tlSplitRatio * 100)}%)`,
        min: 0.1,
        max: 0.9,
        step: 0.05,
        value: this.tlSplitRatio,
        onChange: (v: number) => (this.tlSplitRatio = v),
      },
    ];
    for (const def of tlDefs) {
      const fg = document.createElement('label');
      fg.className = 'field-group';
      fg.innerHTML = `<span class="field-label"><span>${def.label}</span></span>`;
      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'range-input';
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step);
      input.value = String(def.value);
      input.addEventListener('input', () => {
        def.onChange(Number(input.value));
        this.renderTimelines(container);
      });
      fg.appendChild(input);
      slidersEl.appendChild(fg);
    }

    const forksEl = leftCol.querySelector<HTMLElement>('#tl-forks')!;
    for (const f of this.tlPinnedForks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.style.justifyContent = 'space-between';
      btn.innerHTML = `<span>${f.label}</span><span class="mono-val">D₀ ${(f.pD0 * 100).toFixed(0)}% · V=${f.v.toFixed(2)}</span>`;
      btn.addEventListener('click', () => {
        this.tlDeltaPhi = f.phi;
        this.tlDistinguishability = f.d;
        this.renderTimelines(container);
      });
      forksEl.appendChild(btn);
    }

    // Right: Phasor Sum SVG + 64-point Fringe Pattern SVG
    const rightCol = document.createElement('section');
    rightCol.className = 'module-panel';

    const ax = 60 + res.phasorA.re * 35;
    const ay = 60 - res.phasorA.im * 35;
    const bx = ax + res.phasorB.re * 35 * res.visibility;
    const by = ay - res.phasorB.im * 35 * res.visibility;

    const fringePoints = res.fringeProfile
      .map((v, i) => `${((i / 63) * 320).toFixed(1)},${(100 - v * 86).toFixed(1)}`)
      .join(' ');

    rightCol.innerHTML = `
      <h3>Phasor Sum &amp; Screen Interference Pattern</h3>
      <div class="tl-viz-grid">
        <svg class="phase-wheel-svg" viewBox="0 0 130 120" aria-label="Phasor Sum Diagram">
          <circle cx="60" cy="60" r="46" fill="rgba(15,23,42,0.7)" stroke="rgba(56,189,248,0.25)"/>
          <line x1="60" y1="60" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#22d3ee" stroke-width="2.5"/>
          <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#c084fc" stroke-width="2.5"/>
          <line x1="60" y1="60" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#10b981" stroke-width="2" stroke-dasharray="3,2"/>
          <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="4" fill="#10b981"/>
        </svg>
        <div class="module-kpi-row" style="flex:1;">
          <div class="metric-cell"><span class="metric-label">VISIBILITY V</span><span class="metric-value">${res.visibility.toFixed(3)}</span></div>
          <div class="metric-cell"><span class="metric-label">V² + D²</span><span class="metric-value">${(res.visibility ** 2 + res.distinguishability ** 2).toFixed(3)}</span></div>
          <div class="metric-cell"><span class="metric-label">EXIT P(D₀)</span><span class="metric-value">${(res.probD0 * 100).toFixed(1)}%</span></div>
          <div class="metric-cell"><span class="metric-label">EXIT P(D₁)</span><span class="metric-value">${(res.probD1 * 100).toFixed(1)}%</span></div>
        </div>
      </div>

      <h3 style="margin-top:14px;">Detector Screen Fringe Intensity</h3>
      <svg class="loss-svg" viewBox="0 0 320 110" aria-label="Double-Slit Interference Fringes">
        <polyline fill="none" stroke="#22d3ee" stroke-width="2.2" points="${fringePoints}"/>
      </svg>
    `;

    grid.append(leftCol, rightCol);
    wrap.append(head, stations, grid);
    container.appendChild(wrap);

    head.querySelector('#tl-pin-fork')?.addEventListener('click', () => {
      this.tlPinnedForks.unshift({
        label: `Fork φ=${this.tlDeltaPhi.toFixed(2)} D=${this.tlDistinguishability.toFixed(2)}`,
        phi: this.tlDeltaPhi,
        d: this.tlDistinguishability,
        pD0: res.probD0,
        v: res.visibility,
      });
      if (this.tlPinnedForks.length > 5) this.tlPinnedForks.pop();
      this.renderTimelines(container);
    });
    head.querySelector('#tl-sync-3d')?.addEventListener('click', () => {
      this.openUniverse(`RESET; H q0; Rz(${this.tlDeltaPhi.toFixed(2)}) q0; H q1`, {
        wave: true,
        doubleSlit: true,
      });
    });
  }

  // --- 5. Shor's Algorithm Lock Lab ---
  public renderShorLock(container: HTMLElement): void {
    container.innerHTML = '';
    const res = runShorPeriodFinding(this.shorInput, this.shorBase);

    const wrap = document.createElement('div');
    wrap.className = 'module-workspace';

    const head = document.createElement('div');
    head.className = 'module-header';
    head.innerHTML = `
      <div>
        <div class="readme-kicker">MODULE 05 · QUANTUM ORDER FINDING &amp; FACTORIZATION</div>
        <h2>Shor’s Algorithm Lock Lab</h2>
        <p>Map composite moduli or alphanumeric keys into a 256-bin QFT† period-finding spectrum and extract prime factors via classical GCD.</p>
      </div>
      <div class="module-head-actions">
        <button type="button" class="btn btn-primary" id="shor-sync-3d">Visualize QFT Register in 3D</button>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'module-grid-2';

    const leftCol = document.createElement('section');
    leftCol.className = 'module-panel';
    leftCol.innerHTML = `
      <h3>Modulus &amp; Coprime Base Input</h3>
      <div class="field-group">
        <label class="field-label" for="shor-mod-input">Composite Modulus N or Sequence (e.g. 15, 21, 35, 77, 143)</label>
        <input id="shor-mod-input" class="input" type="text" value="${this.shorInput}" />
      </div>
      <div class="field-group" style="margin-top:8px;">
        <label class="field-label" for="shor-base-input">Coprime Base a</label>
        <input id="shor-base-input" class="input" type="number" min="2" max="99" value="${this.shorBase}" />
      </div>
      <div class="row-gap" style="margin-top:10px;">
        <button type="button" class="btn btn-primary" id="shor-run-btn">Run QFT† Period Search</button>
        ${[15, 21, 35, 77, 143]
          .map((n) => `<button type="button" class="btn btn-gate" data-shor-preset="${n}">N=${n}</button>`)
          .join('')}
      </div>

      <div class="module-kpi-row" style="margin-top:14px;">
        <div class="metric-cell"><span class="metric-label">LOCK STATUS</span><span class="metric-value" style="color:${res.unlocked ? 'var(--accent-emerald)' : 'var(--accent-rose)'}">${res.unlocked ? 'UNLOCKED' : 'LOCKED'}</span></div>
        <div class="metric-cell"><span class="metric-label">MODULUS N</span><span class="metric-value">${res.modulusN}</span></div>
        <div class="metric-cell"><span class="metric-label">ORDER r</span><span class="metric-value">${res.periodR} (a=${res.baseA})</span></div>
        <div class="metric-cell"><span class="metric-label">FACTORS p × q</span><span class="metric-value" style="color:var(--accent-cyan)">${res.factors ? `${res.factors[0]} × ${res.factors[1]}` : '—'}</span></div>
      </div>
      <div class="terminal-console">${res.notes}</div>
    `;

    const rightCol = document.createElement('section');
    rightCol.className = 'module-panel';

    const maxP = Math.max(0.01, ...res.qftBins256);
    const barsSvg = res.qftBins256
      .map((p, idx) => {
        const h = (p / maxP) * 96;
        const x = (idx / 256) * 320;
        const highlight = p > maxP * 0.45 ? '#22d3ee' : 'rgba(56,189,248,0.28)';
        return `<rect x="${x.toFixed(1)}" y="${(102 - h).toFixed(1)}" width="1.2" height="${h.toFixed(1)}" fill="${highlight}"/>`;
      })
      .join('');

    rightCol.innerHTML = `
      <h3>256-Bin Inverse QFT† Period Spectrum</h3>
      <p class="muted-note">Constructive interference peaks appear at y ≈ k · 256 / r.</p>
      <svg class="loss-svg" viewBox="0 0 320 110" aria-label="256-bin QFT Spectrum" style="margin-top:8px;">
        ${barsSvg}
      </svg>
      <h3 style="margin-top:14px;">Dominant Measurement Peaks</h3>
      <div class="stack-gap" style="margin-top:6px;">
        ${res.topPeaks
          .map(
            (pk) =>
              `<div class="metric-cell" style="display:flex;justify-content:space-between;"><span>Bin #${pk.bin}</span><span class="mono-val">${pk.phaseEstimate} · P=${(pk.probability * 100).toFixed(1)}%</span></div>`
          )
          .join('')}
      </div>
    `;

    grid.append(leftCol, rightCol);
    wrap.append(head, grid);
    container.appendChild(wrap);

    const modInput = leftCol.querySelector<HTMLInputElement>('#shor-mod-input')!;
    const baseInput = leftCol.querySelector<HTMLInputElement>('#shor-base-input')!;

    leftCol.querySelector('#shor-run-btn')?.addEventListener('click', () => {
      this.shorInput = modInput.value;
      this.shorBase = Number(baseInput.value) || 2;
      this.renderShorLock(container);
    });
    leftCol.querySelectorAll<HTMLElement>('[data-shor-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shorInput = btn.dataset.shorPreset || '15';
        this.shorBase = 2;
        this.renderShorLock(container);
      });
    });
    head.querySelector('#shor-sync-3d')?.addEventListener('click', () => {
      this.openUniverse('RESET; H q0; H q1; H q2; CNOT q0,q3; S q1; T q2', { wave: true });
    });
  }
}
