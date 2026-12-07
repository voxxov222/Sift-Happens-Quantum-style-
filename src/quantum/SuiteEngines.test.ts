import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCHSHExperiment,
  computeInterferometerState,
  runShorPeriodFinding,
} from './SuiteEngines';

test('CHSH experiment reaches Tsirelson bound ~2.8284 and violates classical bound 2.0', () => {
  const res = computeCHSHExperiment(0, Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4, 1.0);
  assert.ok(res.chshQuantum > 2.82 && res.chshQuantum <= 2.83, `Expected ~2.828, got ${res.chshQuantum}`);
  assert.strictEqual(res.bellViolated, true);
  assert.ok(res.chshLinearML <= 2.0);
  assert.strictEqual(res.matrix16x16.length, 256);
});

test('CHSH Bell violation disappears when visibility drops below 1/sqrt(2)', () => {
  const res = computeCHSHExperiment(0, Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4, 0.5);
  assert.ok(res.chshQuantum < 2.0);
  assert.strictEqual(res.bellViolated, false);
});

test('Interferometer satisfies wave-particle complementarity V^2 + D^2 = 1', () => {
  const resPure = computeInterferometerState(0, 0.0, 0.5);
  assert.ok(Math.abs(resPure.visibility - 1.0) < 1e-6);
  assert.ok(Math.abs(resPure.probD0 - 1.0) < 1e-6);
  assert.strictEqual(resPure.fringeProfile.length, 64);

  const resWhichWay = computeInterferometerState(0, 1.0, 0.5);
  assert.ok(Math.abs(resWhichWay.visibility - 0.0) < 1e-6);
  assert.ok(Math.abs(resWhichWay.probD0 - 0.5) < 1e-6);
  assert.ok(Math.abs(resWhichWay.probD1 - 0.5) < 1e-6);
});

test('Shor period finding factors 15 = 3 x 5 and 21 = 3 x 7 with 256-bin QFT', () => {
  const r15 = runShorPeriodFinding('15', 7);
  assert.strictEqual(r15.modulusN, 15);
  assert.strictEqual(r15.periodR, 4);
  assert.deepStrictEqual(r15.factors, [3, 5]);
  assert.strictEqual(r15.unlocked, true);
  assert.strictEqual(r15.qftBins256.length, 256);

  const r21 = runShorPeriodFinding('21', 2);
  assert.strictEqual(r21.modulusN, 21);
  assert.deepStrictEqual(r21.factors, [3, 7]);
  assert.strictEqual(r21.unlocked, true);
});
