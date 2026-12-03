import { QuantumSimulator } from './Simulator';

export type TaskMode = 'grover' | 'qaoa' | 'classifier';

export interface TaskEpochMetrics {
  epoch: number;
  lossOrCost: number;
  targetProbability: number;
  summary: string;
  commands: string[];
}

export interface GroverConfig {
  searchQubits: number;
  targetIndex: number;
  targetLabel: string;
  options: string[];
  optimalIterations: number;
}

export interface QAOAConfig {
  numActiveQubits: number;
  weights: number[];
  gamma: number;
  beta: number;
}

export interface ClassifierConfig {
  features: number[];
  weights: number[];
  targetClass: number;
  learningRate: number;
}

/**
 * Parses natural text or numeric task inputs into concrete Grover search targets.
 */
export function parseGroverTask(taskText: string, maxQubits: number): GroverConfig {
  const searchQubits = Math.max(2, Math.min(4, maxQubits));
  const capacity = 1 << searchQubits;

  const trimmed = taskText.trim();
  // Check comma-separated options like "apple, banana, target:cherry, date"
  const rawItems = trimmed
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawItems.length >= 2) {
    const options = rawItems.slice(0, capacity);
    let targetIndex = options.findIndex((item) => /^(target:|[*!])/i.test(item));
    if (targetIndex < 0) {
      // Deterministically hash text to an option if no explicit marker
      targetIndex = hashString(trimmed) % options.length;
    }
    const cleanOptions = options.map((o) => o.replace(/^(target:|[*!])\s*/i, '').trim());
    const neededQubits = Math.max(2, Math.min(4, Math.ceil(Math.log2(cleanOptions.length))));
    const N = 1 << neededQubits;
    const optimalIterations = Math.max(1, Math.round((Math.PI / 4) * Math.sqrt(N)));
    return {
      searchQubits: neededQubits,
      targetIndex,
      targetLabel: cleanOptions[targetIndex] ?? `Option ${targetIndex}`,
      options: cleanOptions,
      optimalIterations,
    };
  }

  // Numeric target like "5" or "find 3"
  const numMatch = trimmed.match(/(\d+)/);
  const N = 1 << searchQubits;
  const targetIndex = numMatch ? Number(numMatch[1]) % N : hashString(trimmed || 'quantum') % N;
  const options = Array.from({ length: N }, (_, i) => `Option ${i}`);
  const optimalIterations = Math.max(1, Math.round((Math.PI / 4) * Math.sqrt(N)));

  return {
    searchQubits,
    targetIndex,
    targetLabel: `|${targetIndex.toString(2).padStart(searchQubits, '0')}⟩`,
    options,
    optimalIterations,
  };
}

/**
 * Applies a multi-controlled Z phase flip onto basis states matching `targetIndex`
 * across qubits [0 .. searchQubits - 1] (leaving ancilla/remaining qubits intact).
 */
export function applyGroverOracle(
  sim: QuantumSimulator,
  searchQubits: number,
  targetIndex: number
): void {
  const n = sim.numQubits;
  const shift = n - searchQubits;
  const s = sim.state;
  for (let i = 0; i < sim.dimension; i++) {
    const prefix = i >> shift;
    if (prefix === targetIndex) {
      s[2 * i] = -s[2 * i];
      s[2 * i + 1] = -s[2 * i + 1];
    }
  }
}

/**
 * Applies the Grover diffusion operator 2|s><s| - I across qubits [0 .. searchQubits - 1].
 */
export function applyGroverDiffuser(sim: QuantumSimulator, searchQubits: number): void {
  for (let q = 0; q < searchQubits; q++) sim.applySingleGate(q, 'H');
  for (let q = 0; q < searchQubits; q++) sim.applySingleGate(q, 'X');

  // Phase flip |11...1> on searchQubits
  const n = sim.numQubits;
  const shift = n - searchQubits;
  const allOnes = (1 << searchQubits) - 1;
  for (let i = 0; i < sim.dimension; i++) {
    if ((i >> shift) === allOnes) {
      sim.state[2 * i] = -sim.state[2 * i];
      sim.state[2 * i + 1] = -sim.state[2 * i + 1];
    }
  }

  for (let q = 0; q < searchQubits; q++) sim.applySingleGate(q, 'X');
  for (let q = 0; q < searchQubits; q++) sim.applySingleGate(q, 'H');
}

export function getPrefixProbability(
  sim: QuantumSimulator,
  activeQubits: number,
  prefixVal: number
): number {
  const shift = sim.numQubits - activeQubits;
  let prob = 0;
  for (let i = 0; i < sim.dimension; i++) {
    if ((i >> shift) === prefixVal) {
      prob += sim.state[2 * i] ** 2 + sim.state[2 * i + 1] ** 2;
    }
  }
  return prob;
}

