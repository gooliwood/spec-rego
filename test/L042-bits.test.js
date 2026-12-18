import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rego } from '../src/index.js';

const bound = (query, opts = {}) =>
  JSON.parse(rego({ modules: [], query, ...opts })).map((r) => r.bindings ?? {});
const value = (query, opts) => bound(`x := ${query}`, opts)[0]?.x;

test('and, or, xor and negate over integers of any size, negatives included', () => {
  assert.equal(value('bits.and(7, 9)'), 1);
  assert.equal(value('bits.and(50, 0)'), 0);
  assert.equal(value('bits.or(7, 9)'), 15);
  assert.equal(value('bits.xor(42, 3)'), 41);
  assert.equal(value('bits.xor(42, 42)'), 0);
  assert.equal(value('bits.negate(42)'), -43);
  assert.equal(value('bits.negate(-1)'), 0);
  assert.equal(value('bits.and(-1, 255)'), 255);
  assert.ok(
    rego({ modules: [], query: 'x := bits.or(18446744073709551616, 1)' }).includes(
      '"x":18446744073709551617',
    ),
  );
});

test('shifts do not overflow and a right shift of a negative stays negative', () => {
  assert.equal(value('bits.lsh(1, 3)'), 8);
  assert.equal(value('bits.lsh(2147483647, 1)'), 4294967294);
  assert.ok(
    rego({ modules: [], query: 'x := bits.lsh(9223372036854775807, 1)' }).includes(
      '"x":18446744073709551614',
    ),
  );
  assert.equal(value('bits.rsh(8, 3)'), 1);
  assert.equal(value('bits.rsh(-8, 2)'), -2);
  assert.equal(value('bits.rsh(-1, 100)'), -1);
  assert.equal(value('bits.lsh(1, 2.0)'), 4);
});

test('a fractional operand and a negative shift are OPA errors', () => {
  assert.throws(
    () => rego({ modules: [], query: 'x := bits.and(input, 42)', input: '7.2', strict: true }),
    (e) =>
      e.code === 'eval_type_error' &&
      e.message === 'bits.and: operand 1 must be integer number but got floating-point number',
  );
  assert.throws(
    () => rego({ modules: [], query: 'x := bits.lsh(7, input)', input: '-1', strict: true }),
    (e) =>
      e.code === 'eval_type_error' &&
      e.message ===
        'bits.lsh: operand 2 must be an unsigned integer number but got a negative integer',
  );
  assert.deepEqual(bound('x := bits.negate(input)', { input: '"a"' }), []);
});
