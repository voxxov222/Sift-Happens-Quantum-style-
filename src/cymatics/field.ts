export type CymaticWave = "sine" | "square" | "saw";
export type PlateShape = "square" | "round";

export interface PlateMode {
  m: number;
  n: number;
  freq: number;
  amp: number;
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteOf(hz: number): { name: string; cents: number; midi: number } {
  const midiFloat = 69 + 12 * Math.log2(hz / 440);
  const midi = Math.round(midiFloat);
  const name = `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  return { name, cents: Math.round((midiFloat - midi) * 100), midi };
}

export function hzFromMidi(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function modeFrequency(m: number, n: number, shape: PlateShape): number {
  if (shape === "round") return 58 * (n + 0.5 * m) ** 2;
  return 42 * ((m * m + n * n) / 2);
}

function harmonics(wave: CymaticWave): Array<[number, number]> {
  if (wave === "square") return [[1, 1], [3, 1 / 3], [5, 1 / 5], [7, 1 / 7]];
  if (wave === "saw") return [[1, 1], [2, 1 / 2], [3, 1 / 3], [4, 1 / 4], [5, 1 / 5]];
  return [[1, 1]];
}

export function exciteModes(hz: number, wave: CymaticWave, drive: number, shape: PlateShape): PlateMode[] {
  const gamma = 4 + hz * 0.004;
  const parts = harmonics(wave);
  const modes: PlateMode[] = [];
  for (let m = 1; m <= 6; m++) {
    for (let n = 1; n <= 6; n++) {
      const freq = modeFrequency(m, n, shape);
      let amp = 0;
      for (const [k, weight] of parts) {
        const driveHz = hz * k;
        amp += drive * weight * (gamma / Math.hypot(driveHz - freq, gamma));
      }
      if (amp > 0.015) modes.push({ m, n, freq, amp });
    }
  }
  modes.sort((a, b) => b.amp - a.amp);
  return modes.slice(0, 4);
}

export function modeShape(m: number, n: number, x: number, y: number, shape: PlateShape): number {
  if (shape === "round") {
    const r = Math.hypot(x, y);
    if (r > 1) return 0;
    return Math.cos(m * Math.atan2(y, x)) * Math.sin(n * Math.PI * r);
  }
  return Math.sin((m * Math.PI * (x + 1)) / 2) * Math.sin((n * Math.PI * (y + 1)) / 2);
}

export interface FieldGrid {
  size: number;
  envelope: Float32Array;
  energy: Float32Array;
  maxAbs: number;
}

export function sampleField(modes: PlateMode[], shape: PlateShape, size: number): FieldGrid {
  const envelope = new Float32Array(size * size);
  const energy = new Float32Array(size * size);
  let maxAbs = 1e-6;
  for (let j = 0; j < size; j++) {
    const y = (j / (size - 1)) * 2 - 1;
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1)) * 2 - 1;
      let e = 0;
      for (const mode of modes) e += mode.amp * modeShape(mode.m, mode.n, x, y, shape);
      const idx = j * size + i;
      envelope[idx] = e;
      energy[idx] = e * e;
      maxAbs = Math.max(maxAbs, Math.abs(e));
    }
  }
  return { size, envelope, energy, maxAbs };
}

export function fieldContrast(grid: FieldGrid): number {
  let mean = 0;
  let square = 0;
  const n = grid.energy.length;
  for (let i = 0; i < n; i++) {
    const v = Math.sqrt(grid.energy[i]) / grid.maxAbs;
    mean += v;
    square += v * v;
  }
  mean /= n;
  return Math.sqrt(Math.max(0, square / n - mean * mean));
}

export interface SweepPoint {
  hz: number;
  contrast: number;
  mode: string;
  detune: number;
}

export function sweepContrast(
  from: number,
  to: number,
  steps: number,
  wave: CymaticWave,
  shape: PlateShape,
): SweepPoint[] {
  const points: SweepPoint[] = [];
  for (let i = 0; i < steps; i++) {
    const hz = from + ((to - from) * i) / (steps - 1);
    const modes = exciteModes(hz, wave, 1, shape);
    const grid = sampleField(modes, shape, 40);
    const top = modes[0];
    points.push({
      hz,
      contrast: fieldContrast(grid),
      mode: top ? `${top.m},${top.n}` : "—",
      detune: top ? hz - top.freq : 0,
    });
  }
  return points;
}

export function sampleEnergy(grid: FieldGrid, x: number, y: number): { energy: number; gx: number; gy: number } {
  const n = grid.size;
  const u = ((x + 1) / 2) * (n - 1);
  const v = ((y + 1) / 2) * (n - 1);
  const i = Math.max(1, Math.min(n - 2, Math.round(u)));
  const j = Math.max(1, Math.min(n - 2, Math.round(v)));
  const at = (ii: number, jj: number) => grid.energy[jj * n + ii] ?? 0;
  const energy = at(i, j);
  const gx = (at(i + 1, j) - at(i - 1, j)) * (n / 4);
  const gy = (at(i, j + 1) - at(i, j - 1)) * (n / 4);
  return { energy, gx, gy };
}
