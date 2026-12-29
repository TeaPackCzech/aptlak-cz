import test from 'node:test';
import assert from 'node:assert/strict';
import {processState} from '../src/process.mjs';
test('material work happens in physical order and never reintroduces removed layers',()=>{
  let previous={blast:0,repair:0,paint:0,finish:0};
  for(let p=0;p<=4;p+=.01){const s=processState(p);for(const key of ['blast','repair','paint','finish']){assert(s[key]>=previous[key]);assert(s[key]>=0&&s[key]<=1);}if(s.repair>0)assert.equal(s.blast,1);if(s.paint>0)assert.equal(s.repair,1);if(s.finish>0)assert.equal(s.paint,1);previous=s;}
});
test('clean endpoints and reverse scrubbing are deterministic',()=>{
  assert.deepEqual(processState(-10),{progress:0,stage:0,blast:0,repair:0,paint:0,finish:0});
  assert.deepEqual(processState(10),{progress:4,stage:4,blast:1,repair:1,paint:1,finish:1});
  const expected=processState(1.5);processState(4);assert.deepEqual(processState(1.5),expected);assert.equal(expected.repair,.5);
});
