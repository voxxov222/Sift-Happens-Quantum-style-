export interface ReadmeLaunchHandlers {
  onOpenModule: (moduleId: string) => void;
  onRunInUniverse: (qScript: string, options?: { enableWave?: boolean; enableFourD?: boolean }) => void;
}

interface GalleryItem {
  src: string;
  figure: string;
  title: string;
  caption: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    src: '/assets/aistudio/Screenshot_20261203_120325_Chrome_25ccd9ec.jpg',
    figure: 'FIG. 01',
    title: 'Wave Interference Layer & Live Quantum Inspector',
    caption:
      'Live Three.js shader interference plane combined with multi-qubit Bloch spheres, basis-state probability controls, and the Quantum Tasks & ML inspector drawer.',
  },
  {
    src: '/assets/aistudio/Screenshot_20261203_133746_Chrome_f2c3a424.jpg',
    figure: 'FIG. 02',
    title: 'Entangled Bloch Field & Universe Cross-Section Plane',
    caption:
      'Multi-qubit 3D register suspended inside the dashed universe boundary ring with constructive/destructive interference fringes and an active amplitude cross-section slice.',
  },
  {
    src: '/assets/aistudio/grok_1796319565041_687762ba.jpg',
    figure: 'FIG. 03',
    title: 'Higher Mind Quantum Studio Apparatus',
    caption:
      'Conceptual studio bench pairing a multi-axis quantum state sphere with harmonic dual-trace wave oscilloscopes and 2D interference amplitude topography.',
  },
  {
    src: '/assets/aistudio/grok_1796319573837_51ff0299.jpg',
    figure: 'FIG. 04',
    title: 'Double-Slit Optical Quantum Interferometer',
    caption:
      'Coherent beam propagation through dual apertures demonstrating wave superposition, phase-dependent interference fringes, and which-way complementarity.',
  },
];

const GATE_ROWS: Array<{ gate: string; matrix: string; action: string; script: string }> = [
  {
    gate: 'X (Pauli-X)',
    matrix: '[[0, 1], [1, 0]]',
    action: 'π rotation around X-axis (quantum bit-flip |0⟩ ↔ |1⟩)',
    script: 'RESET; X q0',
  },
  {
    gate: 'Y (Pauli-Y)',
    matrix: '[[0, -i], [i, 0]]',
    action: 'π rotation around Y-axis (combined bit & phase flip)',
    script: 'RESET; Y q0',
  },
  {
    gate: 'Z (Pauli-Z)',
    matrix: '[[1, 0], [0, -1]]',
    action: 'π rotation around Z-axis (phase flip |1⟩ → −|1⟩)',
    script: 'RESET; H q0; Z q0',
  },
  {
    gate: 'H (Hadamard)',
    matrix: '(1/√2)[[1, 1], [1, -1]]',
    action: 'Creates equal superposition (|0⟩ + |1⟩)/√2 on equator',
    script: 'RESET; H q0; H q1',
  },
  {
    gate: 'S / T Phase',
    matrix: 'diag(1, e^{iπ/2}) / diag(1, e^{iπ/4})',
    action: 'Quarter-turn (π/2) and eighth-turn (π/4) equatorial phase shift',
    script: 'RESET; H q0; S q0; T q1',
  },
  {
    gate: 'CNOT (CX)',
    matrix: '|0⟩⟨0|⊗I + |1⟩⟨1|⊗X',
    action: 'Entangles control & target qubits; shrinks reduced Bloch vectors',
    script: 'RESET; H q0; CNOT q0,q1',
  },
  {
    gate: 'Toffoli (CCX)',
    matrix: 'Controlled-Controlled-NOT',
    action: 'Universal 3-qubit reversible gate flipping target when q0=q1=|1⟩',
    script: 'RESET; X q0; X q1; CCX q0,q1,q2',
  },
];

