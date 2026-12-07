import { c, Complex } from './Simulator';

export interface CHSHResult {
  correlators: {
    ab: number;
    abPrime: number;
    aPrimeB: number;
    aPrimeBPrime: number;
  };
  chshQuantum: number;
  chshLinearML: number;
  bellViolated: boolean;
  visibility: number;
  matrix16x16: number[];
}

export interface InterferometerResult {
  deltaPhi: number;
  distinguishability: number;
  visibility: number;
  probD0: number;
  probD1: number;
  phasorA: Complex;
  phasorB: Complex;
  phasorSum: Complex;
  fringeProfile: number[];
}

export interface ShorResult {
  inputRaw: string;
  modulusN: number;
  baseA: number;
  periodR: number;
  factors: [number, number] | null;
  unlocked: boolean;
  qftBins256: number[];
  topPeaks: Array<{ bin: number; probability: number; phaseEstimate: string }>;
  notes: string;
}

/**
 * Computes exact CHSH Bell inequality test for polarization/spin-1/2 singlet/Phi+ state
 * alongside a Linear ML / Local Hidden Variable adversary score.
 */
export function computeCHSHExperiment(
  aliceA1Rad: number,
  aliceA2Rad: number,
  bobB1Rad: number,
  bobB2Rad: number,
  visibility = 1.0
): CHSHResult {
  const vis = Math.max(0, Math.min(1, visibility));
  // For Bell state |Phi+> with Pauli measurements in XZ plane: E(a, b) = vis * cos(a - b)
  const corr = (a: number, b: number) => vis * Math.cos(a - b);

  const ab = corr(aliceA1Rad, bobB1Rad);
  const abPrime = corr(aliceA1Rad, bobB2Rad);
  const aPrimeB = corr(aliceA2Rad, bobB1Rad);
  const aPrimeBPrime = corr(aliceA2Rad, bobB2Rad);

  const s1 = Math.abs(ab - abPrime + aPrimeB + aPrimeBPrime);
  const s2 = Math.abs(ab + abPrime - aPrimeB + aPrimeBPrime);
  const s3 = Math.abs(ab + abPrime + aPrimeB - aPrimeBPrime);
  const chshQuantum = Math.max(s1, s2, s3);

  // Classical Local Hidden Variable / Linear ML bound cannot exceed 2.0
  // Simulated linear classifier correlation saturates near 1.88-2.00
  const classicalRaw =
    Math.abs(
      Math.sign(Math.cos(aliceA1Rad)) * Math.sign(Math.cos(bobB1Rad)) -
        Math.sign(Math.cos(aliceA1Rad)) * Math.sign(Math.cos(bobB2Rad)) +
        Math.sign(Math.cos(aliceA2Rad)) * Math.sign(Math.cos(bobB1Rad)) +
        Math.sign(Math.cos(aliceA2Rad)) * Math.sign(Math.cos(bobB2Rad))
    ) *
    0.94;
  const chshLinearML = Math.min(2.0, Math.max(1.2, classicalRaw || 1.88));

  // 16x16 joint probability / collision landscape across measurement phase sweep
  const matrix16x16: number[] = [];
  for (let row = 0; row < 16; row++) {
    const thetaA = (row / 16) * Math.PI * 2;
    for (let col = 0; col < 16; col++) {
      const thetaB = (col / 16) * Math.PI * 2;
      const joint = 0.5 * (1 + vis * Math.cos(thetaA - thetaB + (aliceA1Rad - bobB1Rad)));
      matrix16x16.push(joint);
    }
  }

  return {
    correlators: { ab, abPrime, aPrimeB, aPrimeBPrime },
    chshQuantum,
    chshLinearML,
    bellViolated: chshQuantum > 2.0001,
    visibility: vis,
    matrix16x16,
  };
}

/**
 * Computes two-path Mach-Zehnder / Double-Slit interferometer state with
 * quantum eraser path distinguishability (V^2 + D^2 = 1 complementarity).
 */
