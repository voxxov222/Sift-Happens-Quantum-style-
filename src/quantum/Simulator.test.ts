import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QuantumSimulator,
  getSingleQubitUnitary,
  decomposeUnitaryAxisAngle,
  buildFractionalUnitary,
} from './Simulator';

test('initializes |00000> state with unit norm and north pole Bloch vector', () => {
  const sim = new QuantumSimulator(5);
  assert.equal(sim.dimension, 32);
  const probs = sim.getProbabilities();
  assert.equal(probs[0], 1);
  for (let i = 1; i < probs.length; i++) assert.equal(probs[i], 0);

  const q0 = sim.getReducedState(0);
  assert.ok(Math.abs(q0.rz - 1) < 1e-6);
  assert.ok(Math.abs(q0.length - 1) < 1e-6);
  assert.ok(Math.abs(q0.theta) < 1e-6);
});

test('H, X, Y, Z, S, T gates evolve Bloch vector accurately', () => {
  const sim = new QuantumSimulator(3);
  sim.applySingleGate(0, 'H');
  let q0 = sim.getReducedState(0);
  assert.ok(Math.abs(q0.rx - 1) < 1e-6);
  assert.ok(Math.abs(q0.rz) < 1e-6);

  sim.applySingleGate(0, 'S');
  q0 = sim.getReducedState(0);
  assert.ok(Math.abs(q0.ry - 1) < 1e-6);
  assert.ok(Math.abs(q0.rx) < 1e-6);

  sim.applySingleGate(1, 'X');
  const q1 = sim.getReducedState(1);
  assert.ok(Math.abs(q1.rz + 1) < 1e-6);
});

test('fractional SU(2) decomposition reproduces full gate at t=1 and half rotation at t=0.5', () => {
  const uH = getSingleQubitUnitary('H');
  const decomp = decomposeUnitaryAxisAngle(uH);
  const half = buildFractionalUnitary(decomp, 0.5);
  const full = buildFractionalUnitary(decomp, 1.0);

  const simHalf = new QuantumSimulator(2);
  simHalf.applyUnitary(0, half);
  simHalf.applyUnitary(0, half);
  assert.ok(Math.abs(simHalf.getReducedState(0).rx - 1) < 1e-6);

  const simFull = new QuantumSimulator(2);
  simFull.applyUnitary(0, full);
  assert.ok(Math.abs(simFull.getReducedState(0).rx - 1) < 1e-6);
});

test('Bell pair yields maximally entangled matrix=1.0 and reduced Bloch length=0', () => {
  const sim = new QuantumSimulator(5);
  sim.applySingleGate(0, 'H');
  sim.applyCNOT(0, 1);

  const r0 = sim.getReducedState(0);
  const r1 = sim.getReducedState(1);
  assert.ok(r0.length < 1e-6);
  assert.ok(r1.length < 1e-6);
  assert.ok(Math.abs(r0.purity - 0.5) < 1e-6);
  assert.ok(Math.abs(r0.entropy - 1) < 1e-6);

  const ent = sim.getEntanglementMatrix();
  assert.ok(Math.abs(ent[0][1] - 1) < 1e-6);
  assert.ok(ent[0][2] < 1e-6);
});

test('Toffoli gate flips target only when both controls are |1>', () => {
  const sim = new QuantumSimulator(3);
  sim.applySingleGate(0, 'X');
  sim.applySingleGate(1, 'X');
  sim.applyToffoli(0, 1, 2);
  const probs = sim.getProbabilities();
  assert.ok(Math.abs(probs[7] - 1) < 1e-6); // |111>
});

test('Born-rule measurement collapses Bell pair consistently across entangled partner', () => {
  const sim = new QuantumSimulator(2);
  sim.applySingleGate(0, 'H');
  sim.applyCNOT(0, 1);

  // randomUnit = 0.8 >= p0 (0.5) => collapses q0 to |1>
  const res = sim.measureQubit(0, 0.8);
  assert.equal(res.outcome, 1);
  assert.ok(Math.abs(sim.getReducedState(0).rz + 1) < 1e-6);
  assert.ok(Math.abs(sim.getReducedState(1).rz + 1) < 1e-6);
});

test('Influence mode probability nudge renormalizes and propagates through entanglement', () => {
  const sim = new QuantumSimulator(2);
  sim.applySingleGate(0, 'H');
  sim.applyCNOT(0, 1); // 0.5 |00> + 0.5 |11>

  // Nudge |11> (index 3) to 0.80 probability
  sim.nudgeBasisProbability(3, 0.8);
  const probs = sim.getProbabilities();
  assert.ok(Math.abs(probs[3] - 0.8) < 1e-6);
  assert.ok(Math.abs(probs[0] - 0.2) < 1e-6);
  // Entangled partner q1 probability of |1> also shifts to 0.80
  assert.ok(Math.abs(sim.getReducedState(1).prob1 - 0.8) < 1e-6);
});

test('purity and entropy respond to decoherence and Bloch vectors shrink toward origin', () => {
  const sim = new QuantumSimulator(3);
  // Initial state is pure |000>
  assert.strictEqual(sim.getPurity(), 1.0);
  assert.strictEqual(sim.getEntropy(), 0.0);
  assert.strictEqual(sim.getReducedState(0).length, 1.0);

  // Apply noise / decoherence
  sim.setDecoherenceLevel(0.6);
  const noisyPurity = sim.getPurity();
  const noisyEntropy = sim.getEntropy();
  const noisyVector = sim.getReducedState(0);

  assert.ok(noisyPurity < 1.0, `Purity should drop below 1.0, got ${noisyPurity}`);
  assert.ok(noisyEntropy > 0.0, `Entropy should increase above 0.0, got ${noisyEntropy}`);
  assert.ok(noisyVector.length < 1.0, `Bloch vector length should shrink below 1.0, got ${noisyVector.length}`);
  assert.ok(noisyVector.length > 0.1, `Bloch vector length should be scaled by decoherence damp factor`);

  // Max noise
  sim.setDecoherenceLevel(0.95);
  const maxNoiseVector = sim.getReducedState(0);
  assert.ok(maxNoiseVector.length < noisyVector.length, 'Bloch vector should shrink further with higher decoherence');
});

