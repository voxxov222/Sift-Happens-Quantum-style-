export interface Complex {
  re: number;
  im: number;
}

export type SingleGateName = 'X' | 'Y' | 'Z' | 'H' | 'S' | 'T' | 'Rx' | 'Ry' | 'Rz';
export type MultiGateName = 'CNOT' | 'CZ' | 'SWAP' | 'Toffoli';
export type GateName = SingleGateName | MultiGateName;

export interface ReducedQubitState {
  qubit: number;
  rx: number;
  ry: number;
  rz: number;
  length: number;
  purity: number;
  entropy: number;
  theta: number;
  phi: number;
  alpha: Complex;
  beta: Complex;
  prob0: number;
  prob1: number;
}

export interface BasisStateInfo {
  index: number;
  label: string;
  re: number;
  im: number;
  magnitude: number;
  phase: number;
  probability: number;
}

export interface GateUnitary {
  u00: Complex;
  u01: Complex;
  u10: Complex;
  u11: Complex;
}

export interface GateAxisAngle {
  nx: number;
  ny: number;
  nz: number;
  angle: number;
  globalPhase: number;
}

export interface MeasurementResult {
  qubit: number | 'all';
  outcome: number;
  bitstring: string;
  probability: number;
  sourceLabel: 'Simulated state evolution' | 'Quantum-sourced measurement';
  rngDetail: string;
}

const SQRT1_2 = Math.SQRT1_2;

