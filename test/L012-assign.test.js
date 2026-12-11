import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rego } from '../src/index.js';

const rows = (modules, query, opts = {}) => JSON.parse(rego({ modules, query, ...opts }));
const bound = (modules, query, opts) => rows(modules, query, opts).map((r) => r.bindings ?? {});
const throws = (modules, query, code, message, opts = {}) =>
  assert.throws(
    () => rego({ modules, query, ...opts }),
    (e) => e.code === code && e.message === message,
  );

test('a local is bound in a query and in a rule body', () => {
  assert.deepEqual(bound([], 'x := 1'), [{ x: 1 }]);
  assert.deepEqual(bound([], 'x := 1; y := x'), [{ x: 1, y: 1 }]);
  assert.deepEqual(bound(['package test\np := x if { x := 1 }'], 'data.test.p'), [{}]);
  assert.equal(rows(['package test\np := x if { x := 1 }'], 'data.test.p')[0].expressions[0].value, 1);
});

test('a query may declare input and data, and the result names them', () => {
  assert.deepEqual(bound([], 'input := 1'), [{ input: 1 }]);
  assert.deepEqual(bound([], 'data := 1'), [{ data: 1 }]);
  assert.deepEqual(bound([], 'input := {"a": 1}; input.a == 1'), [{ input: { a: 1 } }]);
  assert.deepEqual(bound([], 'input := 1', { input: '{"a": 1}' }), [{ input: 1 }]);
});

test('a constant, ref or call on the left of := is a compile error', () => {
  throws([], '1 := 2', 'rego_compile_error', 'cannot assign to number');
  throws([], 'x := 1; 1 := x', 'rego_compile_error', 'cannot assign to number');
  throws([], '"a" := "b"', 'rego_compile_error', 'cannot assign to string');
  throws([], 'input.foo := 1', 'rego_compile_error', 'cannot assign to ref');
  throws([], 'count([1]) := 1', 'rego_compile_error', 'cannot assign to call');
  throws(['package test\nf(x) := x'], 'data.test.f(1) := 2', 'rego_compile_error', 'cannot assign to call');
});

test('a rule body may not declare input or data', () => {
  throws(
    ['package test\np := 1 if { input := 1 }'],
    'data.test.p',
    'rego_compile_error',
    'variables must not shadow input (use a different variable name)',
  );
  throws(
    ['package test\np := 1 if { data := 1 }'],
    'data.test.p',
    'rego_compile_error',
    'variables must not shadow data (use a different variable name)',
  );
});

test('a body assign of a function argument is an error', () => {
  throws(
    ['package test\nf(x) := 1 if { x := 2 }'],
    'data.test.f(5)',
    'rego_compile_error',
    'arg x redeclared',
  );
  throws(
    ['package test\nf(input) := 1'],
    'data.test.f(5)',
    'rego_compile_error',
    'args must not shadow input (use a different variable name)',
  );
});

test('an every value shadows an outer local, and the outer binding survives', () => {
  assert.deepEqual(bound([], 'x := 1; every x in [2, 2] { x == 2 }'), [{ x: 1 }]);
  assert.deepEqual(bound([], 'x := 1; every y in [1, 1] { y == x }'), [{ x: 1 }]);
  assert.deepEqual(rows([], 'x := 1; every x in [2, 2] { x == 1 }'), []);
});

test('an assign inside an every body shadows the outer local', () => {
  assert.deepEqual(
    bound([], 'x := 1; every y in [1] { y == 1; x := 2; x == 2 }'),
    [{ x: 1 }],
  );
  assert.deepEqual(
    bound([], 'x := 1; every y in [1] { y == 1; z := x; z == 1 }'),
    [{ x: 1 }],
  );
  assert.deepEqual(
    bound([], 'x := 1; every y in [1] { y == 1; every x in [2] { x == 2 } }'),
    [{ x: 1 }],
  );
});

test('a rule head variable is defined by the body assign', () => {
  assert.deepEqual(bound(['package test\np[x] if { x := 1 }'], 'data.test.p'), [{}]);
  assert.equal(
    rows(['package test\np[x] if { x := 1 }'], 'data.test.p')[0].expressions[0].value['1'],
    true,
  );
  assert.deepEqual(bound(['package test\nf(x) := y if { y := x }'], 'data.test.f(5)'), [{}]);
  assert.equal(rows(['package test\nf(x) := y if { y := x }'], 'data.test.f(5)')[0].expressions[0].value, 5);
});
