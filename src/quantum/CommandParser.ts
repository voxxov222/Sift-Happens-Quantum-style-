import { GateName, SingleGateName } from './Simulator';

export type QuantumCommand =
  | { type: 'single'; gate: SingleGateName; target: number; angle?: number }
  | { type: 'cnot'; control: number; target: number }
  | { type: 'cz'; control: number; target: number }
  | { type: 'swap'; a: number; b: number }
  | { type: 'toffoli'; control1: number; control2: number; target: number }
  | { type: 'measure'; target: number | 'all' }
  | { type: 'reset' };

function parseQubitToken(token: string, numQubits: number): number {
  const match = token.trim().match(/^q(\d+)$/i);
  if (!match) {
    throw new Error(`Invalid qubit token "${token}". Expected q0..q${numQubits - 1}.`);
  }
  const idx = Number(match[1]);
  if (!Number.isInteger(idx) || idx < 0 || idx >= numQubits) {
    throw new Error(`Qubit q${idx} is out of range (0..${numQubits - 1}).`);
  }
  return idx;
}

export function parseQCommands(input: string, numQubits: number): QuantumCommand[] {
  const parts = input
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const commands: QuantumCommand[] = [];

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (upper === 'RESET') {
      commands.push({ type: 'reset' });
      continue;
    }

    const tokens = part.split(/[\s,]+/).filter(Boolean);
    if (tokens.length === 0) continue;

    const head = tokens[0];
    const rotMatch = head.match(/^(Rx|Ry|Rz)\(([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\)$/i);
    if (rotMatch) {
      if (tokens.length < 2) {
        throw new Error(`Missing target qubit for "${part}".`);
      }
      const gateRaw = rotMatch[1].toLowerCase();
      const gate: SingleGateName =
        gateRaw === 'rx' ? 'Rx' : gateRaw === 'ry' ? 'Ry' : 'Rz';
      const angle = Number(rotMatch[2]);
      if (!Number.isFinite(angle)) {
        throw new Error(`Invalid rotation angle in "${part}".`);
      }
      const target = parseQubitToken(tokens[1], numQubits);
      commands.push({ type: 'single', gate, target, angle });
      continue;
    }

    const op = head.toUpperCase();
    if (op === 'MEASURE') {
      if (tokens.length < 2 || tokens[1].toUpperCase() === 'ALL') {
        commands.push({ type: 'measure', target: 'all' });
      } else {
        commands.push({
          type: 'measure',
          target: parseQubitToken(tokens[1], numQubits),
        });
      }
      continue;
    }

    if (op === 'X' || op === 'Y' || op === 'Z' || op === 'H' || op === 'S' || op === 'T') {
      if (tokens.length < 2) {
        throw new Error(`Missing target qubit for "${part}".`);
      }
      commands.push({
        type: 'single',
        gate: op as SingleGateName,
        target: parseQubitToken(tokens[1], numQubits),
      });
      continue;
    }

    if (op === 'RX' || op === 'RY' || op === 'RZ') {
      if (tokens.length < 3) {
        throw new Error(`Expected "${op} <angle> qN" in "${part}".`);
      }
      const gate: SingleGateName = op === 'RX' ? 'Rx' : op === 'RY' ? 'Ry' : 'Rz';
      const angle = Number(tokens[1]);
      if (!Number.isFinite(angle)) {
        throw new Error(`Invalid angle in "${part}".`);
      }
      commands.push({
        type: 'single',
        gate,
        target: parseQubitToken(tokens[2], numQubits),
        angle,
      });
      continue;
    }

    if (op === 'CNOT' || op === 'CX') {
      if (tokens.length < 3) throw new Error(`CNOT requires control and target in "${part}".`);
      commands.push({
        type: 'cnot',
        control: parseQubitToken(tokens[1], numQubits),
        target: parseQubitToken(tokens[2], numQubits),
      });
      continue;
    }

    if (op === 'CZ') {
      if (tokens.length < 3) throw new Error(`CZ requires control and target in "${part}".`);
      commands.push({
        type: 'cz',
        control: parseQubitToken(tokens[1], numQubits),
        target: parseQubitToken(tokens[2], numQubits),
      });
      continue;
    }

    if (op === 'SWAP') {
      if (tokens.length < 3) throw new Error(`SWAP requires two qubits in "${part}".`);
      commands.push({
        type: 'swap',
        a: parseQubitToken(tokens[1], numQubits),
        b: parseQubitToken(tokens[2], numQubits),
      });
      continue;
    }

    if (op === 'TOFFOLI' || op === 'CCX') {
      if (tokens.length < 4) throw new Error(`Toffoli requires 3 qubits in "${part}".`);
      commands.push({
        type: 'toffoli',
        control1: parseQubitToken(tokens[1], numQubits),
        control2: parseQubitToken(tokens[2], numQubits),
        target: parseQubitToken(tokens[3], numQubits),
      });
      continue;
    }

    throw new Error(`Unrecognized Q command: "${part}".`);
  }

  return commands;
}

export function formatQCommand(cmd: QuantumCommand): string {
  switch (cmd.type) {
    case 'reset':
      return 'RESET';
    case 'single':
      if (cmd.gate === 'Rx' || cmd.gate === 'Ry' || cmd.gate === 'Rz') {
        const ang = (cmd.angle ?? Math.PI / 2).toFixed(2);
        return `${cmd.gate}(${ang}) q${cmd.target}`;
      }
      return `${cmd.gate} q${cmd.target}`;
    case 'cnot':
      return `CNOT q${cmd.control},q${cmd.target}`;
    case 'cz':
      return `CZ q${cmd.control},q${cmd.target}`;
    case 'swap':
      return `SWAP q${cmd.a},q${cmd.b}`;
    case 'toffoli':
      return `Toffoli q${cmd.control1},q${cmd.control2},q${cmd.target}`;
    case 'measure':
      return cmd.target === 'all' ? 'MEASURE ALL' : `MEASURE q${cmd.target}`;
  }
}

export function toOpenQASM3(commands: QuantumCommand[], numQubits: number): string {
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    `qubit[${numQubits}] q;`,
    `bit[${numQubits}] c;`,
  ];

  for (const cmd of commands) {
    switch (cmd.type) {
      case 'reset':
        lines.push('reset q;');
        break;
      case 'single': {
        const q = `q[${cmd.target}]`;
        const ang = (cmd.angle ?? Math.PI / 2).toFixed(6);
        const map: Record<GateName, string> = {
          X: `x ${q};`,
          Y: `y ${q};`,
          Z: `z ${q};`,
          H: `h ${q};`,
          S: `s ${q};`,
          T: `t ${q};`,
          Rx: `rx(${ang}) ${q};`,
          Ry: `ry(${ang}) ${q};`,
          Rz: `rz(${ang}) ${q};`,
          CNOT: '',
          CZ: '',
          SWAP: '',
          Toffoli: '',
        };
        lines.push(map[cmd.gate]);
        break;
      }
      case 'cnot':
        lines.push(`cx q[${cmd.control}], q[${cmd.target}];`);
        break;
      case 'cz':
        lines.push(`cz q[${cmd.control}], q[${cmd.target}];`);
        break;
      case 'swap':
        lines.push(`swap q[${cmd.a}], q[${cmd.b}];`);
        break;
      case 'toffoli':
        lines.push(`ccx q[${cmd.control1}], q[${cmd.control2}], q[${cmd.target}];`);
        break;
      case 'measure':
        if (cmd.target === 'all') {
          lines.push('c = measure q;');
        } else {
          lines.push(`c[${cmd.target}] = measure q[${cmd.target}];`);
        }
        break;
    }
  }

  return lines.join('\n');
}
