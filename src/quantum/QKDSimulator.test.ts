import test from 'node:test';
import assert from 'node:assert/strict';

import { QuantumSimulator } from './Simulator';
import {
  simulateQKDExchange,
  encryptOtpDemo,
  buildRateDistanceCurve,
  sampleCrossSection1D,
} from './QKDSimulator';

test('BB84 detects intercept-resend eavesdropping via >11% QBER and aborts', () => {
  const clean = simulateQKDExchange({
    protocol: 'bb84',
    distanceKm: 25,
    eveRate: 0,
    attackMode: 'none',
  });
  assert.equal(clean.aborted, false);
  assert.equal(clean.compromisedBySideChannel, false);
  assert.ok(clean.qber < 0.05);
  assert.ok(clean.secureRateBps > 0);

  const attacked = simulateQKDExchange({
    protocol: 'bb84',
    distanceKm: 25,
    eveRate: 0.85,
    attackMode: 'intercept_resend',
  });
  assert.equal(attacked.aborted, true);
  assert.ok(attacked.qber > 0.11);
  assert.equal(attacked.secureRateBps, 0);
  assert.equal(attacked.statusLabel, 'ABORT (QBER / BELL)');
});

test('Decoy-State BB84 exposes PNS attack while plain BB84 leaks silently', () => {
  const plainPns = simulateQKDExchange({
    protocol: 'bb84',
    distanceKm: 50,
    eveRate: 0.7,
    attackMode: 'pns',
  });
  assert.equal(plainPns.compromisedBySideChannel, true);
  assert.equal(plainPns.statusLabel, 'SIDE-CHANNEL COMPROMISED');

  const decoyPns = simulateQKDExchange({
    protocol: 'decoy_bb84',
    distanceKm: 50,
    eveRate: 0.7,
    attackMode: 'pns',
  });
  assert.equal(decoyPns.compromisedBySideChannel, false);
  assert.equal(decoyPns.aborted, true);
  assert.ok(decoyPns.qber > decoyPns.qberThreshold);
});

test('E91 shows CHSH violation S > 2 cleanly and drops S <= 2 under Eve intercept', () => {
  const clean = simulateQKDExchange({
    protocol: 'e91',
    distanceKm: 20,
    eveRate: 0,
    attackMode: 'none',
  });
  assert.ok(clean.chshS !== null && clean.chshS > 2.6);
  assert.equal(clean.aborted, false);

  const attacked = simulateQKDExchange({
    protocol: 'e91',
    distanceKm: 20,
    eveRate: 0.9,
    attackMode: 'intercept_resend',
  });
  assert.ok(attacked.chshS !== null && attacked.chshS <= 2.02);
  assert.equal(attacked.aborted, true);
});

test('MDI-QKD resists detector blinding while TF-QKD outperforms PLOB bound at 254 km', () => {
  const bb84Blinded = simulateQKDExchange({
    protocol: 'bb84',
    distanceKm: 40,
    eveRate: 0.75,
    attackMode: 'detector_blinding',
  });
  assert.equal(bb84Blinded.compromisedBySideChannel, true);

  const mdiBlinded = simulateQKDExchange({
    protocol: 'mdi_qkd',
    distanceKm: 40,
    eveRate: 0.75,
    attackMode: 'detector_blinding',
  });
  assert.equal(mdiBlinded.compromisedBySideChannel, false);
  assert.equal(mdiBlinded.aborted, false);

  const tf254 = simulateQKDExchange({
    protocol: 'tf_qkd',
    distanceKm: 254,
    eveRate: 0,
    attackMode: 'none',
  });
  assert.equal(tf254.aborted, false);
  assert.equal(tf254.beatsPlob, true);
  assert.ok(tf254.secureRateBps > tf254.plobBoundBps);

  const curve = buildRateDistanceCurve('tf_qkd');
  assert.equal(curve.length, 8);
});

test('OTP preview & 1D cross-section sampler respond deterministically to quantum state', () => {
  const cipher = encryptOtpDemo('QUANTUM', 'A5F2C109B311');
  assert.ok(cipher.split(' ').length === 7);
  assert.equal(encryptOtpDemo('QUANTUM', 'ABORTED (KEY DISCARDED)'), '—');

  const sim = new QuantumSimulator(5);
  sim.applySingleGate(0, 'H');
  const basis = sim.getTopBasisStates(16);
  const samples = sampleCrossSection1D(basis, 0.25, 420, 0, 32);
  assert.equal(samples.length, 32);
  assert.ok(samples.some((s) => s.density > 0.1));
});