export function renderReadmeView(container: HTMLElement, handlers: ReadmeLaunchHandlers): void {
  container.innerHTML = '';

  const root = document.createElement('article');
  root.className = 'readme-page';
  root.setAttribute('aria-label', 'Quantum Qubit Universe Documentation and README');

  // 1. Header / Overview Banner
  const hero = document.createElement('header');
  hero.className = 'readme-hero';
  hero.innerHTML = `
    <div class="readme-hero-copy">
      <div class="readme-kicker">TECHNICAL DOCUMENTATION · HIGHER MIND QUANTUM SUITE</div>
      <h1>Quantum Qubit Universe</h1>
      <p>
        A production 3D &amp; WebXR quantum statevector simulation platform built with Three.js and XR Blocks.
        Explore multi-qubit Bloch spheres, live partial-trace entanglement contraction, shader wave interference,
        Bell non-locality, Quantum Key Distribution (QKD), Shor period finding, and step-by-step circuit playback.
      </p>
      <div class="readme-meta-line">
        <span>Exact 2<sup>n</sup> Complex Statevector</span>
        <span aria-hidden="true">·</span>
        <span>2 to 8 Qubits</span>
        <span aria-hidden="true">·</span>
        <span>WebXR Hand &amp; VR/AR Ready</span>
        <span aria-hidden="true">·</span>
        <span>Zero-Mock Quantum Math</span>
      </div>
    </div>
    <div class="readme-hero-actions">
      <button type="button" class="btn btn-primary" data-readme-open="universe">Launch 3D Quantum Universe →</button>
      <button type="button" class="btn" data-readme-open="studio">Open 3D Quantum Studio</button>
      <button type="button" class="btn" data-readme-open="home">Back to Suite Launcher</button>
    </div>
  `;

  // 2. Visual Showcase Gallery using the 4 uploaded workspace images
  const gallerySection = document.createElement('section');
  gallerySection.className = 'readme-section';
  gallerySection.innerHTML = `
    <div class="readme-section-head">
      <h2>Visual Architecture &amp; Optical Apparatus</h2>
      <span class="readme-sub">Platform captures and interferometer optical models</span>
    </div>
    <div class="readme-gallery" id="readme-gallery-grid"></div>
  `;

  const galleryGrid = gallerySection.querySelector<HTMLElement>('#readme-gallery-grid')!;
  for (const item of GALLERY_ITEMS) {
    const figure = document.createElement('figure');
    figure.className = 'readme-figure';

    const mediaBox = document.createElement('div');
    mediaBox.className = 'readme-media-box';

    const img = document.createElement('img');
    img.src = item.src;
    img.alt = `${item.title} — ${item.caption}`;
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';

    const fallback = document.createElement('div');
    fallback.className = 'readme-img-fallback hidden';
    fallback.innerHTML = `
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="1.5" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <ellipse cx="12" cy="12" rx="9" ry="3.5"/>
        <line x1="12" y1="3" x2="12" y2="21"/>
      </svg>
      <span>${item.title}</span>
    `;

    img.addEventListener('error', () => {
      img.classList.add('hidden');
      fallback.classList.remove('hidden');
    });

    mediaBox.append(img, fallback);

    const figcaption = document.createElement('figcaption');
    figcaption.className = 'readme-figcaption';
    figcaption.innerHTML = `
      <div class="readme-fig-meta">${item.figure}</div>
      <h3>${item.title}</h3>
      <p>${item.caption}</p>
    `;

    figure.append(mediaBox, figcaption);
    galleryGrid.appendChild(figure);
  }

  // 3. Suite Module Directory
  const modulesSection = document.createElement('section');
  modulesSection.className = 'readme-section';
  modulesSection.innerHTML = `
    <div class="readme-section-head">
      <h2>Higher Mind Quantum Suite Modules</h2>
      <span class="readme-sub">Select any module below to launch it immediately</span>
    </div>
    <div class="readme-modules-grid">
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 0 · KEY U</div>
        <h3>Quantum Qubit Universe (3D &amp; WebXR)</h3>
        <p>Full floating Bloch field with direct vector dragging, entanglement threads, 4D tesseract overlay, QKD channel, and HUD inspector.</p>
        <button type="button" class="btn btn-primary" data-readme-open="universe">Launch Universe</button>
      </div>
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 1 · KEY 1</div>
        <h3>Higher Mind Quantum Studio</h3>
        <p>Interactive 3D lab builder: configure 2–8 qubits, switch spatial perspectives, place Light-Ray Pins, and run automated phase sweeps.</p>
        <button type="button" class="btn" data-readme-open="studio">Open Studio</button>
      </div>
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 2 · KEY 2</div>
        <h3>The Bell Arena (CHSH &amp; ML)</h3>
        <p>Test Alice &amp; Bob entanglement angles against the CHSH classical bound S ≤ 2.0 vs Tsirelson S = 2.828 and compare against a Linear ML adversary.</p>
        <button type="button" class="btn" data-readme-open="bell">Open Bell Arena</button>
      </div>
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 3 · KEY 3</div>
        <h3>Single-Qubit Quantum Lab</h3>
        <p>Step through Pauli, Hadamard, and rotation gates with an interactive phase wheel, 1024-shot Born histogram, and 2×2 density matrix heatmap.</p>
        <button type="button" class="btn" data-readme-open="lab">Open Qubit Lab</button>
      </div>
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 4 · KEY 4</div>
        <h3>Quantum Timelines (Interferometer)</h3>
        <p>Steer two-path interferometer phase Δφ and Quantum Eraser distinguishability D to observe V² + D² = 1 complementarity in real time.</p>
        <button type="button" class="btn" data-readme-open="timelines">Open Timelines</button>
      </div>
      <div class="readme-mod-card">
        <div class="readme-fig-meta">MODULE 5 · KEY 5</div>
        <h3>Shor's Algorithm Lock Lab</h3>
        <p>Feed composite moduli or alphanumeric keys into a 256-bin inverse QFT period-finding spectrum and extract prime factors via GCD.</p>
        <button type="button" class="btn" data-readme-open="shor">Open Shor Lock</button>
      </div>
    </div>
  `;

  // 4. Mathematical Foundations & Quantum Physics
  const mathSection = document.createElement('section');
  mathSection.className = 'readme-section';
  mathSection.innerHTML = `
    <div class="readme-section-head">
      <h2>Real Quantum Simulation Mathematics</h2>
      <span class="readme-sub">Pure statevector mechanics with zero pre-baked animations</span>
    </div>
    <div class="readme-math-grid">
      <div class="readme-math-card">
        <h3>1. Single &amp; Multi-Qubit Statevector</h3>
        <p>A register of <em>n</em> qubits evolves inside the full 2<sup>n</sup>-dimensional complex Hilbert space:</p>
        <pre class="readme-code">|ψ⟩ = ∑ αᵢ |i⟩,   ∑ |αᵢ|² = 1,   i ∈ {0, 1}ⁿ</pre>
        <p>Dragging a Bloch tip directly updates polar angle θ and azimuthal phase φ on the single-qubit subspace |ψ⟩ = cos(θ/2)|0⟩ + e<sup>iφ</sup> sin(θ/2)|1⟩.</p>
      </div>
      <div class="readme-math-card">
        <h3>2. Partial Trace &amp; Entanglement Contraction</h3>
        <p>Each floating Bloch vector represents the reduced density operator ρ<sub>k</sub> = Tr<sub>≠k</sub>(|ψ⟩⟨ψ|):</p>
        <pre class="readme-code">rₓ = 2 Re(ρ₀₁),  rᵧ = 2 Im(ρ₁₀),  r_z = ρ₀₀ − ρ₁₁</pre>
        <p>When qubit <em>k</em> entangles with a partner (e.g. Bell pair), its reduced vector length |r| contracts strictly inside the unit sphere toward (0, 0, 0).</p>
      </div>
      <div class="readme-math-card">
        <h3>3. Purity, Entropy &amp; T1/T2 Decoherence</h3>
        <p>The Purity &amp; Noise inspector tracks system mixedness and Von Neumann entropy in real time:</p>
        <pre class="readme-code">γ = Tr(ρ²),   S(ρ) = −∑ λᵢ log₂(λᵢ)</pre>
        <p>Raising the decoherence slider applies amplitude damping and phase drift, shrinking all Bloch vectors toward the maximally mixed center.</p>
      </div>
      <div class="readme-math-card">
        <h3>4. QKD Security &amp; No-Cloning Theorem</h3>
        <p>Simulates BB84, Decoy-State BB84, E91 Bell pairs, MDI-QKD, Twin-Field (TF-QKD), CV-QKD, and Device-Independent protocols:</p>
        <pre class="readme-code">QBER &gt; 11% (BB84)  or  S ≤ 2.0 (E91) ⇒ Abort &amp; Detect Eve</pre>
        <p>Inspect sifted key bits, CHSH Bell violations, and live finite-size key rate curves across optical fiber up to 400 km.</p>
      </div>
    </div>
  `;

  // 5. Interactive Gate & Q Command Reference
  const gateSection = document.createElement('section');
  gateSection.className = 'readme-section';
  gateSection.innerHTML = `
    <div class="readme-section-head">
      <h2>Quantum Gate &amp; Q-Command Reference</h2>
      <span class="readme-sub">Click "Run in 3D" on any row to execute that circuit inside the live 3D Universe</span>
    </div>
    <div class="readme-table-wrap">
      <table class="readme-table">
        <thead>
          <tr>
            <th>Gate</th>
            <th>Unitary Operator</th>
            <th>Physical Effect</th>
            <th>Example Q-Script</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody id="readme-gate-tbody"></tbody>
      </table>
    </div>
  `;

  const tbody = gateSection.querySelector<HTMLElement>('#readme-gate-tbody')!;
  for (const row of GATE_ROWS) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${row.gate}</strong></td>
      <td><code>${row.matrix}</code></td>
      <td>${row.action}</td>
      <td><code>${row.script}</code></td>
      <td></td>
    `;
    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'btn btn-gate';
    runBtn.textContent = 'Run in 3D';
    runBtn.addEventListener('click', () => handlers.onRunInUniverse(row.script, { enableWave: true }));
    tr.lastElementChild!.appendChild(runBtn);
    tbody.appendChild(tr);
  }

  // 6. Keyboard Shortcuts & Quick Commands
  const footerSection = document.createElement('section');
  footerSection.className = 'readme-section';
  footerSection.innerHTML = `
    <div class="readme-section-head">
      <h2>Keyboard Shortcuts &amp; Quick Recipes</h2>
      <span class="readme-sub">Fast navigation across the Higher Mind Suite</span>
    </div>
    <div class="readme-shortcuts-grid">
      <div class="readme-shortcut-item"><kbd>⌘K</kbd> / <kbd>Ctrl+K</kbd> <span>Quick Switch Command Palette</span></div>
      <div class="readme-shortcut-item"><kbd>0</kbd> <span>Suite Launcher</span></div>
      <div class="readme-shortcut-item"><kbd>U</kbd> <span>Live 3D / WebXR Quantum Universe</span></div>
      <div class="readme-shortcut-item"><kbd>1</kbd> – <kbd>5</kbd> <span>Studio, Bell Arena, Lab, Timelines, Shor</span></div>
      <div class="readme-shortcut-item"><kbd>R</kbd> <span>Open This README Page</span></div>
      <div class="readme-shortcut-item"><kbd>H</kbd> <span>Toggle 3D Overlay HUD (inside 3D view)</span></div>
    </div>
    <div class="readme-recipes-row">
      <button type="button" class="btn btn-primary" data-recipe="bell">Preset: Bell Pair + Wave Interference</button>
      <button type="button" class="btn" data-recipe="ghz">Preset: 4-Qubit GHZ Entanglement</button>
      <button type="button" class="btn" data-recipe="double-slit">Preset: Double-Slit 4D Vortex</button>
    </div>
  `;

  root.append(hero, gallerySection, modulesSection, mathSection, gateSection, footerSection);
  container.appendChild(root);

  root.querySelectorAll<HTMLElement>('[data-readme-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.readmeOpen;
      if (target) handlers.onOpenModule(target);
    });
  });

  root.querySelectorAll<HTMLElement>('[data-recipe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const recipe = btn.dataset.recipe;
      if (recipe === 'bell') {
        handlers.onRunInUniverse('RESET; H q0; CNOT q0,q1', { enableWave: true });
      } else if (recipe === 'ghz') {
        handlers.onRunInUniverse('RESET; H q0; CNOT q0,q1; CNOT q1,q2; CNOT q2,q3', { enableWave: true });
      } else if (recipe === 'double-slit') {
        handlers.onRunInUniverse('RESET; H q0; S q0; H q1; CNOT q0,q1', {
          enableWave: true,
          enableFourD: true,
        });
      }
    });
  });
}
