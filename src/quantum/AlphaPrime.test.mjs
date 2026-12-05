import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChecks, spiral, modularCycle, decimalCycle, tetrahedra, angularProfile, rotationComparison } from './AlphaPrime.js';
for(const check of runChecks())test(check.name,()=>assert.equal(check.pass,true));
test('parameter bounds and nontrivial cycles',()=>{assert.throws(()=>spiral(-1));assert.throws(()=>tetrahedra(4));assert.deepEqual(modularCycle(2,8),{values:[1,2,4,0],repeat:0,period:1,prefix:3});assert.deepEqual(decimalCycle(8),{prefix:'125',cycle:''});assert.equal(spiral(6).length,169);});
test('flat image correlation is undefined',()=>{const a=angularProfile(new Uint8ClampedArray(256*256*4),256,256);assert.equal(rotationComparison(a,a),null);});
