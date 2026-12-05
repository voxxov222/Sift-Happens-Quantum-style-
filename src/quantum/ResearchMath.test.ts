import {test} from 'node:test';import assert from 'node:assert/strict';import {sequence,factor,compile,scan,geometry} from './ResearchMath.js';import {bellTest,ramsey} from './ResearchQuantum.ts';
test('sequence analysis',()=>{assert.deepEqual(sequence('3533odi428xsnsjd84').runs.map(r=>r.digits),['3533','428','84']);assert.equal(sequence('abcabc').period,3);assert.deepEqual(factor(84),[2,2,3,7]);});
test('equations',()=>{assert.equal(compile('-2^2+2^3^2')(0),508);assert.equal(scan('x^2=4',-3,3).roots.length,2);assert.throws(()=>compile('window.alert(1)'));});
test('geometry',()=>assert.ok(geometry(49,9,2).cycles.some(c=>c.join(',')==='1,2,4,8,7,5')));
test('Bell exact and separable control',()=>{assert.ok(Math.abs(bellTest(64,7,[0,90,45,-45],true).exactS-2*Math.SQRT2)<1e-9);assert.ok(Math.abs(bellTest(64,7,[0,90,45,-45],false).exactS)<=2+1e-9);});
test('Ramsey fringe',()=>{const r=ramsey(64,7);assert.ok(r[0].exact>1-1e-9&&r[12].exact<1e-9&&r[24].exact>1-1e-9);});