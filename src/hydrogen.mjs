// Real hydrogen eigenstates with l = n - 1, in Bohr radii.
// The angular factors below omit normalization (rejection sampling).
export const states = {
  '1s': { n: 1, angular: () => 1 },
  '2p': { n: 2, angular: (x, y, z) => z },
  '3d': { n: 3, angular: (x, y) => 2 * x * y },
  '4f': { n: 4, angular: (x, y, z) => Math.sqrt(27) * x * y * z },
};

export function sampleCloud(id, count, random = Math.random) {
  const { n, angular } = states[id];
  const cloud = new Float32Array(4 * count);
  for (let i = 0; i < cloud.length;) {
    const z = 2 * random() - 1;
    const phi = 2 * Math.PI * random();
    const xy = Math.sqrt(1 - z * z);
    const x = xy * Math.cos(phi), y = xy * Math.sin(phi);
    const psi = angular(x, y, z);
    if (random() >= psi * psi) continue;

    // r² |R|² is proportional to r^(2n) exp(-2r/n), a gamma variate.
    let r = 0;
    for (let j = 0; j <= 2 * n; j++) r -= Math.log1p(-random()) * n / 2;
    cloud[i++] = x * r;
    cloud[i++] = y * r;
    cloud[i++] = z * r;
    cloud[i++] = Math.sign(psi);
  }
  return cloud;
}
