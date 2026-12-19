import test from 'node:test';
import assert from 'node:assert/strict';
import { states, sampleCloud } from '../src/hydrogen.mjs';

for (const [id, { n, angular }] of Object.entries(states)) {
  test(id + ' radial mean, angular moments and signs', () => {
    let seed = 812;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32;
    const count = 12000;
    const points = sampleCloud(id, count, random);
    let radius = 0, z2 = 0, sign = 0;
    for (let i = 0; i < points.length; i += 4) {
      const [x,y,z,s] = points.subarray(i, i+4);
      const r = Math.hypot(x,y,z);
      radius += r;
      z2 += (z/r)**2;
      sign += s;
      assert.equal(s, Math.sign(angular(x,y,z)));
    }
    assert.ok(Math.abs(radius / count / (n*(2*n+1)/2) - 1) < .025);
    assert.ok(Math.abs(z2 / count - [0,1/3,3/5,1/7,1/3][n]) < .015);
    assert.ok(Math.abs(sign / count - (n === 1 ? 1 : 0)) < .03);
  });
}