/**
 * Parses QAOA edge weights from task text (e.g. "3, 1, 4, 2") and runs variational MaxCut QAOA.
 */
export function parseQAOATask(taskText: string, maxQubits: number): QAOAConfig {
  const nums = (taskText.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter(Number.isFinite);
  const numActiveQubits = Math.max(3, Math.min(5, maxQubits));
  const weights =
    nums.length >= 2 ? nums.slice(0, numActiveQubits) : [1.8, 1.2, 2.4, 1.5, 0.9].slice(0, numActiveQubits);

  return {
    numActiveQubits,
    weights,
    gamma: 0.45,
    beta: 0.35,
  };
}

export function evaluateQAOACost(
  sim: QuantumSimulator,
  numActiveQubits: number,
  weights: number[]
): number {
  // Ring MaxCut Hamiltonian: H_C = sum_e w_e * 0.5 * (1 - Z_i Z_j)
  let expectedCut = 0;
  const probs = sim.getProbabilities();
  const n = sim.numQubits;

  for (let idx = 0; idx < sim.dimension; idx++) {
    const p = probs[idx];
    if (p < 1e-10) continue;
    let cutVal = 0;
    for (let q = 0; q < numActiveQubits; q++) {
      const next = (q + 1) % numActiveQubits;
      const bitA = (idx >> (n - 1 - q)) & 1;
      const bitB = (idx >> (n - 1 - next)) & 1;
      const w = weights[q % weights.length] ?? 1;
      if (bitA !== bitB) cutVal += w;
    }
    expectedCut += p * cutVal;
  }
  return expectedCut;
}

export function runQAOACircuit(
  sim: QuantumSimulator,
  config: QAOAConfig,
  gamma: number,
  beta: number
): void {
  sim.reset();
  const m = config.numActiveQubits;
  for (let q = 0; q < m; q++) {
    sim.applySingleGate(q, 'H');
  }
  // Problem unitary exp(-i * gamma * w_ij * Z_i Z_j) implemented as CNOT-Rz-CNOT
  for (let q = 0; q < m; q++) {
    const next = (q + 1) % m;
    const w = config.weights[q % config.weights.length] ?? 1;
    sim.applyCNOT(q, next);
    sim.applySingleGate(next, 'Rz', 2 * gamma * w);
    sim.applyCNOT(q, next);
  }
  // Mixer unitary exp(-i * beta * sum X_q)
  for (let q = 0; q < m; q++) {
    sim.applySingleGate(q, 'Rx', 2 * beta);
  }
}

export function stepQAOAOptimization(
  sim: QuantumSimulator,
  config: QAOAConfig,
  epoch: number
): TaskEpochMetrics {
  const lr = 0.14 / (1 + epoch * 0.12);
  const eps = 0.08;

  const evalAt = (g: number, b: number) => {
    runQAOACircuit(sim, config, g, b);
    return evaluateQAOACost(sim, config.numActiveQubits, config.weights);
  };

  const gPlus = evalAt(config.gamma + eps, config.beta);
  const gMinus = evalAt(config.gamma - eps, config.beta);
  const bPlus = evalAt(config.gamma, config.beta + eps);
  const bMinus = evalAt(config.gamma, config.beta - eps);

  // Maximize expected MaxCut value (loss = -expectedCut)
  const dGamma = (gPlus - gMinus) / (2 * eps);
  const dBeta = (bPlus - bMinus) / (2 * eps);

  config.gamma += lr * dGamma;
  config.beta += lr * dBeta;

  runQAOACircuit(sim, config, config.gamma, config.beta);
  const cut = evaluateQAOACost(sim, config.numActiveQubits, config.weights);

  // Find dominant bitstring probability
  const probs = sim.getProbabilities();
  let bestP = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] > bestP) bestP = probs[i];
  }

  return {
    epoch,
    lossOrCost: -cut,
    targetProbability: bestP,
    summary: `QAOA Epoch ${epoch}: ⟨Cut⟩=${cut.toFixed(3)} γ=${config.gamma.toFixed(2)} β=${config.beta.toFixed(2)}`,
    commands: [`# QAOA γ=${config.gamma.toFixed(2)} β=${config.beta.toFixed(2)}`, `H q0..q${config.numActiveQubits - 1}`],
  };
}

/**
 * Variational Quantum Classifier (VQC) using exact parameter-shift gradient descent.
 * Maps a multi-dimensional feature vector x into Ry(x_i), Rz(x_i) rotations, applies a
 * 2-layer parameterized ansatz with CNOT entanglement, and trains with parameter-shift rule.
 */
