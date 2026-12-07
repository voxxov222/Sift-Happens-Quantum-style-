# Quantum Qubit Universe — Higher Mind Suite

> An interactive 3D & WebXR quantum statevector simulation platform with Bloch sphere manipulation, wave interference shaders, quantum key distribution (QKD), error correction, and the Higher Mind multi-module quantum laboratory.

---

## Visual Overview

| Interactive 3D Wave Field & HUD | Quantum Bloch Universe & Cross-Section |
| :---: | :---: |
| ![3D Wave Interference & Quantum HUD](public/assets/aistudio/Screenshot_20261203_120325_Chrome_25ccd9ec.jpg) | ![Bloch Sphere Field & Cross-Section Slice](public/assets/aistudio/Screenshot_20261203_133746_Chrome_f2c3a424.jpg) |

| Studio Quantum Bench Architecture | Double-Slit Quantum Interferometer |
| :---: | :---: |
| ![Studio Quantum Bench & Wave Plots](public/assets/aistudio/grok_1796319565041_687762ba.jpg) | ![Double-Slit Laser Interference Setup](public/assets/aistudio/grok_1796319573837_51ff0299.jpg) |

---

## Core Modules in the Higher Mind Suite

| Key | Module | Capability |
| :---: | :--- | :--- |
| **`0`** | **Suite Launcher** | Central mission hub with quick-launch module cards, live simulator metrics, and keyboard dock. |
| **`U`** | **Quantum Qubit Universe (3D / WebXR)** | Full 5–8 qubit floating Bloch field with holographic isolation, entanglement threads, 4D overlays, Born-rule measurement collapse, and XR hand/wrist UI. |
| **`1`** | **Higher Mind Quantum Studio** | 3D Lab Builder to configure qubit registers (2–8), place Light-Ray Pins, switch spatial camera perspectives, and sweep phases across the live scene. |
| **`2`** | **The Bell Arena** | Entangled Alice & Bob Bloch pair setup (`H q0; CNOT q0,q1`), live CHSH inequality meter reaching $S = 2\sqrt{2} \approx 2.828 > 2$, Linear ML classical adversary comparison, and $16 \times 16$ phase correlation matrix. |
| **`3`** | **Single-Qubit Quantum Lab** | Studio circuit workbench for `X, Y, Z, H, S, T, Rx, Ry, Rz` gates, live phase wheel, 1024-shot Born-rule histogram, Bell Pair toggle, and $2 \times 2$ density matrix heatmap. |
| **`4`** | **Quantum Timelines** | Mach-Zehnder & double-slit interferometer timeline with Path A/B phase steering, Quantum Eraser distinguishability ($V^2 + D^2 = 1$), phasor vector sum, and 64-point screen interference fringes. |
| **`5`** | **Shor's Algorithm Lock Lab** | Precision factorization lock mapping composite moduli or sequences into a 256-bin $\text{QFT}^\dagger$ period-finding spectrum and classical GCD factor extraction ($p \times q = N$). |
| **`R`** | **README & Technical Reference** | Interactive documentation, gate matrices, Q-command examples, and visual gallery embedded inside the workspace. |

---

## Real Quantum Math Architecture

- **Statevector Evolution (`src/quantum/Simulator.ts`)**: Exact complex amplitude vector $|\psi\rangle \in \mathbb{C}^{2^n}$ for $2 \le n \le 8$ qubits ($256$ basis states max), normalized after every unitary operation.
- **Single-Qubit Bloch Mapping & Partial Trace**: Each floating node renders the reduced density matrix $\rho_k = \mathrm{Tr}_{\neq k}(|\psi\rangle\langle\psi|)$ with Bloch vector $\vec{r} = (\langle X \rangle, \langle Y \rangle, \langle Z \rangle)$. Entanglement or environmental decoherence contracts $|\vec{r}| < 1$ inside the unit sphere.
- **Entropy & Decoherence Tracking**: Real-time calculation of system purity $\gamma = \mathrm{Tr}(\rho^2)$ and Von Neumann entropy $S(\rho) = -\mathrm{Tr}(\rho \log_2 \rho)$ with live time-series plotting and $T_1 / T_2$ noise damping.
- **Circuit Recording & Playback**: Captures every unitary gate, measurement collapse, and command execution with Purity/Entropy telemetry, supporting play, pause, rewind, and step-by-step scrubbing.
- **QKD Protocol Suite (`src/quantum/QKDSimulator.ts`)**: Simulates **BB84**, **Decoy-State BB84**, **E91 (CHSH)**, **MDI-QKD**, **TF-QKD**, **CV-QKD**, and **DI-QKD** across configurable fiber distances and eavesdropper (Eve) intercept-resend or photon-number-splitting (PNS) attacks.
- **Cryptanalysis x100 Parallel Interference**: Evaluates 100 parallel quantum phase trial branches to visualize Shor order-finding and Grover amplitude amplification speedups.

---

## Q Command Language Reference

Execute quantum circuits directly from the **Circuit** tab or Terminal Console:

```text
H q0; CNOT q0,q1; MEASURE q1
RESET; Ry(1.57) q0; S q0; T q1
CCX q0,q1,q2; MEASURE ALL
```

Supported instructions:
- **Single-Qubit Gates**: `X`, `Y`, `Z`, `H`, `S`, `T`, `Rx(θ)`, `Ry(θ)`, `Rz(θ)`
- **Multi-Qubit Gates**: `CNOT qC,qT`, `CZ qC,qT`, `SWAP qA,qB`, `Toffoli qC1,qC2,qT` (or `CCX`)
- **Measurement & Control**: `MEASURE qN`, `MEASURE ALL`, `RESET`

---

## Development & Verification

```bash
# Install dependencies
npm install

# Run development server on port 3000
npm run dev

# Type-check with TypeScript
npm run lint

# Run unit tests (Simulator, QKD, TaskEngine, ErrorCorrection, SuiteEngines)
npx --yes tsx --test src/quantum/*.test.ts

# Production build
npm run build
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`⌘K` / `Ctrl+K`** | Open Quick Switch Command Palette |
| **`0` – `5`** | Jump directly to Suite Launcher (`0`) or Quantum Modules (`1`–`5`) |
| **`U`** | Open Live 3D / WebXR Quantum Qubit Universe |
| **`R`** | Open README & Documentation Page |
| **`H`** | Toggle 3D HUD visibility (inside Quantum Qubit Universe) |
| **`Esc`** | Close active modal or Command Palette |
