<div align="center">

<img src="docs/visuals/sift-hero.svg" alt="Sift Happens — Quantum research, made visible" width="100%"/>

# SIFT HAPPENS
### Quantum Qubit Universe · Advanced Research Environment

[![Launch application](https://img.shields.io/badge/LAUNCH-LIVE%20APPLICATION-7358c7?style=for-the-badge)](https://sift-happen.vercel.app)
[![V9](https://img.shields.io/badge/RELEASE-V9-cc9b50?style=for-the-badge)](#research-instruments)
[![Three.js](https://img.shields.io/badge/3D-Three.js-35b8cc?style=for-the-badge)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/ENGINE-TypeScript-3178c6?style=for-the-badge)](https://www.typescriptlang.org/)

**Explore. Intervene. Measure. Verify.**

[Live application](https://sift-happen.vercel.app) · [Screenshot gallery](#live-application-gallery) · [Research instruments](#research-instruments) · [Experiment recipes](#experiment-recipes) · [Run locally](#run-locally) · [Screenshot capture](#application-screenshots)

</div>

Sift Happens is an experimental browser-based research environment combining quantum-state simulation, mathematical geometry, numerical sequence analysis, cryptographic demonstrations, recurrent neural computation and interactive molecular models. It turns mathematical parameters into inspectable spatial scenes, controlled interventions and reproducible reports.

The project is developed by [voxxov222](https://github.com/voxxov222). It is independent educational software, not a physical quantum computer, an accredited scientific instrument or a service for recovering unknown encryption keys.

## Live application gallery

Actual mobile application captures supplied by the project author. These show the Quantum Qubit Universe interface, including wave-field visualization, the quantum source and qubit gate controls. They depict different UI builds; the V9 laboratory illustrations below are separate.

<div align="center">
<table>
<tr>
<td align="center"><a href="docs/screenshots/wave-field.webp"><img src="docs/screenshots/wave-field.webp" width="280" alt="Quantum wave field and gate dock"/></a><br/><strong>Wave-field visualization</strong></td>
<td align="center"><a href="docs/screenshots/quantum-source.webp"><img src="docs/screenshots/quantum-source.webp" width="280" alt="Quantum source, Bloch spheres and interference lattice"/></a><br/><strong>Quantum source and interference</strong></td>
<td align="center"><a href="docs/screenshots/mobile-qubit-controls.webp"><img src="docs/screenshots/mobile-qubit-controls.webp" width="280" alt="Mobile qubit visualization and quantum gate controls"/></a><br/><strong>Mobile qubit control interface</strong></td>
</tr>
</table>
</div>

Click any screenshot to inspect the original full-resolution image.

## V9 — God’s Eye + Neural Sequence Mind

<img src="docs/visuals/gods-eye.svg" alt="God's Eye reactor and instrument layout, concept illustration" width="100%"/>

**God’s Eye** brings a gold cryogenic-inspired reactor, simulated qubit states, signed-axis flux controls, vortex sequences, inverse pulse playback and molecular geometry into one navigable environment. Its controls change an explicitly defined independent-spin rotation model; the visual reactor is a conceptual representation.

<img src="docs/visuals/neural-mind.svg" alt="Neural Sequence Mind controlled cascade architecture, concept illustration" width="100%"/>

**Neural Sequence Mind** provides a seeded recurrent reservoir with a trained linear readout. Replay numerical inputs, observe calculated activations, introduce a perturbation at a chosen checkpoint and compare frozen-weight baseline and intervention trajectories.

<img src="docs/visuals/quantum-security.svg" alt="Willow-inspired chip, QFT and post-quantum research diagrams, concept illustration" width="100%"/>

**Quantum security instruments** combine bounded order finding, educational encryption, public digest analysis and native post-quantum key encapsulation where the browser supports it.

> The three V9 concept illustrations in this section are original documentation illustrations, not captured application screenshots. The application renders its own interactive scenes at runtime.

## Research instruments

Use the top HUD buttons for **Alpha Prime**, **Sandbox** and **Alpha Fold**. Open the **Research tools** menu for the remaining instruments.

| Instrument | Experiment or visualization | Outputs / bounds |
| --- | --- | --- |
| Alpha Prime | Center-origin spiral, modular cycles, cube geometry, recursive tetrahedra, optical comparison | Angular brightness correlation, rotation comparison, JSON |
| Sandbox | Navigable 3D environment, local media, camera, instrument nodes and controlled circuits | Sensor readouts, circuit outcome probabilities, JSON |
| Alpha Fold | Matched baseline, inverse gates, phase and measurement interventions | Return rate, total variation distance, checkpoints |
| Sequence Observatory | Text and alphanumeric structure, factors, repetitions and hashes | Character frequencies, entropy, numeric runs, SHA-256 |
| Equation Studio | Restricted mathematical expression parser and numerical root scan | Residual plot, approximate root candidates |
| Number Geometry | Modular chords, prime spiral, factor rectangles, regular polygons | Closed orbits, factor pairs and areas |
| Quantum Correlations | CHSH Bell correlations and Ramsey interference | Exact / sampled results, seeded shot statistics |
| Follow the Sequence | Seven candidate continuation models, historical error comparison | Ranked model-dependent forecasts; independent draw examples |
| Quantum Time & Decay | Density-matrix evolution with scheduled gates, relaxation and dephasing | 1–4 qubits, 101 checkpoints, proper time, purity |
| Quantum Cryptography 3D | Small-number Shor emulation, known-key toy XOR, synthetic prefix collisions | N = 3–63; conditional QFT peaks and verified factors |
| Post-Quantum Analysis | Concurrent fingerprint, avalanche, synthetic collision and ML-KEM lanes | Browser latency, throughput, findings and public root |
| Willow Quantum Lab | Conceptual 105-node chip, Bloch gates and repetition-code error suppression | Up to 20,000 seeded shots; exact error reference |
| Neural Sequence Mind | Recurrent network, media-driven scalar intervention, playback | 4–24 hidden nodes, 8–512 values, up to 100 epochs |
| God’s Eye Qubit Engine | Spatial reactor, digit-driven rotations, inverse pulse schedule, DNA / PDB viewer | 1–16 independent qubits; up to 256 forward pulses; 12 objects |

The core universe also contains interactive state inspection, gate and circuit controls, quantum key distribution, error-correction and other research tools.

## Architecture

```mermaid
flowchart TD
    A["Quantum HUD / research menu"] --> B["3D spatial labs"]
    A --> C["Numerical research"]
    A --> D["Quantum and cryptography"]
    B --> E["Three.js + OrbitControls"]
    C --> F["Deterministic math and recurrent engines"]
    D --> G["Statevector / density matrix / WebCrypto"]
    E --> H["Interactive scene and timeline"]
    F --> H
    G --> H
    H --> I["Controlled measurements"]
    I --> J["JSON reports"]
```

| Layer | Location |
| --- | --- |
| Application bootstrapping | `src/index.ts` |
| HUD and menu integration | `src/ui/QuantumHUD.ts` |
| Spatial laboratory interfaces | `src/ui/ResearchWorkspace.ts`, `NeuralSequenceLab.ts`, `GodEyeLab.ts` |
| Mathematical and quantum engines | `src/quantum/` |
| Core simulation | `src/quantum/Simulator.ts` |
| Experimental computation | `ControlledLab.ts`, `SequenceTime.js`, `ResearchMath.js`, `ResearchQuantum.ts` |
| Cryptographic education | `CryptoLab.js`, `PostQuantum.ts` |
| V9 computation | `NeuralSequence.js`, `GodEye.js` |
| Reference tests | `src/quantum/*.test.ts`, `*.test.mjs` |
| Documentation illustrations | `docs/visuals/` |

## Experiment recipes

### 1. Reversible pulse experiment — God’s Eye

1. Select God’s Eye Qubit Engine.
2. Choose eight independent qubits, radial axis, normalized power 0.8, and 48 forward steps.
3. Enter `1 2 4 8 7 5` or use the vortex preset.
4. Run controlled simulation. Scrub the forward and inverse checkpoints.
5. Inspect the individual Bloch arrows, probability trajectory and state-return error. Export the report.

The engine applies single-qubit rotations and their inverses. Its normalization and return-error tests verify the numerical model, not physical time reversal. Flux is a dimensionless control; it is not measured magnetic flux.

### 2. Neural cascade — matched control

Open Neural Sequence Mind and load the built-in sine-wave sequence. Run the identical-input control, then set a nonzero input perturbation at step 30 and rerun with the same seed, width, epochs and leak. Use the difference view and compare pre-intervention RMS, maximum hidden-state change, forecast error and persistence baseline. A zero pre-intervention difference checks causal ordering in the model. The holdout is chronological, one-step, teacher-forced; the results do not establish general forecasting accuracy.

### 3. Shor period-finding demonstration

Open Quantum Cryptography 3D. Use N = 15, a = 2. Inspect the repeated modular values 1, 2, 4, 8 and the ideal Fourier peaks. The period is 4 and the verified factors are 3 and 5. The implementation computes the order classically and emulates the conditional Fourier distribution; this is not scalable quantum factorization.

### 4. Quantum relaxation and relativistic clock model

Open Quantum Time & Decay. Set T1 and pure dephasing times, relative velocity, qubit positions and a gate schedule. Compare lab time and proper time, population, coherence and purity. Sample gate schedule:

```text
0 H 0
2 CNOT 0 1
5 Rx 1 90
```

The model uses amplitude damping and pure dephasing in inertial proper time. A prescribed spatial drive is not a self-consistent electromagnetic simulation.

### 5. Media and molecular geometry

God’s Eye supports PNG, JPEG, WebP, GIF, MP4, WebM and self-contained GLB. Add objects, click to select them, then adjust XYZ position, scale and Y rotation. Upload a PDB file to display imported C-alpha coordinates; enter DNA bases to generate complementary strands and a reverse complement. Peptide rendering is an idealized helix, not a protein structure prediction. Neural Sequence Mind also supports PNG discovery through Wikimedia Commons and scalar luminance sampling for controlled experiments.

## Navigation and compatibility

| Control | Action |
| --- | --- |
| Drag / scroll | Orbit and zoom |
| WASD | Move in free-flight mode |
| Q / E | Descend / ascend |
| Drag in free flight | Look around |
| Mobile movement buttons | Touch navigation |
| Timeline slider | Inspect recorded states |
| Focus view | Expand the spatial viewport |
| Export | Download experiment JSON |

A modern browser with WebGL and a secure context is recommended. Dedicated headset support varies by module; the immersive labs use desktop/mobile navigation rather than verified headset-specific integration. GIF animation requires native ImageDecoder in the newest modules; otherwise a static frame is used. Native ML-KEM support is feature-detected. Media file sizes and object counts are bounded per lab.

## Run locally

Use a Node.js version compatible with the repository’s Vite and TypeScript dependencies.

```bash
git clone https://github.com/voxxov222/Sift-Happens-Quantum-style-.git
cd Sift-Happens-Quantum-style-
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run build     # production bundle
npm run preview   # serve the built application
npm run lint      # TypeScript validation
```

For Node versions supporting type stripping, run the V9 math tests separately:

```bash
node --experimental-strip-types --test src/quantum/NeuralSequence.test.ts src/quantum/GodEye.test.ts
```

V9 development executed 18 isolated numerical checks across the neural and God’s Eye engines. The latest pre-documentation preview build was READY. This is not equivalent to a complete browser test, full test-suite run, TypeScript validation or security audit.

## Application screenshots

The live application gallery contains three original author-supplied captures. The separate concept illustrations are labeled accordingly. Additional browser captures can be produced with the included script:

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
# In a second terminal:
node scripts/capture-research.mjs
```

The script opens the actual application, starts selected experiments, and captures the visible interface at 1600 × 1000. It writes PNGs to `docs/screenshots/` and a manifest recording successful and failed captures. See [GitHub Actions](https://github.com/voxxov222/Sift-Happens-Quantum-style-/actions) for the optional screenshot workflow and downloadable artifacts. Automated capture status is separate from the three author-supplied screenshots above.

## Scientific scope and data handling

- Quantum results are classical simulations or mathematical emulations. The Willow-inspired 105-node display is not a 105-qubit statevector or a surface-code simulator.
- The native post-quantum benchmark uses ephemeral ML-KEM keys where supported. Public sequence fingerprints are not private keys. Synthetic prefix matches are not full SHA-256 collisions.
- Numerical forecasting is model dependent. Independent fair random draws are not predictable from previous draws.
- Uploaded assets in the spatial labs are processed locally; exported JSON can contain entered sequences, sample metadata and file names. Do not enter real credentials or private keys. Wikimedia search sends the search query to Wikimedia Commons.
- DNA and peptide geometries are idealized. Imported PDB coordinates can be inspected but no AlphaFold inference is performed.
- Optical and numerical correlations establish only the measured similarity under a chosen model. They are not evidence of hidden physical causation.

## References and further reading

- [Google Quantum AI: Quantum error correction below the surface code threshold](https://doi.org/10.1038/s41586-024-08449-y)
- [NIST FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism Standard](https://csrc.nist.gov/pubs/fips/203/final)
- [Three.js documentation](https://threejs.org/docs/)
- [AlphaFold Protein Structure Database](https://alphafold.ebi.ac.uk/)

## Development roadmap

Future work: browser regression testing and device compatibility, full TypeScript validation, reusable experiment datasets, calibrated physical model interfaces, functional instrument-node data routing, richer spectral analysis, and independently verified hardware integrations. These are proposed improvements, not shipped capabilities.

<div align="center">

**SIFT HAPPENS — A spatial laboratory for exploring computational relationships.**

[Open the application](https://sift-happen.vercel.app) · [Report an issue](https://github.com/voxxov222/Sift-Happens-Quantum-style-/issues)

</div>