export function parseFeatures(featureText: string, taskText: string, numQubits: number): ClassifierConfig {
  const m = Math.max(2, Math.min(4, numQubits));
  const rawNums = (featureText.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter(Number.isFinite);
  const features = Array.from({ length: m }, (_, i) => rawNums[i] ?? (i % 2 === 0 ? 0.9 : -0.6));

  // Determine target class (0 or 1) from taskText or feature parity/norm
  let targetClass = 1;
  if (/\b0\b|class\s*a|negative/i.test(taskText)) targetClass = 0;
  else if (/\b1\b|class\s*b|positive/i.test(taskText)) targetClass = 1;
  else targetClass = features.reduce((acc, v) => acc + v, 0) >= 0 ? 1 : 0;

  // 2 trainable parameters per active qubit (Ry, Rz) + 2 readout parameters on q0 (Ry, Rz)
  const weights = Array.from({ length: m * 2 + 2 }, (_, i) => ((i % 3) - 1) * 0.35 + 0.35);

  return {
    features,
    weights,
    targetClass,
    learningRate: 0.85,
  };
}

export function runClassifierCircuit(
  sim: QuantumSimulator,
  features: number[],
  weights: number[]
): void {
  sim.reset();
  const m = features.length;
  // Feature encoding
  for (let q = 0; q < m; q++) {
    sim.applySingleGate(q, 'Ry', features[q]);
    sim.applySingleGate(q, 'Rz', features[q] * 0.7);
  }
  // Entanglement ring
  for (let q = 0; q < m - 1; q++) {
    sim.applyCNOT(q, q + 1);
  }
  // Trainable variational layer
  for (let q = 0; q < m; q++) {
    sim.applySingleGate(q, 'Ry', weights[q * 2]);
    sim.applySingleGate(q, 'Rz', weights[q * 2 + 1]);
  }
  // Final entangler into readout qubit q0 + readout rotation
  for (let q = m - 1; q >= 1; q--) {
    sim.applyCNOT(q, 0);
  }
  sim.applySingleGate(0, 'Ry', weights[m * 2] ?? 0);
  sim.applySingleGate(0, 'Rz', weights[m * 2 + 1] ?? 0);
}

export function computeClassifierLoss(
  sim: QuantumSimulator,
  targetClass: number
): { loss: number; probTarget: number } {
  const q0 = sim.getReducedState(0);
  const probTarget = targetClass === 1 ? q0.prob1 : q0.prob0;
  // Squared error loss L = (1 - P(target))^2 so gradient is smooth and bounded
  const diff = 1 - probTarget;
  return { loss: diff * diff, probTarget };
}

/**
 * Performs 1 epoch of exact parameter-shift gradient descent:
 * d<Z0>/dtheta_k = (<Z0>(theta_k + pi/2) - <Z0>(theta_k - pi/2)) / 2
 */
export function trainClassifierEpoch(
  sim: QuantumSimulator,
  config: ClassifierConfig,
  epoch: number
): TaskEpochMetrics {
  const shift = Math.PI / 2;
  const grads = new Array<number>(config.weights.length).fill(0);

  // Compute current readout expectation
  runClassifierCircuit(sim, config.features, config.weights);
  const curState = sim.getReducedState(0);
  const curProb = config.targetClass === 1 ? curState.prob1 : curState.prob0;

  for (let k = 0; k < config.weights.length; k++) {
    const orig = config.weights[k];

    config.weights[k] = orig + shift;
    runClassifierCircuit(sim, config.features, config.weights);
    const pPlus = config.targetClass === 1 ? sim.getReducedState(0).prob1 : sim.getReducedState(0).prob0;

    config.weights[k] = orig - shift;
    runClassifierCircuit(sim, config.features, config.weights);
    const pMinus = config.targetClass === 1 ? sim.getReducedState(0).prob1 : sim.getReducedState(0).prob0;

    config.weights[k] = orig;

    // Chain rule on L = (1 - P)^2 -> dL/dtheta = -2(1 - P) * dP/dtheta
    const dPdTheta = 0.5 * (pPlus - pMinus);
    grads[k] = -2 * (1 - curProb) * dPdTheta;
  }

  for (let k = 0; k < config.weights.length; k++) {
    config.weights[k] -= config.learningRate * grads[k];
  }

  runClassifierCircuit(sim, config.features, config.weights);
  const { loss, probTarget } = computeClassifierLoss(sim, config.targetClass);

  return {
    epoch,
    lossOrCost: loss,
    targetProbability: probTarget,
    summary: `VQC Epoch ${epoch}: Loss=${loss.toFixed(4)} P(|${config.targetClass}⟩)=${(probTarget * 100).toFixed(1)}%`,
    commands: [
      `Ry(${config.weights[0].toFixed(2)}) q0`,
      `Rz(${config.weights[1].toFixed(2)}) q0`,
    ],
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
