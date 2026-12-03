import { BasisStateInfo } from './Simulator';

export type QKDProtocolId =
  | 'bb84'
  | 'decoy_bb84'
  | 'e91'
  | 'mdi_qkd'
  | 'tf_qkd'
  | 'cv_qkd'
  | 'di_qkd';

export type EveAttackMode = 'none' | 'intercept_resend' | 'pns' | 'detector_blinding';

export interface QKDProtocolMeta {
  id: QKDProtocolId;
  name: string;
  family: string;
  maxDistanceKm: number;
  qberThreshold: number;
  summary: string;
  mitigatesPns: boolean;
  mitigatesDetectorSideChannel: boolean;
  usesBellChsh: boolean;
}

export const QKD_PROTOCOLS: Record<QKDProtocolId, QKDProtocolMeta> = {
  bb84: {
    id: 'bb84',
    name: 'BB84 (Prepare & Measure)',
    family: 'DV-QKD',
    maxDistanceKm: 160,
    qberThreshold: 0.11,
    summary:
      'Conjugate bases (+/×); ~11% QBER bound. Weak coherent pulses without decoys leak multi-photon events to PNS.',
    mitigatesPns: false,
    mitigatesDetectorSideChannel: false,
    usesBellChsh: false,
  },
  decoy_bb84: {
    id: 'decoy_bb84',
    name: 'Decoy-State BB84',
    family: 'DV-QKD',
    maxDistanceKm: 220,
    qberThreshold: 0.11,
    summary:
      'Commercial standard: mixes signal + decoy pulse intensities to expose photon-number-splitting (PNS) attacks.',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: false,
    usesBellChsh: false,
  },
  e91: {
    id: 'e91',
    name: 'E91 (Ekert Entanglement)',
    family: 'Entanglement',
    maxDistanceKm: 180,
    qberThreshold: 0.11,
    summary:
      'Distributes entangled Bell pairs; security verified via CHSH inequality violation (S > 2, ideal 2√2 ≈ 2.83).',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: false,
    usesBellChsh: true,
  },
  mdi_qkd: {
    id: 'mdi_qkd',
    name: 'MDI-QKD (Untrusted Relay)',
    family: 'Measurement-Device-Independent',
    maxDistanceKm: 320,
    qberThreshold: 0.11,
    summary:
      'Both parties transmit to an untrusted central Bell analyzer, closing all detector side-channel vulnerabilities.',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: true,
    usesBellChsh: false,
  },
  tf_qkd: {
    id: 'tf_qkd',
    name: 'TF-QKD (Twin-Field)',
    family: 'Twin-Field',
    maxDistanceKm: 850,
    qberThreshold: 0.11,
    summary:
      'Single-photon interference at an untrusted central node scales as √η, breaking the point-to-point PLOB bound out to 254–1,000 km.',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: true,
    usesBellChsh: false,
  },
  cv_qkd: {
    id: 'cv_qkd',
    name: 'CV-QKD (Coherent Quadrature)',
    family: 'Continuous-Variable',
    maxDistanceKm: 120,
    qberThreshold: 0.08,
    summary:
      'Encodes (X, P) quadratures detected with standard telecom homodyne/heterodyne receivers; high short-range rate, strict excess-noise limit.',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: false,
    usesBellChsh: false,
  },
  di_qkd: {
    id: 'di_qkd',
    name: 'DI-QKD (Device-Independent)',
    family: 'Device-Independent',
    maxDistanceKm: 55,
    qberThreshold: 0.071,
    summary:
      'Zero trust in internal hardware; security relies solely on loophole-free CHSH Bell violation. Very sensitive to fiber loss.',
    mitigatesPns: true,
    mitigatesDetectorSideChannel: true,
    usesBellChsh: true,
  },
};

