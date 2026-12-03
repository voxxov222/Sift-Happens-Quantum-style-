import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQCommands, formatQCommand, toOpenQASM3 } from './CommandParser';

test('parses multi-gate Q command string and formats cleanly', () => {
  const input = 'H q0; CNOT q0,q1; RZ(1.57) q1; Toffoli q0,q1,q2; MEASURE q1';
  const cmds = parseQCommands(input, 5);
  assert.equal(cmds.length, 5);
  assert.deepEqual(cmds[0], { type: 'single', gate: 'H', target: 0 });
  assert.deepEqual(cmds[1], { type: 'cnot', control: 0, target: 1 });
  assert.deepEqual(cmds[2], { type: 'single', gate: 'Rz', target: 1, angle: 1.57 });
  assert.deepEqual(cmds[3], { type: 'toffoli', control1: 0, control2: 1, target: 2 });
  assert.deepEqual(cmds[4], { type: 'measure', target: 1 });

  assert.equal(formatQCommand(cmds[0]), 'H q0');
  assert.equal(formatQCommand(cmds[1]), 'CNOT q0,q1');

  const qasm = toOpenQASM3(cmds, 5);
  assert.ok(qasm.includes('OPENQASM 3.0;'));
  assert.ok(qasm.includes('cx q[0], q[1];'));
  assert.ok(qasm.includes('ccx q[0], q[1], q[2];'));
});

test('throws clear error on out-of-range qubit index', () => {
  assert.throws(() => parseQCommands('H q9', 5), /out of range/i);
});
