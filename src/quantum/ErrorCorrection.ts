import { QuantumSimulator } from './Simulator';

export type QECCodeType = 'bitflip' | 'phaseflip';
export type VortexSequenceMode = 'open' | 'closed';

/**
 * 3-6-9 / Vortex doubling sequence (mod 9): 1 -> 2 -> 4 -> 8 -> 7 -> 5 -> (1)
 */
export const OPEN_VORTEX_SEQUENCE = [1, 2, 4, 8, 7, 5] as const;

/**
 * Cyclic 1/7 repeating closed loop sequence: 1 -> 4 -> 2 -> 8 -> 5 -> 7 -> (1)
 */
export const CLOSED_VORTEX_SEQUENCE = [1, 4, 2, 8, 5, 7] as const;

export interface QECReport {
  codeType: QECCodeType;
  qubits: [number, number, number];
  syndromeBits: [number, number];
  corruptedQubit: number | null;
  correctedGate: 'X' | 'Z' | 'NONE';
  fidelityBefore: number;
  fidelityAfter: number;
  summary: string;
}

export interface VortexStepInfo {
  mode: VortexSequenceMode;
  stepIndex: number;
  digit: number;
  nextDigit: number;
  angleRad: number;
  harmonicRatio: number;
}

/**
 * Computes statevector fidelity |<a|b>|^2 between two equal-length complex statevectors.
 */
export function computeStateFidelity(a: Float64Array, b: Float64Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dotRe = 0;
  let dotIm = 0;
  const dim = a.length >> 1;
  for (let i = 0; i < dim; i++) {
    const ar = a[2 * i];
    const ai = a[2 * i + 1];
    const br = b[2 * i];
    const bi = b[2 * i + 1];
    // conj(a) * b = (ar - i ai)(br + i bi)
    dotRe += ar * br + ai * bi;
    dotIm += ar * bi - ai * br;
  }
  return Math.min(1, Math.max(0, dotRe * dotRe + dotIm * dotIm));
}

/**
 * Projects ancilla qubits (qubits[1], qubits[2]) to |0> while preserving
 * the logical qubit (qubits[0]) state, then applies the 3-qubit repetition encoding.
 */
export function encodeQECBlock(
  sim: QuantumSimulator,
  codeType: QECCodeType,
  qubits: [number, number, number] = [0, 1, 2]
): { encodedState: Float64Array; commands: string[] } {
  const [q0, q1, q2] = qubits;
  if (
    q0 === q1 ||
    q1 === q2 ||
    q0 === q2 ||
    q0 < 0 ||
    q1 < 0 ||
    q2 < 0 ||
    q0 >= sim.numQubits ||
    q1 >= sim.numQubits ||
    q2 >= sim.numQubits
  ) {
    throw new RangeError('QEC block requires 3 distinct valid qubit indices.');
  }

  // Extract reduced state of q0 so we encode an arbitrary clean single-qubit logical state
  const r0 = sim.getReducedState(q0);
  sim.reset();
  sim.setQubitStateAngles(q0, r0.theta, r0.phi, false);

  const commands: string[] = [];
  sim.applyCNOT(q0, q1);
  sim.applyCNOT(q0, q2);
  commands.push(`CNOT q${q0},q${q1}`, `CNOT q${q0},q${q2}`);

  if (codeType === 'phaseflip') {
    sim.applySingleGate(q0, 'H');
    sim.applySingleGate(q1, 'H');
    sim.applySingleGate(q2, 'H');
    commands.push(`H q${q0}`, `H q${q1}`, `H q${q2}`);
  }

  return {
    encodedState: sim.cloneState(),
    commands,
  };
}

/**
 * Injects a single-qubit Pauli bit-flip (X) or phase-flip (Z) error onto targetQubit.
 */
