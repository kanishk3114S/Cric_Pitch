import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DELIVERIES, OVER_START } from '../src/data/overDemo.js';

describe('Landing over demo', () => {
  it('keeps the equation right after every ball', () => {
    let { needed, left } = OVER_START;
    for (const b of DELIVERIES) {
      needed -= b.runs;
      if (b.legal) left -= 1;
      assert.deepEqual([b.needed, b.left], [needed, left], `${b.over} ${b.mark}`);
    }
    assert.deepEqual([needed, left], [0, 0]);
  });

  it('gives every ball an event, a line and a marked pause', () => {
    for (const b of DELIVERIES) assert.ok(b.event && b.line && /pause$/.test(b.pause));
  });
});