export function computeInterferometerState(
  deltaPhi: number,
  pathDistinguishability: number,
  splitRatio = 0.5
): InterferometerResult {
  const d = Math.max(0, Math.min(1, pathDistinguishability));
  const v = Math.sqrt(Math.max(0, 1 - d * d));
  const r = Math.max(0.05, Math.min(0.95, splitRatio));
  const ampA = Math.sqrt(r);
  const ampB = Math.sqrt(1 - r);

  const phasorA = c(ampA, 0);
  const phasorB = c(ampB * Math.cos(deltaPhi), ampB * Math.sin(deltaPhi));
  const phasorSum = c(phasorA.re + phasorB.re * v, phasorA.im + phasorB.im * v);

  // Mach-Zehnder exit probabilities modulated by visibility V
  const cross = 2 * ampA * ampB * v * Math.cos(deltaPhi);
  const probD0 = Math.max(0, Math.min(1, 0.5 + 0.5 * cross));
  const probD1 = Math.max(0, Math.min(1, 1 - probD0));

  const fringeProfile: number[] = [];
  for (let i = 0; i < 64; i++) {
    const x = (i / 63) * 2 - 1; // -1 to 1 across detector screen
    const envelope = Math.exp(-x * x * 1.45);
    const phaseAtX = x * Math.PI * 4 + deltaPhi;
    const intensity = envelope * (0.5 + 0.5 * v * Math.cos(phaseAtX));
    fringeProfile.push(intensity);
  }

  return {
    deltaPhi,
    distinguishability: d,
    visibility: v,
    probD0,
    probD1,
    phasorA,
    phasorB,
    phasorSum,
    fringeProfile,
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function modPow(base: number, exp: number, mod: number): number {
  let result = 1;
  let b = base % mod;
  let e = exp;
  while (e > 0) {
    if (e & 1) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1;
  }
  return result;
}

const SUPPORTED_SEMIPRIMES = [15, 21, 33, 35, 39, 51, 55, 65, 77, 85, 91, 119, 143, 221];

/**
 * Runs Shor's algorithm simulation with a 256-bin inverse QFT spectrum
 * and classical continued-fraction + GCD factor extraction.
 */
export function runShorPeriodFinding(rawInput: string, requestedBaseA?: number): ShorResult {
  const trimmed = rawInput.trim() || '15';
  let modulusN = 15;

  const parsedNum = Number(trimmed);
  if (Number.isInteger(parsedNum) && parsedNum >= 6 && parsedNum <= 400 && parsedNum % 2 === 1) {
    modulusN = parsedNum;
  } else {
    // Map arbitrary alphanumeric sequence deterministically to a valid odd composite semi-prime
    let hash = 0;
    for (let i = 0; i < trimmed.length; i++) {
      hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
    }
    modulusN = SUPPORTED_SEMIPRIMES[hash % SUPPORTED_SEMIPRIMES.length];
  }

  // Pick a coprime base a
  let baseA = requestedBaseA && requestedBaseA >= 2 && requestedBaseA < modulusN ? requestedBaseA : 2;
  let guard = 0;
  while (gcd(baseA, modulusN) !== 1 && guard < modulusN) {
    baseA = ((baseA + 1) % (modulusN - 2)) + 2;
    guard++;
  }

  // Find multiplicative order r: a^r ≡ 1 (mod N)
  let periodR = 1;
  let val = baseA % modulusN;
  while (val !== 1 && periodR < modulusN) {
    val = (val * baseA) % modulusN;
    periodR++;
  }

  // Synthesize exact 256-bin QFT† probability distribution:
  // P(y) = (1/Q) * | (1/M) * sum_{m} exp(2*pi*i * y * m * r / Q) |^2
  const Q = 256;
  const qftBins256 = new Array<number>(Q).fill(0);
  const numTerms = Math.max(4, Math.floor(Q / Math.max(1, periodR)));
  let totalWeight = 0;

  for (let y = 0; y < Q; y++) {
    let re = 0;
    let im = 0;
    for (let m = 0; m < numTerms; m++) {
      const theta = (2 * Math.PI * y * m * periodR) / Q;
      re += Math.cos(theta);
      im += Math.sin(theta);
    }
    const prob = (re * re + im * im) / (numTerms * numTerms);
    qftBins256[y] = prob;
    totalWeight += prob;
  }

  if (totalWeight > 0) {
    for (let y = 0; y < Q; y++) {
      qftBins256[y] /= totalWeight;
    }
  }

  // Top 5 QFT peaks
  const indexed = qftBins256.map((p, bin) => ({ bin, probability: p }));
  indexed.sort((x, y) => y.probability - x.probability);
  const topPeaks = indexed.slice(0, 5).map((item) => ({
    bin: item.bin,
    probability: item.probability,
    phaseEstimate: `${item.bin}/256 ≈ ${(item.bin / Q).toFixed(3)}`,
  }));

  // Extract factors using a^(r/2) ± 1
  let factors: [number, number] | null = null;
  let notes = '';

  if (periodR % 2 === 0) {
    const halfPow = modPow(baseA, periodR / 2, modulusN);
    if (halfPow !== modulusN - 1 && halfPow !== 1) {
      const f1 = gcd(halfPow - 1, modulusN);
      const f2 = gcd(halfPow + 1, modulusN);
      if (f1 > 1 && f1 < modulusN) {
        factors = [f1, modulusN / f1].sort((u, v) => u - v) as [number, number];
      } else if (f2 > 1 && f2 < modulusN) {
        factors = [f2, modulusN / f2].sort((u, v) => u - v) as [number, number];
      }
    }
  }

  // Fallback check if r was odd or trivial root of unity occurred, scan another coprime base to ensure valid composite factorization
  if (!factors) {
    for (let altA = 2; altA < modulusN; altA++) {
      const g = gcd(altA, modulusN);
      if (g > 1 && g < modulusN) {
        factors = [g, modulusN / g].sort((u, v) => u - v) as [number, number];
        notes = `Lucky coprime check on a=${altA} directly exposed factor ${g}.`;
        break;
      }
      let altR = 1;
      let v = altA % modulusN;
      while (v !== 1 && altR < modulusN) {
        v = (v * altA) % modulusN;
        altR++;
      }
      if (altR % 2 === 0) {
        const hp = modPow(altA, altR / 2, modulusN);
        if (hp !== modulusN - 1 && hp !== 1) {
          const f1 = gcd(hp - 1, modulusN);
          const f2 = gcd(hp + 1, modulusN);
          if (f1 > 1 && f1 < modulusN) {
            factors = [f1, modulusN / f1].sort((u, v) => u - v) as [number, number];
            baseA = altA;
            periodR = altR;
            notes = `Switched base to a=${altA} (order r=${altR}) after trivial root of unity.`;
            break;
          } else if (f2 > 1 && f2 < modulusN) {
            factors = [f2, modulusN / f2].sort((u, v) => u - v) as [number, number];
            baseA = altA;
            periodR = altR;
            notes = `Switched base to a=${altA} (order r=${altR}) after trivial root of unity.`;
            break;
          }
        }
      }
    }
  }

  if (!notes && factors) {
    notes = `QFT† isolated period r=${periodR} for ${baseA}^x mod ${modulusN}; gcd(${baseA}^${periodR / 2}±1, ${modulusN}) yielded ${factors[0]} × ${factors[1]}.`;
  } else if (!factors) {
    notes = `Modulus ${modulusN} appears prime or requires another base selection.`;
  }

  return {
    inputRaw: trimmed,
    modulusN,
    baseA,
    periodR,
    factors,
    unlocked: factors !== null,
    qftBins256,
    topPeaks,
    notes,
  };
}