export function injectQECError(
  sim: QuantumSimulator,
  targetQubit: number,
  errorGate: 'X' | 'Z'
): string {
  sim.applySingleGate(targetQubit, errorGate);
  return `${errorGate} q${targetQubit}`;
}

/**
 * Measures the 2-bit stabilizer syndrome (Z0Z1, Z1Z2 for bit-flip; X0X1, X1X2 for phase-flip),
 * projects the statevector onto the dominant syndrome subspace, and applies the self-correcting
 * recovery gate (X or Z) to restore the encoded state.
 */
export function measureSyndromeAndCorrect(
  sim: QuantumSimulator,
  codeType: QECCodeType,
  qubits: [number, number, number] = [0, 1, 2],
  referenceEncodedState?: Float64Array
): QECReport {
  const [q0, q1, q2] = qubits;
  const fidelityBefore = referenceEncodedState
    ? computeStateFidelity(referenceEncodedState, sim.state)
    : 1;

  // For phase-flip code, transform X-basis parity checks into Z-basis via H on all 3 qubits
  if (codeType === 'phaseflip') {
    sim.applySingleGate(q0, 'H');
    sim.applySingleGate(q1, 'H');
    sim.applySingleGate(q2, 'H');
  }

  const n = sim.numQubits;
  const mask0 = 1 << (n - 1 - q0);
  const mask1 = 1 << (n - 1 - q1);
  const mask2 = 1 << (n - 1 - q2);

  // Accumulate probability per syndrome class: idx = (s0 << 1) | s1
  // s0 = b0 ^ b1, s1 = b1 ^ b2
  const syndromeProbs = [0, 0, 0, 0];
  const dim = sim.dimension;
  const s = sim.state;

  for (let i = 0; i < dim; i++) {
    const b0 = (i & mask0) !== 0 ? 1 : 0;
    const b1 = (i & mask1) !== 0 ? 1 : 0;
    const b2 = (i & mask2) !== 0 ? 1 : 0;
    const s0 = b0 ^ b1;
    const s1 = b1 ^ b2;
    const p = s[2 * i] * s[2 * i] + s[2 * i + 1] * s[2 * i + 1];
    syndromeProbs[(s0 << 1) | s1] += p;
  }

  let bestSyndrome = 0;
  let bestProb = -1;
  for (let syn = 0; syn < 4; syn++) {
    if (syndromeProbs[syn] > bestProb) {
      bestProb = syndromeProbs[syn];
      bestSyndrome = syn;
    }
  }

  // Collapse onto the dominant syndrome subspace
  for (let i = 0; i < dim; i++) {
    const b0 = (i & mask0) !== 0 ? 1 : 0;
    const b1 = (i & mask1) !== 0 ? 1 : 0;
    const b2 = (i & mask2) !== 0 ? 1 : 0;
    const syn = ((b0 ^ b1) << 1) | (b1 ^ b2);
    if (syn !== bestSyndrome) {
      s[2 * i] = 0;
      s[2 * i + 1] = 0;
    }
  }
  sim.normalize();

  // Transform back from Z-basis to X-basis if phase-flip code
  if (codeType === 'phaseflip') {
    sim.applySingleGate(q0, 'H');
    sim.applySingleGate(q1, 'H');
    sim.applySingleGate(q2, 'H');
  }

  const s0 = (bestSyndrome >> 1) & 1;
  const s1 = bestSyndrome & 1;

  // Lookup table:
  // 00 -> no error
  // 10 -> q0 flipped
  // 11 -> q1 flipped
  // 01 -> q2 flipped
  let corruptedQubit: number | null = null;
  if (bestSyndrome === 0b10) corruptedQubit = q0;
  else if (bestSyndrome === 0b11) corruptedQubit = q1;
  else if (bestSyndrome === 0b01) corruptedQubit = q2;

  let correctedGate: 'X' | 'Z' | 'NONE' = 'NONE';
  if (corruptedQubit !== null) {
    correctedGate = codeType === 'bitflip' ? 'X' : 'Z';
    sim.applySingleGate(corruptedQubit, correctedGate);
  }

  const fidelityAfter = referenceEncodedState
    ? computeStateFidelity(referenceEncodedState, sim.state)
    : 1;

  const summary =
    corruptedQubit === null
      ? `Syndrome ${s0}${s1}: Code space intact (Fidelity ${(fidelityAfter * 100).toFixed(1)}%)`
      : `Syndrome ${s0}${s1}: Detected error on q${corruptedQubit} → Applied ${correctedGate} q${corruptedQubit} (Fidelity ${(fidelityBefore * 100).toFixed(1)}% → ${(fidelityAfter * 100).toFixed(1)}%)`;

  return {
    codeType,
    qubits,
    syndromeBits: [s0, s1],
    corruptedQubit,
    correctedGate,
    fidelityBefore,
    fidelityAfter,
    summary,
  };
}

