import {test} from 'node:test';import assert from 'node:assert/strict';import {hex,bitDistance,birthday,merkleLevels} from './PostQuantumMath.js';
test('hex and Hamming distance',()=>{assert.equal(hex([0,15,255]),'000fff');assert.equal(bitDistance([0,255],[255,0]),16);assert.equal(bitDistance([15],[15]),0);});
test('birthday model',()=>{assert.equal(birthday(8,1),0);assert.ok(birthday(8,30)>.8);});
test('tree grouping',()=>assert.deepEqual(merkleLevels(['a','b','c'],(a,b)=>a+b),[['a','b','c'],['ab','cc'],['abcc']]));