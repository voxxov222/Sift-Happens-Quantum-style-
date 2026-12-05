import {test} from 'node:test';import assert from 'node:assert/strict';import {shor,toyCipher,convergents} from './CryptoLab.js';
test('N15 base2 period and factors',()=>{const r=shor(15,2);assert.equal(r.order,4);assert.ok(r.factors.includes(3)&&r.factors.includes(5));assert.ok(Math.abs(r.distribution.reduce((a,b)=>a+b,0)-1)<1e-9);});
test('N21 non-dividing Q period',()=>{const r=shor(21,2,4);assert.equal(r.order,6);assert.ok(Math.abs(r.distribution.reduce((a,b)=>a+b,0)-1)<1e-9);});
test('known key XOR round trip',()=>assert.deepEqual(toyCipher(toyCipher([1,2,3,4],[9,10]),[9,10]),[1,2,3,4]));
test('continued fractions',()=>assert.ok(convergents(64,256,15).some(x=>x.q===4)));