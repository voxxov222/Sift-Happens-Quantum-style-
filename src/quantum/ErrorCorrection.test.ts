import test from 'node:test';
import assert from 'node:assert/strict';

import { QuantumSimulator } from './Simulator';
import {
  OPEN_VORTEX_SEQUENCE,
  CLOSED_VORTEX_SEQUENCE,
  computeStateFidelity,
  encodeQECBlock,
  injectQECError,
  measureSyndromeAndCorrect,
  getVortexStep,
  frequencyMhzToSpectralColor,
} from './ErrorCorrection';

test('3-qubit Bit-Flip QEC encodes superposition and self-corrects X errors on q0, q1, q2', () => {
  const sim = new QuantumSimulator(5);
  // Put q0 into arbitrary non-trivial superposition Ry(1.1) -> Rz(0.7)
  sim.setQubitStateAngles(0, 1.1, 0.7, false);
  const { encodedState } = encodeQECBlock(sim, 'bitflip', [0, 1, 2]);

  assert.ok(computeStateFidelity(encodedState, sim.state) > 0.9999);

  for (const targetQ of [0, 1, 2]) {
    sim.restoreState(encodedState);
    injectQECError(sim, targetQ, 'X');
    const preFid = computeStateFidelity(encodedState, sim.state);
    assert.ok(preFid < 0.1, `Expected X error on q${targetQ} to drop fidelity, got ${preFid}`);

    const report = measureSyndromeAndCorrect(sim, 'bitflip', [0, 1, 2], encodedState);
    assert.equal(report.corruptedQubit, targetQ);
    assert.equal(report.correctedGate, 'X');
    assert.ok(
      report.fidelityAfter > 0.9999,
      `Expected full recovery after correcting q${targetQ}, got ${report.fidelityAfter}`
    );
  }
});

test('3-qubit Phase-Flip QEC encodes and self-corrects Z errors on q0, q1, q2', () => {
  const sim = new QuantumSimulator(5);
  sim.setQubitStateAngles(0, 0.9, 0.4, false);
  const { encodedState } = encodeQECBlock(sim, 'phaseflip', [0, 1, 2]);

  for (const targetQ of [0, 1, 2]) {
    sim.restoreState(encodedState);
    injectQECError(sim, targetQ, 'Z');
    const report = measureSyndromeAndCorrect(sim, 'phaseflip', [0, 1, 2], encodedState);
    assert.equal(report.corruptedQubit, targetQ);
    assert.equal(report.correctedGate, 'Z');
    assert.ok(
      report.fidelityAfter > 0.9999,
      `Expected phase-flip recovery on q${targetQ}, got ${report.fidelityAfter}`
    );
  }
});

test('Vortex sequences cycle open 1-2-4-8-7-5 and closed 1-4-2-8-5-7 cleanly', () => {
  assert.deepEqual([...OPEN_VORTEX_SEQUENCE], [1, 2, 4, 8, 7, 5]);
  assert.deepEqual([...CLOSED_VORTEX_SEQUENCE], [1, 4, 2, 8, 5, 7]);

  const openDigits = Array.from({ length: 6 }, (_, i) => getVortexStep('open', i).digit);
  const closedDigits = Array.from({ length: 6 }, (_, i) => getVortexStep('closed', i).digit);
  assert.deepEqual(openDigits, [1, 2, 4, 8, 7, 5]);
  assert.deepEqual(closedDigits, [1, 4, 2, 8, 5, 7]);
  assert.equal(getVortexStep('open', 5).nextDigit, 1);
  assert.equal(getVortexStep('closed', 5).nextDigit, 1);
});

test('MHz spectral mapping cancels color cleanly at pi phase difference', () => {
  const constructive = frequencyMhzToSpectralColor(950, 0);
  const destructive = frequencyMhzToSpectralColor(950, Math.PI);

  assert.equal(constructive.bandLabel, 'Ultraviolet Spectral Band');
  assert.ok(constructive.constructiveGain > 0.999);
  assert.ok(constructive.b > 0.9);
  assert.ok(destructive.constructiveGain < 1e-6);
  assert.ok(destructive.r < 1e-6 && destructive.g < 1e-6 && destructive.b < 1e-6);
});
