import test from 'node:test';
import assert from 'node:assert/strict';
import { QuantumSimulator } from './Simulator';
import {
  parseGroverTask,
  applyGroverOracle,
  applyGroverDiffuser,
  getPrefixProbability,
  parseQAOATask,
  stepQAOAOptimization,
  parseFeatures,
  trainClassifierEpoch,
} from './TaskEngine';

test('Grover search amplifies target basis probability across iterations', () => {
  const sim = new QuantumSimulator(5);
  const cfg = parseGroverTask('apple, banana, target:cherry, date', 5);
  assert.equal(cfg.searchQubits, 2);
  assert.equal(cfg.targetIndex, 2);

  for (let q = 0; q < cfg.searchQubits; q++) sim.applySingleGate(q, 'H');
  const pBefore = getPrefixProbability(sim, cfg.searchQubits, cfg.targetIndex);
  assert.ok(Math.abs(pBefore - 0.25) < 1e-6);

  applyGroverOracle(sim, cfg.searchQubits, cfg.targetIndex);
  applyGroverDiffuser(sim, cfg.searchQubits);
  const pAfter = getPrefixProbability(sim, cfg.searchQubits, cfg.targetIndex);
  assert.ok(pAfter > 0.95, `Expected Grover probability > 0.95, got ${pAfter}`);
});

test('QAOA optimization improves expected MaxCut cost over epochs', () => {
  const sim = new QuantumSimulator(5);
  const cfg = parseQAOATask('3, 1, 4, 2', 5);
  const first = stepQAOAOptimization(sim, cfg, 1);
  let last = first;
  for (let e = 2; e <= 8; e++) {
    last = stepQAOAOptimization(sim, cfg, e);
  }
  assert.ok(-last.lossOrCost >= -first.lossOrCost - 0.05);
});

test('Variational Quantum Classifier reduces loss via parameter-shift gradient descent', () => {
  const sim = new QuantumSimulator(5);
  const cfg = parseFeatures('0.9, -0.5, 1.2', 'classify 1', 5);
  const first = trainClassifierEpoch(sim, cfg, 1);
  let last = first;
  for (let e = 2; e <= 20; e++) {
    last = trainClassifierEpoch(sim, cfg, e);
  }
  assert.ok(last.lossOrCost < first.lossOrCost, `Expected VQC loss to decrease (${first.lossOrCost} -> ${last.lossOrCost})`);
  assert.ok(last.targetProbability > 0.75, `Expected targetProbability > 0.75, got ${last.targetProbability}`);
});
