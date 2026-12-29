import { clamp, smooth } from './process.mjs';

// Presentation damage on the thin exterior guards, in normalized scan coordinates.
// Running gear, turret, the source asset and the final restored geometry stay intact.
export function damageOffset(x, y, z) {
  const side = smooth((Math.abs(z) - .94) / .27);
  const panel = smooth((y - .70) / .15) * (1 - smooth((y - 1.31) / .19));
  const dent = (cx, cy, rx, ry) => Math.exp(-2 * (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
  const rear = dent(-1.42, 1.07, .68, .34);
  const middle = dent(.02, 1.02, .62, .32);
  const front = dent(1.35, .98, .53, .34);
  const mask = side * panel;
  const fold = Math.sin((x + 1.42) * 12) * rear + Math.sin(x * 13) * middle;
  return [
    (.045 * rear - .06 * front) * mask,
    (-.20 * rear - .15 * middle + .23 * front + .075 * fold) * mask,
    -Math.sign(z) * (.27 * rear + .23 * middle + .20 * front - .06 * fold) * mask,
  ];
}

export function unrepairedAt(x, repair, scanMin, scanLength) {
  if (repair <= 0) return 1;
  if (repair >= 1) return 0;
  return 1 - smooth(clamp((scanMin + repair * scanLength - x + .2) / .4));
}

export function prepareBodyDamage(geometry) {
  const attribute = geometry.getAttribute('position');
  const original = attribute.array.slice();
  const offsets = new Float32Array(original.length);
  const affected = [];
  let maxDisplacement = 0;
  for (let i = 0; i < attribute.count; i++) {
    const delta = damageOffset(original[i * 3], original[i * 3 + 1], original[i * 3 + 2]);
    const distance = Math.hypot(...delta);
    if (distance < .0001) continue;
    offsets.set(delta, i * 3);
    affected.push(i);
    maxDisplacement = Math.max(maxDisplacement, distance);
  }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  return { geometry, original, offsets, affected, maxDisplacement, normals: geometry.getAttribute('normal').array.slice() };
}

export function applyBodyRepair(part, repair, scanMin, scanLength) {
  const { geometry, original, offsets, affected, normals } = part;
  const positions = geometry.getAttribute('position');
  for (const i of affected) {
    const amount = unrepairedAt(original[i * 3], repair, scanMin, scanLength);
    for (let axis = 0; axis < 3; axis++) positions.array[i * 3 + axis] = original[i * 3 + axis] + offsets[i * 3 + axis] * amount;
  }
  positions.needsUpdate = true;
  if (repair >= 1) {
    geometry.getAttribute('normal').array.set(normals);
    geometry.getAttribute('normal').needsUpdate = true;
  } else geometry.computeVertexNormals();
}