export interface QKDPulseEvent {
  round: number;
  aliceBit: 0 | 1;
  aliceBasis: '+' | '×';
  bobBasis: '+' | '×';
  sifted: boolean;
  eveTouched: boolean;
  error: boolean;
  photonCount: number;
}

export interface QKDSimulationInput {
  protocol: QKDProtocolId;
  distanceKm: number;
  eveRate: number; // 0..1
  attackMode: EveAttackMode;
  channelNoise?: number; // baseline optical noise 0..0.05
  seed?: number;
}

export interface QKDSimulationResult {
  protocol: QKDProtocolMeta;
  distanceKm: number;
  eveRate: number;
  attackMode: EveAttackMode;
  transmittance: number;
  qber: number;
  qberThreshold: number;
  chshS: number | null;
  rawRateBps: number;
  siftedRateBps: number;
  secureRateBps: number;
  plobBoundBps: number;
  beatsPlob: boolean;
  aborted: boolean;
  compromisedBySideChannel: boolean;
  statusLabel: 'SECURE KEY' | 'ABORT (QBER / BELL)' | 'SIDE-CHANNEL COMPROMISED';
  statusDetail: string;
  pulses: QKDPulseEvent[];
  siftedKeyBits: string;
  finalKeyHex: string;
}

function deterministicUnit(seed: number, step: number): number {
  const x = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Repeaterless PLOB secret-key capacity bound (bits/sec at 1 GHz clock) for 0.2 dB/km telecom fiber.
 */
export function computePlobRateBps(distanceKm: number, clockHz = 1e9): number {
  const lossDb = Math.max(0, distanceKm) * 0.2;
  const eta = Math.pow(10, -lossDb / 10);
  if (eta >= 0.999999) return clockHz;
  const bitsPerUse = -Math.log2(Math.max(1e-12, 1 - eta));
  return clockHz * bitsPerUse;
}

/**
 * Binary Shannon entropy H2(p).
 */
function binaryEntropy(p: number): number {
  const c = Math.max(1e-9, Math.min(1 - 1e-9, p));
  return -c * Math.log2(c) - (1 - c) * Math.log2(1 - c);
}

export function simulateQKDExchange(input: QKDSimulationInput): QKDSimulationResult {
  const meta = QKD_PROTOCOLS[input.protocol];
  const distanceKm = Math.max(1, Math.min(1000, input.distanceKm));
  const eveRate = Math.max(0, Math.min(1, input.eveRate));
  const attackMode = eveRate <= 0.001 ? 'none' : input.attackMode;
  const baseNoise = Math.max(0.004, Math.min(0.05, input.channelNoise ?? 0.012));
  const seed = input.seed ?? 42;

  const lossDb = distanceKm * 0.2; // standard 0.2 dB/km telecom fiber
  const eta = Math.pow(10, -lossDb / 10);
  const clockHz = 1e9; // 1 GHz pulse clock reference

  // Detection probability & protocol-specific transmittance scaling
  let effectiveEta = eta * 0.65;
  if (input.protocol === 'tf_qkd') {
    // Twin-field single-photon interference scales as sqrt(eta) rather than eta!
    effectiveEta = Math.sqrt(eta) * 0.14;
  } else if (input.protocol === 'mdi_qkd') {
    // Two-photon Bell measurement scales as eta with twin-path penalty
    effectiveEta = eta * 0.42;
  } else if (input.protocol === 'cv_qkd') {
    // Homodyne coherent states have high local-oscillator quantum efficiency at short reach, excess-noise cutoff past ~110km
    effectiveEta = distanceKm > 130 ? eta * 0.04 : eta * 0.85;
  } else if (input.protocol === 'di_qkd') {
    // Device-independent requires very high heralding/detection efficiency (>80%) so decays rapidly with fiber length
    effectiveEta = Math.pow(eta, 1.85) * 0.35;
  }

  // Dark count contribution increases apparent QBER at extreme distances
  const darkCountFloor = input.protocol === 'tf_qkd' ? 1.8e-7 : 1.5e-5;
  const lossErrorContribution = Math.min(0.35, darkCountFloor / Math.max(1e-9, effectiveEta + darkCountFloor));

  let eveErrorContribution = 0;
  let compromisedBySideChannel = false;
  let chshPenalty = 0;

  if (attackMode === 'intercept_resend') {
    // Intercept-resend introduces 25% bit-error rate on touched conjugate-basis rounds
    eveErrorContribution = 0.25 * eveRate;
    chshPenalty = 1.45 * eveRate;
  } else if (attackMode === 'pns') {
    if (!meta.mitigatesPns) {
      // Plain BB84 fails silently against photon-number-splitting on multi-photon pulses!
      compromisedBySideChannel = eveRate > 0.08;
      eveErrorContribution = 0.01 * eveRate;
    } else if (input.protocol === 'decoy_bb84') {
      // Decoy intensity statistics reveal anomalous yield ratios as effective error discrepancy
      eveErrorContribution = 0.19 * eveRate;
    } else {
      // Single-photon / entangled pair sources resist PNS
      eveErrorContribution = 0.05 * eveRate;
    }
  } else if (attackMode === 'detector_blinding') {
    if (!meta.mitigatesDetectorSideChannel) {
      compromisedBySideChannel = eveRate > 0.08;
      eveErrorContribution = 0.015 * eveRate;
      chshPenalty = 0.25 * eveRate;
    } else {
      // Untrusted relay protocols (MDI, TF) or DI-QKD close detector side channels
      eveErrorContribution = 0.02 * eveRate;
    }
  }

  const qber = Math.min(
    0.5,
    baseNoise + lossErrorContribution * 0.32 + eveErrorContribution
  );

  // CHSH Bell violation S = 2*sqrt(2) * (1 - 2*QBER_bell)
  const rawS = 2 * Math.SQRT2 * (1 - 2 * qber) - chshPenalty * 0.55;
  const chshS = meta.usesBellChsh ? Math.max(0.2, Math.min(2.828, rawS)) : null;

  // Sifting and finite-size privacy amplification key rate estimation
  const siftingFactor = input.protocol === 'cv_qkd' ? 0.92 : 0.5;
  const rawRateBps = clockHz * effectiveEta;
  const siftedRateBps = rawRateBps * siftingFactor;
  const plobBoundBps = computePlobRateBps(distanceKm, clockHz);

  const h2 = binaryEntropy(qber);
  let keyFraction = Math.max(0, 1 - 2.05 * h2);
  if (input.protocol === 'cv_qkd' && distanceKm > 125) {
    keyFraction = 0;
  }
  if (input.protocol === 'di_qkd' && (chshS === null || chshS <= 2.08 || distanceKm > 65)) {
    keyFraction = 0;
  }

  const qberExceeded = qber > meta.qberThreshold;
  const bellFailed = chshS !== null && chshS <= 2.02;
  const aborted = qberExceeded || bellFailed || keyFraction <= 0 || distanceKm > meta.maxDistanceKm * 1.15;

  const secureRateBps =
    aborted || compromisedBySideChannel ? 0 : Math.max(0.0005, siftedRateBps * keyFraction);
  const beatsPlob = !aborted && !compromisedBySideChannel && secureRateBps > plobBoundBps;

  // Generate 16 sample optical pulses for visual trace & sifted key
  const pulses: QKDPulseEvent[] = [];
  let siftedKeyBits = '';
  for (let i = 0; i < 16; i++) {
    const r1 = deterministicUnit(seed, i * 7 + 1);
    const r2 = deterministicUnit(seed, i * 7 + 2);
    const r3 = deterministicUnit(seed, i * 7 + 3);
    const r4 = deterministicUnit(seed, i * 7 + 4);
    const r5 = deterministicUnit(seed, i * 7 + 5);

    const aliceBit: 0 | 1 = r1 >= 0.5 ? 1 : 0;
    const aliceBasis: '+' | '×' = r2 >= 0.5 ? '×' : '+';
    const bobBasis: '+' | '×' = input.protocol === 'cv_qkd' ? aliceBasis : r3 >= 0.5 ? '×' : '+';
    const sifted = aliceBasis === bobBasis;
    const eveTouched = attackMode !== 'none' && r4 < eveRate;
    const error = sifted && r5 < qber * 1.25;
    const photonCount = r1 > 0.72 && (input.protocol === 'bb84' || input.protocol === 'decoy_bb84') ? 2 : 1;

    pulses.push({
      round: i + 1,
      aliceBit,
      aliceBasis,
      bobBasis,
      sifted,
      eveTouched,
      error,
      photonCount,
    });
    if (sifted) {
      siftedKeyBits += String(error ? 1 - aliceBit : aliceBit);
    }
  }
  if (siftedKeyBits.length < 4) siftedKeyBits = '10110100';

  // Build simulated post-privacy-amplification 64-bit hex digest
  let hashAcc = 0x9e3779b9;
  for (let i = 0; i < siftedKeyBits.length; i++) {
    hashAcc = ((hashAcc << 5) - hashAcc + siftedKeyBits.charCodeAt(i)) | 0;
  }
  const finalKeyHex = aborted
    ? 'ABORTED (KEY DISCARDED)'
    : Math.abs(hashAcc).toString(16).toUpperCase().padStart(8, '0') +
      Math.abs(hashAcc ^ 0x5f3759df).toString(16).toUpperCase().padStart(8, '0');

  let statusLabel: QKDSimulationResult['statusLabel'] = 'SECURE KEY';
  let statusDetail = `QBER ${(qber * 100).toFixed(2)}% ≤ ${(meta.qberThreshold * 100).toFixed(1)}% threshold. Privacy amplification yields ${formatRate(secureRateBps)}.`;

  if (aborted) {
    statusLabel = 'ABORT (QBER / BELL)';
    if (bellFailed) {
      statusDetail = `CHSH S = ${chshS?.toFixed(3)} ≤ 2.02 classical bound — entanglement broken by eavesdropping/loss. Key aborted.`;
    } else if (qberExceeded) {
      statusDetail = `QBER ${(qber * 100).toFixed(2)}% exceeded ${(meta.qberThreshold * 100).toFixed(1)}% threshold. Eavesdropper detected — key discarded!`;
    } else {
      statusDetail = `Fiber attenuation at ${distanceKm} km dropped key rate below finite-size composable security threshold.`;
    }
  } else if (compromisedBySideChannel) {
    statusLabel = 'SIDE-CHANNEL COMPROMISED';
    statusDetail =
      attackMode === 'pns'
        ? 'Plain BB84 leaked multi-photon pulses to Eve with near-zero QBER! Upgrade to Decoy-State BB84, E91, or MDI/TF-QKD.'
        : 'Detector blinding controlled Bob’s receiver silently! Use MDI-QKD, TF-QKD, or DI-QKD to close detector side-channels.';
  } else if (beatsPlob) {
    statusDetail = `TF-QKD √η interference sustains ${formatRate(secureRateBps)} at ${distanceKm} km, exceeding the ${formatRate(plobBoundBps)} PLOB point-to-point bound!`;
  }

  return {
    protocol: meta,
    distanceKm,
    eveRate,
    attackMode,
    transmittance: eta,
    qber,
    qberThreshold: meta.qberThreshold,
    chshS,
    rawRateBps,
    siftedRateBps,
    secureRateBps,
    plobBoundBps,
    beatsPlob,
    aborted,
    compromisedBySideChannel,
    statusLabel,
    statusDetail,
    pulses,
    siftedKeyBits,
    finalKeyHex,
  };
}

export function formatRate(bps: number): string {
  if (bps <= 0) return '0 bps';
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(2)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(2)} kbps`;
  if (bps >= 1) return `${bps.toFixed(1)} bps`;
  return `${bps.toFixed(4)} bps`;
}

/**
 * Encrypts/XORs an ASCII preview message using a derived One-Time Pad (OTP) hex key
 * so users can see what QKD output keys actually feed into symmetric encryption.
 */
export function encryptOtpDemo(plaintext: string, keyHex: string): string {
  if (!plaintext || keyHex.startsWith('ABORT')) return '—';
  const out: string[] = [];
  for (let i = 0; i < Math.min(18, plaintext.length); i++) {
    const kByte = parseInt(keyHex.slice((i * 2) % keyHex.length, ((i * 2) % keyHex.length) + 2) || 'A5', 16);
    const cipher = plaintext.charCodeAt(i) ^ (Number.isFinite(kByte) ? kByte : 0x5a);
    out.push(cipher.toString(16).toUpperCase().padStart(2, '0'));
  }
  return out.join(' ');
}

/**
 * Generates rate-distance comparison curve points (log10 bps) for plotting Protocol vs PLOB bound.
 */
export function buildRateDistanceCurve(protocol: QKDProtocolId): Array<{
  distanceKm: number;
  protocolRateBps: number;
  plobRateBps: number;
}> {
  const distances = [10, 50, 100, 150, 200, 254, 350, 500];
  return distances.map((d) => {
    const res = simulateQKDExchange({
      protocol,
      distanceKm: d,
      eveRate: 0,
      attackMode: 'none',
    });
    return {
      distanceKm: d,
      protocolRateBps: res.secureRateBps,
      plobRateBps: res.plobBoundBps,
    };
  });
}

export interface CrossSectionSample1D {
  x: number;
  psiRe: number;
  psiIm: number;
  density: number;
}

/**
 * Computes deterministic 1D wave-function cross-section samples along X at fixed Z = sliceZ
 * matching the GPU interference field shader so 1D & 2D plots stay mathematically locked to the 3D scene.
 */
export function sampleCrossSection1D(
  basisStates: BasisStateInfo[],
  sliceZ: number,
  freqMhz: number,
  time: number,
  samples = 64,
  halfSpan = 1.25
): CrossSectionSample1D[] {
  const count = Math.min(32, basisStates.length);
  const out: CrossSectionSample1D[] = [];
  const freqNorm = Math.max(
    0,
    Math.min(1, Math.log2(Math.max(0.1, freqMhz) / 0.1) / Math.log2(12000))
  );
  const waveK = 9.5 + (26.0 - 9.5) * freqNorm;
  const omega = 2.2 + (5.4 - 2.2) * freqNorm;

  for (let s = 0; s < samples; s++) {
    const x = -halfSpan + (s / Math.max(1, samples - 1)) * (halfSpan * 2);
    let psiRe = 0;
    let psiIm = 0;

    for (let i = 0; i < count; i++) {
      const b = basisStates[i];
      const ampSq = b.re * b.re + b.im * b.im;
      if (ampSq < 1e-5) continue;
      const angle = (b.index / Math.max(1, basisStates.length)) * Math.PI * 2;
      const radius = 0.28 + 0.55 * ((b.index % 3) / 2);
      const sx = Math.cos(angle) * radius;
      const sz = Math.sin(angle) * radius;

      const d = Math.hypot(x - sx, sliceZ - sz);
      const travel = waveK * d - omega * time;
      const c = Math.cos(travel);
      const sn = Math.sin(travel);
      const falloff = 1.0 / (0.65 + 1.15 * d);
      psiRe += (b.re * c - b.im * sn) * falloff;
      psiIm += (b.re * sn + b.im * c) * falloff;
    }

    out.push({
      x,
      psiRe,
      psiIm,
      density: psiRe * psiRe + psiIm * psiIm,
    });
  }

  return out;
}
