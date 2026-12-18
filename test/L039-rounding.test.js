import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rego } from '../src/index.js';

const bound = (query, opts = {}) =>
  JSON.parse(rego({ modules: [], query, ...opts })).map((r) => r.bindings ?? {});
const value = (query, opts) => bound(`x := ${query}`, opts)[0]?.x;

test('abs is the magnitude, in the small-int window and past it', () => {
  assert.equal(value('abs(-10)'), 10);
  assert.equal(value('abs(10)'), 10);
  assert.equal(value('abs(-1.5)'), 1.5);
  assert.equal(value('abs(0)'), 0);
  assert.equal(value('abs(-2147483648)'), 2147483648);
  assert.equal(value('abs(-9223372036854775808)'), 9223372036854775808);
});

test('ceil and floor round towards and away from zero as OPA does', () => {
  assert.equal(value('ceil(1.01)'), 2);
  assert.equal(value('ceil(1)'), 1);
  assert.equal(value('ceil(-1.99999)'), -1);
  assert.equal(value('ceil(-0.5)'), 0);
  assert.equal(value('floor(1.99)'), 1);
  assert.equal(value('floor(1)'), 1);
  assert.equal(value('floor(-1.001)'), -2);
  assert.equal(value('floor(-0.5)'), -1);
  assert.equal(value('ceil(2222.2222222222)'), 2223);
});

test('round is half away from zero', () => {
  assert.equal(value('round(0.5)'), 1);
  assert.equal(value('round(1.5)'), 2);
  assert.equal(value('round(2.4)'), 2);
  assert.equal(value('round(-0.5)'), -1);
  assert.equal(value('round(-1.5)'), -2);
  assert.equal(value('round(-2.4)'), -2);
  assert.equal(value('round(3)'), 3);
});

test('a non-number operand is the operand type error, strict or not', () => {
  assert.deepEqual(bound('x := abs(input)', { input: '"a"' }), []);
  assert.throws(
    () => rego({ modules: [], query: 'x := ceil(input)', input: '"a"', strict: true }),
    (e) => e.code === 'eval_type_error' && e.message === 'ceil: operand 1 must be number but got string',
  );
});
