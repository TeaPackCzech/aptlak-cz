import test from 'node:test';
import assert from 'node:assert/strict';
import {partnerWindow} from '../src/partner-sequence.mjs';
import {partnerTrack, physicalPartnerWindow} from '../src/partner-track.mjs';

const roster = ['THT', 'SZDC', 'Skoda', 'CZ LOKO', 'HZS', 'Hobes', 'Kobit', 'Ravensburger', 'GDK', 'Glocar', 'Dirigere', 'Abner', 'MS Robotics', 'Cargo', 'Zetor', 'Milacron', 'Eldis', 'Retia', 'Tatra', 'CSG', 'Karbox', 'Pars nova'];

test('every cyclic five-brand window contains five distinct customers, including the roster boundary', () => {
  for (let start = 0; start < roster.length; start++) {
    const window = partnerWindow(roster, start);
    assert.equal(window.length, 5);
    assert.equal(new Set(window).size, 5);
  }
  assert.deepEqual(partnerWindow(roster, roster.length - 1), ['Pars nova', 'THT', 'SZDC', 'Skoda', 'CZ LOKO']);
});

test('five-step advance reveals every brand and wraps to the initial window', () => {
  const starts = Array.from({length: roster.length}, (_, step) => partnerWindow(roster, step));
  assert.deepEqual(starts.at(-1).slice(1), starts[0].slice(0, 4));
  assert.deepEqual(new Set(starts.flat()), new Set(roster));
  assert.deepEqual(partnerWindow(roster, roster.length), roster.slice(0, 5));
});

test('roster smaller than a full five-slot window is rejected', () => {
  assert.throws(() => partnerWindow(['one', 'two'], 0), RangeError);
});

test('physical track has five real slots through the animated final-to-first boundary', () => {
  const track = partnerTrack(roster, 5);
  assert.equal(track.length, roster.length + 5, 'five authentic head logos back the visible tail clones');
  for (let start = 0; start <= roster.length; start++) {
    const rendered = physicalPartnerWindow(track, start, 5);
    assert.equal(rendered.length, 5, `five physical slots at track position ${start}`);
    assert.equal(new Set(rendered).size, 5, `no repeated customer at track position ${start}`);
  }
  assert.deepEqual(physicalPartnerWindow(track, roster.length - 1), ['Pars nova', 'THT', 'SZDC', 'Skoda', 'CZ LOKO']);
  assert.deepEqual(physicalPartnerWindow(track, roster.length), ['THT', 'SZDC', 'Skoda', 'CZ LOKO', 'HZS']);
  assert.deepEqual(physicalPartnerWindow(track, roster.length).slice(0, 4), roster.slice(0, 4));
});
