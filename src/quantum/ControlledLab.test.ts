import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controlledChecks,runControlled } from './ControlledLab.ts';
for(const c of controlledChecks())test(c.name,()=>assert.equal(c.pass,true));
test('8-qubit GHZ echo',()=>{const r=runControlled({qubits:8,shots:64,seed:7,circuit:'ghz',mode:'echo',angle:1,disturbance:0});assert.equal(r.returnRate,1);assert.ok(Math.abs(r.expectedReturn-1)<1e-9);});
test('rotation expected probability',()=>{const r=runControlled({qubits:2,shots:128,seed:9,circuit:'rotation',mode:'linear',angle:Math.PI/2,disturbance:0});assert.ok(Math.abs(r.expectedReturn-.5)<1e-9);});
