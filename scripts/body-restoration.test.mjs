import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { damageOffset, unrepairedAt, prepareBodyDamage, applyBodyRepair } from '../src/body-restoration.mjs';
import { processState } from '../src/process.mjs';

test('three substantial exterior dents leave tracks, turret and inner body intact', () => {
  for (const [x, y] of [[-1.42, 1.07], [0, 1.02], [1.35, .98]]) {
    assert(Math.hypot(...damageOffset(x, y, 1.25)) > .20);
    assert(Math.hypot(...damageOffset(x, y, -1.25)) > .20);
  }
  for (const point of [[0,.5,1.3],[0,1.8,1.25],[0,1.1,0],[1.35,.68,1.25]])
    assert.equal(Math.hypot(...damageOffset(...point)), 0);
});

test('blasting preserves dents; repair sweeps spatially before painting', () => {
  for (let p=0; p<=1; p+=.05) assert.equal(unrepairedAt(-1.42, processState(p).repair, -3.4, 6.8), 1);
  assert.equal(unrepairedAt(-1.42, .5, -3.4, 6.8), 0);
  assert.equal(unrepairedAt(1.35, .5, -3.4, 6.8), 1);
  for (let p=2; p<=4; p+=.05) assert.equal(unrepairedAt(1.35, processState(p).repair, -3.4, 6.8), 0);
});

test('reverse scrubbing is deterministic and final positions and normals restore exactly', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1.42,1.07,1.25, 0,1.02,1.25, 1.35,.98,1.25], 3));
  geometry.computeVertexNormals();
  const part = prepareBodyDamage(geometry);
  applyBodyRepair(part, 0, -3.4, 6.8);
  const damaged = geometry.getAttribute('position').array.slice();
  assert.notDeepEqual(damaged, part.original);
  for (const repair of [.37, 1, .12, .76, 0]) applyBodyRepair(part, repair, -3.4, 6.8);
  assert.deepEqual(geometry.getAttribute('position').array, damaged);
  applyBodyRepair(part, 1, -3.4, 6.8);
  assert.deepEqual(geometry.getAttribute('position').array, part.original);
  assert.deepEqual(geometry.getAttribute('normal').array, part.normals);
});