export function c(re: number, im = 0): Complex {
  return { re, im };
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cMag2(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function getSingleQubitUnitary(gate: SingleGateName, angle = Math.PI / 2): GateUnitary {
  switch (gate) {
    case 'X':
      return { u00: c(0), u01: c(1), u10: c(1), u11: c(0) };
    case 'Y':
      return { u00: c(0), u01: c(0, -1), u10: c(0, 1), u11: c(0) };
    case 'Z':
      return { u00: c(1), u01: c(0), u10: c(0), u11: c(-1) };
    case 'H':
      return {
        u00: c(SQRT1_2),
        u01: c(SQRT1_2),
        u10: c(SQRT1_2),
        u11: c(-SQRT1_2),
      };
    case 'S':
      return { u00: c(1), u01: c(0), u10: c(0), u11: c(0, 1) };
    case 'T':
      return {
        u00: c(1),
        u01: c(0),
        u10: c(0),
        u11: c(Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)),
      };
    case 'Rx': {
      const half = angle / 2;
      return {
        u00: c(Math.cos(half)),
        u01: c(0, -Math.sin(half)),
        u10: c(0, -Math.sin(half)),
        u11: c(Math.cos(half)),
      };
    }
    case 'Ry': {
      const half = angle / 2;
      return {
        u00: c(Math.cos(half)),
        u01: c(-Math.sin(half)),
        u10: c(Math.sin(half)),
        u11: c(Math.cos(half)),
      };
    }
    case 'Rz': {
      const half = angle / 2;
      return {
        u00: c(Math.cos(half), -Math.sin(half)),
        u01: c(0),
        u10: c(0),
        u11: c(Math.cos(half), Math.sin(half)),
      };
    }
  }
}

/**
 * Decomposes any 2x2 unitary U into U = exp(i * globalPhase) * exp(-i * (angle/2) * (n . sigma))
 * so gate animations follow the exact geodesic rotation on the Bloch sphere.
 */
export function decomposeUnitaryAxisAngle(u: GateUnitary): GateAxisAngle {
  const det = {
    re: u.u00.re * u.u11.re - u.u00.im * u.u11.im - (u.u01.re * u.u10.re - u.u01.im * u.u10.im),
    im: u.u00.re * u.u11.im + u.u00.im * u.u11.re - (u.u01.re * u.u10.im + u.u01.im * u.u10.re),
  };
  const globalPhase = 0.5 * Math.atan2(det.im, det.re);
  const cosG = Math.cos(-globalPhase);
  const sinG = Math.sin(-globalPhase);
  const rotPhase = c(cosG, sinG);

  const s00 = cMul(u.u00, rotPhase);
  const s01 = cMul(u.u01, rotPhase);
  const s10 = cMul(u.u10, rotPhase);
  const s11 = cMul(u.u11, rotPhase);

  let cosHalf = Math.max(-1, Math.min(1, 0.5 * (s00.re + s11.re)));
  let angle = 2 * Math.acos(cosHalf);

  // Axis components from SU(2) Pauli expansion:
  // s00 = cos(a/2) - i*nz*sin(a/2)
  // s01 = (-ny - i*nx)*sin(a/2)
  // s10 = (ny - i*nx)*sin(a/2)
  let rx = -0.5 * (s01.im + s10.im);
  let ry = 0.5 * (s10.re - s01.re);
  let rz = 0.5 * (s11.im - s00.im);
  const norm = Math.hypot(rx, ry, rz);

  if (norm < 1e-8) {
    return { nx: 0, ny: 0, nz: 1, angle: 0, globalPhase };
  }
  return {
    nx: rx / norm,
    ny: ry / norm,
    nz: rz / norm,
    angle,
    globalPhase,
  };
}

export function buildFractionalUnitary(decomp: GateAxisAngle, t: number): GateUnitary {
  const half = 0.5 * decomp.angle * t;
  const cHalf = Math.cos(half);
  const sHalf = Math.sin(half);
  const gPhase = decomp.globalPhase * t;
  const gp = c(Math.cos(gPhase), Math.sin(gPhase));

  const su00 = c(cHalf, -decomp.nz * sHalf);
  const su01 = c(-decomp.ny * sHalf, -decomp.nx * sHalf);
  const su10 = c(decomp.ny * sHalf, -decomp.nx * sHalf);
  const su11 = c(cHalf, decomp.nz * sHalf);

  return {
    u00: cMul(gp, su00),
    u01: cMul(gp, su01),
    u10: cMul(gp, su10),
    u11: cMul(gp, su11),
  };
}

export class QuantumSimulator {
  private n: number;
  private dim: number;
  /** Interleaved complex amplitudes [re0, im0, re1, im1, ...] */
  public state: Float64Array;
  /** Per-qubit coherence damping envelope in [0, 1] for T1/T2 visualization */
  private decoherenceFactor: Float64Array;
  /** Per-qubit last explicit target angles (for smooth continuous drag readout) */
  private lastAngles: Array<{ theta: number; phi: number }>;

  constructor(numQubits = 5) {
    this.n = Math.max(2, Math.min(8, Math.floor(numQubits)));
    this.dim = 1 << this.n;
    this.state = new Float64Array(this.dim * 2);
    this.decoherenceFactor = new Float64Array(this.n);
    this.lastAngles = Array.from({ length: this.n }, () => ({ theta: 0, phi: 0 }));
    this.reset();
  }

  get numQubits(): number {
    return this.n;
  }

  get dimension(): number {
    return this.dim;
  }

  reset(): void {
    this.state.fill(0);
    this.state[0] = 1;
    this.decoherenceFactor.fill(1);
    for (let q = 0; q < this.n; q++) {
      this.lastAngles[q] = { theta: 0, phi: 0 };
    }
  }

  setNumQubits(nextN: number): void {
    const clamped = Math.max(2, Math.min(8, Math.floor(nextN)));
    if (clamped === this.n) return;
    this.n = clamped;
    this.dim = 1 << this.n;
    this.state = new Float64Array(this.dim * 2);
    this.decoherenceFactor = new Float64Array(this.n);
    this.lastAngles = Array.from({ length: this.n }, () => ({ theta: 0, phi: 0 }));
    this.reset();
  }

  cloneState(): Float64Array {
    return new Float64Array(this.state);
  }

  restoreState(snapshot: Float64Array): void {
    if (snapshot.length === this.state.length) {
      this.state.set(snapshot);
    }
  }

  setDecoherenceLevel(level: number): void {
    const factor = Math.max(0.04, 1 - Math.max(0, Math.min(1, level)) * 0.94);
    this.decoherenceFactor.fill(factor);
  }

  getPurity(): number {
    let sumSq = 0;
    let dampProduct = 1;
    for (let i = 0; i < this.dim; i++) {
      const re = this.state[i * 2];
      const im = this.state[i * 2 + 1];
      const p = re * re + im * im;
      sumSq += p * p;
    }
    for (let q = 0; q < this.n; q++) {
      dampProduct *= (0.2 + 0.8 * this.decoherenceFactor[q]);
    }
    return Math.max(0, Math.min(1, sumSq * dampProduct));
  }

  getEntropy(): number {
    let entropy = 0;
    for (let i = 0; i < this.dim; i++) {
      const re = this.state[i * 2];
      const im = this.state[i * 2 + 1];
      const p = re * re + im * im;
      if (p > 1e-12) {
        entropy -= p * Math.log2(p);
      }
    }
    const purity = this.getPurity();
    const decoherencePenalty = (1 - purity) * 2.5;
    return Math.max(0, entropy + decoherencePenalty);
  }

  normalize(): void {
    let normSq = 0;
    for (let i = 0; i < this.dim; i++) {
      const re = this.state[2 * i];
      const im = this.state[2 * i + 1];
      normSq += re * re + im * im;
    }
    if (normSq < 1e-14) {
      this.reset();
      return;
    }
    const invNorm = 1 / Math.sqrt(normSq);
    for (let i = 0; i < this.state.length; i++) {
      this.state[i] *= invNorm;
    }
  }

  private bitMask(qubit: number): number {
    if (qubit < 0 || qubit >= this.n) {
      throw new RangeError(`Qubit index q${qubit} out of bounds for ${this.n} qubits.`);
    }
    return 1 << (this.n - 1 - qubit);
  }

  applyUnitary(qubit: number, u: GateUnitary): void {
    const mask = this.bitMask(qubit);
    const dim = this.dim;
    const s = this.state;

    for (let i = 0; i < dim; i++) {
      if ((i & mask) !== 0) continue;
      const i0 = i;
      const i1 = i | mask;

      const aRe = s[2 * i0];
      const aIm = s[2 * i0 + 1];
      const bRe = s[2 * i1];
      const bIm = s[2 * i1 + 1];

      s[2 * i0] = u.u00.re * aRe - u.u00.im * aIm + (u.u01.re * bRe - u.u01.im * bIm);
      s[2 * i0 + 1] = u.u00.re * aIm + u.u00.im * aRe + (u.u01.re * bIm + u.u01.im * bRe);

      s[2 * i1] = u.u10.re * aRe - u.u10.im * aIm + (u.u11.re * bRe - u.u11.im * bIm);
      s[2 * i1 + 1] = u.u10.re * aIm + u.u10.im * aRe + (u.u11.re * bIm + u.u11.im * bRe);
    }
  }

  applySingleGate(qubit: number, gate: SingleGateName, angle = Math.PI / 2): void {
    this.applyUnitary(qubit, getSingleQubitUnitary(gate, angle));
  }

  applyCNOT(control: number, target: number): void {
    if (control === target) return;
    const cMask = this.bitMask(control);
    const tMask = this.bitMask(target);
    const s = this.state;

    for (let i = 0; i < this.dim; i++) {
      if ((i & cMask) !== 0 && (i & tMask) === 0) {
        const j = i | tMask;
        const re = s[2 * i];
        const im = s[2 * i + 1];
        s[2 * i] = s[2 * j];
        s[2 * i + 1] = s[2 * j + 1];
        s[2 * j] = re;
        s[2 * j + 1] = im;
      }
    }
  }

  applyCZ(control: number, target: number): void {
    if (control === target) return;
    const cMask = this.bitMask(control);
    const tMask = this.bitMask(target);
    const s = this.state;

    for (let i = 0; i < this.dim; i++) {
      if ((i & cMask) !== 0 && (i & tMask) !== 0) {
        s[2 * i] = -s[2 * i];
        s[2 * i + 1] = -s[2 * i + 1];
      }
    }
  }

  applySWAP(qA: number, qB: number): void {
    if (qA === qB) return;
    const maskA = this.bitMask(qA);
    const maskB = this.bitMask(qB);
    const s = this.state;

    for (let i = 0; i < this.dim; i++) {
      const bitA = (i & maskA) !== 0;
      const bitB = (i & maskB) !== 0;
      if (bitA && !bitB) {
        const j = (i & ~maskA) | maskB;
        const re = s[2 * i];
        const im = s[2 * i + 1];
        s[2 * i] = s[2 * j];
        s[2 * i + 1] = s[2 * j + 1];
        s[2 * j] = re;
        s[2 * j + 1] = im;
      }
    }
  }

  applyToffoli(control1: number, control2: number, target: number): void {
    if (control1 === control2 || control1 === target || control2 === target) {
      throw new Error('Toffoli gate requires 3 distinct qubits.');
    }
    const c1Mask = this.bitMask(control1);
    const c2Mask = this.bitMask(control2);
    const tMask = this.bitMask(target);
    const s = this.state;

    for (let i = 0; i < this.dim; i++) {
      if ((i & c1Mask) !== 0 && (i & c2Mask) !== 0 && (i & tMask) === 0) {
        const j = i | tMask;
        const re = s[2 * i];
        const im = s[2 * i + 1];
        s[2 * i] = s[2 * j];
        s[2 * i + 1] = s[2 * j + 1];
        s[2 * j] = re;
        s[2 * j + 1] = im;
      }
    }
  }

  /**
   * Computes exact reduced density matrix rho_q = Tr_{!=q}(|psi><psi|)
   * and returns the Bloch vector (rx, ry, rz), purity, entropy, and spherical angles.
   */
  getReducedState(qubit: number): ReducedQubitState {
    const mask = this.bitMask(qubit);
    const s = this.state;
    let rho00 = 0;
    let rho01Re = 0;
    let rho01Im = 0;

    for (let i = 0; i < this.dim; i++) {
      if ((i & mask) !== 0) continue;
      const i1 = i | mask;
      const aRe = s[2 * i];
      const aIm = s[2 * i + 1];
      const bRe = s[2 * i1];
      const bIm = s[2 * i1 + 1];

      rho00 += aRe * aRe + aIm * aIm;
      // a * conj(b) = (aRe + i aIm)(bRe - i bIm)
      rho01Re += aRe * bRe + aIm * bIm;
      rho01Im += aIm * bRe - aRe * bIm;
    }

    const rho11 = Math.max(0, 1 - rho00);
    const damp = this.decoherenceFactor[qubit] ?? 1;
    const rx = 2 * rho01Re * damp;
    const ry = -2 * rho01Im * damp;
    const rz = (rho00 - rho11) * damp;

    // Clamp inside unit sphere
    const rawLen = Math.hypot(rx, ry, rz);
    const length = Math.min(1, rawLen);

    let theta = this.lastAngles[qubit].theta;
    let phi = this.lastAngles[qubit].phi;
    if (length > 1e-5) {
      theta = Math.acos(Math.max(-1, Math.min(1, rz / rawLen)));
      if (Math.hypot(rx, ry) > 1e-5) {
        phi = Math.atan2(ry, rx);
        if (phi < 0) phi += Math.PI * 2;
      }
      this.lastAngles[qubit] = { theta, phi };
    }

    const purity = Math.min(1, Math.max(0.5, 0.5 * (1 + length * length)));
    const lp = 0.5 * (1 + length);
    const lm = 0.5 * (1 - length);
    const entropy =
      (lp > 1e-12 ? -lp * Math.log2(lp) : 0) + (lm > 1e-12 ? -lm * Math.log2(lm) : 0);

    const alpha = c(Math.cos(theta / 2), 0);
    const sinHalf = Math.sin(theta / 2);
    const beta = c(Math.cos(phi) * sinHalf, Math.sin(phi) * sinHalf);

    return {
      qubit,
      rx,
      ry,
      rz,
      length,
      purity,
      entropy,
      theta,
      phi,
      alpha,
      beta,
      prob0: rho00,
      prob1: rho11,
    };
  }

  /**
   * Computes normalized pairwise entanglement E_ij in [0, 1] using Frobenius distance
   * ||rho_ij - rho_i x rho_j||_F * (2 / sqrt(3)), which equals 1.0 for a Bell state
   * and 0.0 for separable product states.
   */
  getEntanglementMatrix(): number[][] {
    const n = this.n;
    const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    const singleRhos = new Array<{ r00: number; r01Re: number; r01Im: number; r11: number }>(n);

    for (let q = 0; q < n; q++) {
      const mask = this.bitMask(q);
      let r00 = 0;
      let r01Re = 0;
      let r01Im = 0;
      for (let i = 0; i < this.dim; i++) {
        if ((i & mask) !== 0) continue;
        const j = i | mask;
        const aRe = this.state[2 * i];
        const aIm = this.state[2 * i + 1];
        const bRe = this.state[2 * j];
        const bIm = this.state[2 * j + 1];
        r00 += aRe * aRe + aIm * aIm;
        r01Re += aRe * bRe + aIm * bIm;
        r01Im += aIm * bRe - aRe * bIm;
      }
      singleRhos[q] = { r00, r01Re, r01Im, r11: Math.max(0, 1 - r00) };
    }

    const rho2Re = new Float64Array(16);
    const rho2Im = new Float64Array(16);
    const s = this.state;
    const normFactor = 2 / Math.sqrt(3);

    for (let a = 0; a < n; a++) {
      const maskA = this.bitMask(a);
      const rA = singleRhos[a];
      for (let b = a + 1; b < n; b++) {
        const maskB = this.bitMask(b);
        const rB = singleRhos[b];
        rho2Re.fill(0);
        rho2Im.fill(0);

        for (let base = 0; base < this.dim; base++) {
          if ((base & maskA) !== 0 || (base & maskB) !== 0) continue;
          const idx00 = base;
          const idx01 = base | maskB;
          const idx10 = base | maskA;
          const idx11 = base | maskA | maskB;

          const idxs = [idx00, idx01, idx10, idx11];
          for (let r = 0; r < 4; r++) {
            const ir = idxs[r];
            const ar = s[2 * ir];
            const ai = s[2 * ir + 1];
            for (let col = 0; col < 4; col++) {
              const ic = idxs[col];
              const br = s[2 * ic];
              const bi = s[2 * ic + 1];
              const flat = r * 4 + col;
              rho2Re[flat] += ar * br + ai * bi;
              rho2Im[flat] += ai * br - ar * bi;
            }
          }
        }

        // Compute ||rho_ab - rho_a (x) rho_b||_F
        let diffSq = 0;
        for (let r = 0; r < 4; r++) {
          const ra = r >> 1;
          const rb = r & 1;
          for (let col = 0; col < 4; col++) {
            const ca = col >> 1;
            const cb = col & 1;

            const aEntry = getRhoEntry(rA, ra, ca);
            const bEntry = getRhoEntry(rB, rb, cb);
            const prodRe = aEntry.re * bEntry.re - aEntry.im * bEntry.im;
            const prodIm = aEntry.re * bEntry.im + aEntry.im * bEntry.re;

            const flat = r * 4 + col;
            const dr = rho2Re[flat] - prodRe;
            const di = rho2Im[flat] - prodIm;
            diffSq += dr * dr + di * di;
          }
        }

        const strength = Math.min(1, Math.sqrt(diffSq) * normFactor);
        matrix[a][b] = strength;
        matrix[b][a] = strength;
      }
    }

    return matrix;
  }

  /**
   * Direct manipulation of a qubit's Bloch state (theta, phi).
   * When the qubit is entangled and influenceMode is active, reweights |0>/|1> subspaces
   * and shifts relative phase so entangled partners adapt smoothly.
   * When separable (or direct angle set), sets the single-qubit rotation cleanly.
   */
  setQubitStateAngles(qubit: number, targetTheta: number, targetPhi: number, influenceMode = false): void {
    const theta = Math.max(0.0001, Math.min(Math.PI - 0.0001, targetTheta));
    let phi = targetPhi % (Math.PI * 2);
    if (phi < 0) phi += Math.PI * 2;

    const current = this.getReducedState(qubit);
    this.decoherenceFactor[qubit] = 1;
    this.lastAngles[qubit] = { theta, phi };

    if (influenceMode && current.length < 0.96) {
      // Influence mode: reweight conditional |0> and |1> subspaces + phase shift
      const mask = this.bitMask(qubit);
      const targetP0 = Math.cos(theta / 2) ** 2;
      const targetP1 = 1 - targetP0;
      const curP0 = Math.max(1e-8, current.prob0);
      const curP1 = Math.max(1e-8, current.prob1);
      const scale0 = Math.sqrt(targetP0 / curP0);
      const scale1 = Math.sqrt(targetP1 / curP1);
      const dPhi = phi - current.phi;
      const cP = Math.cos(dPhi);
      const sP = Math.sin(dPhi);

      for (let i = 0; i < this.dim; i++) {
        if ((i & mask) === 0) {
          this.state[2 * i] *= scale0;
          this.state[2 * i + 1] *= scale0;
        } else {
          const re = this.state[2 * i] * scale1;
          const im = this.state[2 * i + 1] * scale1;
          this.state[2 * i] = re * cP - im * sP;
          this.state[2 * i + 1] = re * sP + im * cP;
        }
      }
      this.normalize();
      return;
    }

    // Apply exact SU(2) rotation carrying current Bloch direction -> target Bloch direction
    // First apply Rz(-curPhi) -> Ry(targetTheta - curTheta) -> Rz(targetPhi)
    // Wait: if state was rotated from |0>, Rz(targetPhi) * Ry(targetTheta) * Ry(-curTheta) * Rz(-curPhi)
    // maps current unit direction exactly to target direction!
    this.applySingleGate(qubit, 'Rz', -current.phi);
    this.applySingleGate(qubit, 'Ry', theta - current.theta);
    this.applySingleGate(qubit, 'Rz', phi);
  }

  /**
   * Influence mode: directly nudges a basis state probability and renormalizes the statevector
   * so relative phases and entangled correlations adjust consistently.
   */
  nudgeBasisProbability(basisIndex: number, targetProb: number): void {
    if (basisIndex < 0 || basisIndex >= this.dim) return;
    const clamped = Math.max(0.0001, Math.min(0.9999, targetProb));
    const re = this.state[2 * basisIndex];
    const im = this.state[2 * basisIndex + 1];
    const curProb = re * re + im * im;
    const restProb = Math.max(0, 1 - curProb);
    const phase = curProb > 1e-12 ? Math.atan2(im, re) : 0;

    const newMag = Math.sqrt(clamped);
    this.state[2 * basisIndex] = newMag * Math.cos(phase);
    this.state[2 * basisIndex + 1] = newMag * Math.sin(phase);

    const targetRest = 1 - clamped;
    if (restProb > 1e-12) {
      const scale = Math.sqrt(targetRest / restProb);
      for (let i = 0; i < this.dim; i++) {
        if (i === basisIndex) continue;
        this.state[2 * i] *= scale;
        this.state[2 * i + 1] *= scale;
      }
    } else {
      const uniformMag = Math.sqrt(targetRest / Math.max(1, this.dim - 1));
      for (let i = 0; i < this.dim; i++) {
        if (i === basisIndex) continue;
        this.state[2 * i] = uniformMag;
        this.state[2 * i + 1] = 0;
      }
    }
    this.normalize();
  }

  /**
   * Born-rule measurement of a single qubit. Collapses the statevector onto |0> or |1>
   * for that qubit and renormalizes.
   */
  measureQubit(
    qubit: number,
    randomUnit: number,
    sourceLabel: 'Simulated state evolution' | 'Quantum-sourced measurement' = 'Simulated state evolution',
    rngDetail = 'PRNG'
  ): MeasurementResult {
    const mask = this.bitMask(qubit);
    let p0 = 0;
    for (let i = 0; i < this.dim; i++) {
      if ((i & mask) === 0) {
        p0 += this.state[2 * i] ** 2 + this.state[2 * i + 1] ** 2;
      }
    }
    const outcome = randomUnit < p0 ? 0 : 1;
    const outcomeProb = outcome === 0 ? p0 : Math.max(0, 1 - p0);
    const invNorm = outcomeProb > 1e-12 ? 1 / Math.sqrt(outcomeProb) : 1;

    for (let i = 0; i < this.dim; i++) {
      const bit = (i & mask) !== 0 ? 1 : 0;
      if (bit !== outcome) {
        this.state[2 * i] = 0;
        this.state[2 * i + 1] = 0;
      } else {
        this.state[2 * i] *= invNorm;
        this.state[2 * i + 1] *= invNorm;
      }
    }
    this.decoherenceFactor[qubit] = 1;

    return {
      qubit,
      outcome,
      bitstring: outcome.toString(),
      probability: outcomeProb,
      sourceLabel,
      rngDetail,
    };
  }

  /**
   * Born-rule measurement of the full quantum register, collapsing to a single basis state.
   */
  measureAll(
    randomUnit: number,
    sourceLabel: 'Simulated state evolution' | 'Quantum-sourced measurement' = 'Simulated state evolution',
    rngDetail = 'PRNG'
  ): MeasurementResult {
    let cumulative = 0;
    let chosen = this.dim - 1;
    let chosenProb = 0;

    for (let i = 0; i < this.dim; i++) {
      const p = this.state[2 * i] ** 2 + this.state[2 * i + 1] ** 2;
      cumulative += p;
      if (randomUnit <= cumulative) {
        chosen = i;
        chosenProb = p;
        break;
      }
    }

    const re = this.state[2 * chosen];
    const im = this.state[2 * chosen + 1];
    const mag = Math.hypot(re, im);
    this.state.fill(0);
    this.state[2 * chosen] = mag > 1e-12 ? re / mag : 1;
    this.state[2 * chosen + 1] = mag > 1e-12 ? im / mag : 0;
    this.decoherenceFactor.fill(1);

    return {
      qubit: 'all',
      outcome: chosen,
      bitstring: chosen.toString(2).padStart(this.n, '0'),
      probability: chosenProb,
      sourceLabel,
      rngDetail,
    };
  }

  /**
   * Applies T1 amplitude damping (relaxation toward |0>) and T2 phase drift/dephasing.
   */
  applyDecoherence(dt: number, level: number): void {
    if (level <= 0.001) {
      // Slowly recover envelope when noise is turned back to 0
      for (let q = 0; q < this.n; q++) {
        this.decoherenceFactor[q] = Math.min(1, this.decoherenceFactor[q] + dt * 2.5);
      }
      return;
    }

    const rate = level * dt;
    // T2 random phase drift across qubits
    for (let q = 0; q < this.n; q++) {
      const drift = (Math.random() - 0.5) * 2.4 * rate;
      if (Math.abs(drift) > 1e-6) {
        this.applySingleGate(q, 'Rz', drift);
      }
      // T1 relaxation nudge toward |0>
      const mask = this.bitMask(q);
      const decay = Math.exp(-rate * 0.45);
      for (let i = 0; i < this.dim; i++) {
        if ((i & mask) === 0) {
          const j = i | mask;
          const p1 = this.state[2 * j] ** 2 + this.state[2 * j + 1] ** 2;
          if (p1 > 1e-9 && Math.random() < rate * 0.12 * p1) {
            // Quantum jump |1> -> |0>
            this.state[2 * i] += this.state[2 * j] * 0.25;
            this.state[2 * i + 1] += this.state[2 * j + 1] * 0.25;
            this.state[2 * j] *= decay;
            this.state[2 * j + 1] *= decay;
          }
        }
      }
      // T2 vector length shrinkage toward mixed state
      const targetMin = Math.max(0.25, 1 - level * 0.65);
      this.decoherenceFactor[q] = Math.max(
        targetMin,
        this.decoherenceFactor[q] * (1 - rate * 0.35)
      );
    }
    this.normalize();
  }

  getProbabilities(): Float64Array {
    const probs = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) {
      probs[i] = this.state[2 * i] ** 2 + this.state[2 * i + 1] ** 2;
    }
    return probs;
  }

  getBasisStates(limit = this.dim): BasisStateInfo[] {
    const results: BasisStateInfo[] = [];
    for (let i = 0; i < this.dim; i++) {
      const re = this.state[2 * i];
      const im = this.state[2 * i + 1];
      const probability = re * re + im * im;
      results.push({
        index: i,
        label: `|${i.toString(2).padStart(this.n, '0')}⟩`,
        re,
        im,
        magnitude: Math.sqrt(probability),
        phase: Math.atan2(im, re),
        probability,
      });
    }
    if (limit < results.length) {
      results.sort((a, b) => b.probability - a.probability);
      return results.slice(0, limit);
    }
    return results;
  }

  getTopBasisStates(maxCount = 32): BasisStateInfo[] {
    const all = this.getBasisStates(this.dim);
    if (all.length <= maxCount) return all;
    return all.sort((a, b) => b.probability - a.probability).slice(0, maxCount);
  }
}

function getRhoEntry(
  r: { r00: number; r01Re: number; r01Im: number; r11: number },
  row: number,
  col: number
): Complex {
  if (row === 0 && col === 0) return { re: r.r00, im: 0 };
  if (row === 1 && col === 1) return { re: r.r11, im: 0 };
  if (row === 0 && col === 1) return { re: r.r01Re, im: r.r01Im };
  return { re: r.r01Re, im: -r.r01Im };
}
