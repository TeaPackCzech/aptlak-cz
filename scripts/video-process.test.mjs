import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processState} from '../src/process.mjs';
test('all five footage boundaries and midpoints, including six-second finale',()=>{
  for(const [p,stage,time] of [[0,0,0],[.4,0,2.5],[.8,1,5],[1.2,1,7.5],[1.6,2,10],[2,2,12.5],[2.4,3,15],[2.8,3,17.5],[3.2,4,20],[3.6,4,23],[4,4,26-1/30]]) {
    const s=processState(p); assert.equal(s.stage,stage);assert(Math.abs(s.videoTime-time)<1e-6);
  }
});
test('reversible and bounded on rapid forward/backward scrolling',()=>{
  const forward=Array.from({length:401},(_,i)=>processState(i/100));
  for(let i=400;i>=0;i--)assert.deepEqual(processState(i/100),forward[i]);
  assert.equal(processState(-5).videoTime,0);assert.equal(processState(9).stage,4);
});