/**
 * Evaluates a step in the open (1-2-4-8-7-5) or closed (1-4-2-8-5-7) vortex sequence.
 */
export function getVortexStep(mode: VortexSequenceMode, stepIndex: number): VortexStepInfo {
  const seq = mode === 'open' ? OPEN_VORTEX_SEQUENCE : CLOSED_VORTEX_SEQUENCE;
  const len = seq.length;
  const idx = ((Math.floor(stepIndex) % len) + len) % len;
  const nextIdx = (idx + 1) % len;
  const digit = seq[idx];
  const nextDigit = seq[nextIdx];
  const angleRad = ((digit - 1) / 9) * Math.PI * 2;
  const harmonicRatio = digit / 9;

  return {
    mode,
    stepIndex: idx,
    digit,
    nextDigit,
    angleRad,
    harmonicRatio,
  };
}

/**
 * Maps an RF/MHz bandwidth setting (0.1–1200 MHz) and phase difference (radians)
 * to a normalized RGB spectral color and destructive cancellation factor in [0, 1].
 * At phaseDiffRad = PI, constructiveGain drops to 0 (full phase cancellation).
 */
export function frequencyMhzToSpectralColor(
  freqMhz: number,
  phaseDiffRad: number
): { r: number; g: number; b: number; constructiveGain: number; bandLabel: string } {
  const clamped = Math.max(0.1, Math.min(1200, freqMhz));
  // Logarithmic normalized position across RF -> visible -> UV visualization scale
  const t = Math.log10(clamped / 0.1) / Math.log10(1200 / 0.1);

  // Smooth rainbow spectrum from deep red/amber -> emerald -> cyan -> blue -> UV violet
  const hueStop = Math.max(0, Math.min(1, t));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hueStop < 0.25) {
    const k = hueStop / 0.25;
    r = 1.0;
    g = 0.25 + 0.65 * k;
    b = 0.08;
  } else if (hueStop < 0.5) {
    const k = (hueStop - 0.25) / 0.25;
    r = 1.0 - 0.85 * k;
    g = 0.9;
    b = 0.1 + 0.65 * k;
  } else if (hueStop < 0.78) {
    const k = (hueStop - 0.5) / 0.28;
    r = 0.15 * (1 - k) + 0.22 * k;
    g = 0.9 - 0.55 * k;
    b = 0.75 + 0.25 * k;
  } else {
    const k = (hueStop - 0.78) / 0.22;
    r = 0.22 + 0.52 * k;
    g = 0.35 - 0.2 * k;
    b = 1.0;
  }

  const constructiveGain = 0.5 * (1 + Math.cos(phaseDiffRad));
  const bandLabel =
    t < 0.35 ? 'Low RF Band' : t < 0.72 ? 'Visible Harmonic Band' : 'Ultraviolet Spectral Band';

  return {
    r: r * constructiveGain,
    g: g * constructiveGain,
    b: b * constructiveGain,
    constructiveGain,
    bandLabel,
  };
}
