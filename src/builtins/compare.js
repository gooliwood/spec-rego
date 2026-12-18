// L015-compare: `==`, `!=`, `<`, `<=`, `>`, `>=` over OPA's total order. Its row is in DESIGN.md "Leaves".
//
// OPA's comparison builtins (topdown/builtins.go: builtinEqual, builtinNotEqual, builtinLT, builtinLTE,
// builtinGT, builtinGTE) all decide by ast.Compare, the total order of values: by type first (null < boolean <
// number < string < array < object < set), then within the type. core/value.js's compare() is that order and
// equal() its equality, so each builtin here is one reading of compare()'s sign. The catalogue declares every
// operand `any`: no operand type is refused, and no comparison of two values fails, so these never throw.
//
// L005-eval answers these six names inside the evaluator (eval/eval/builtins.js SIMPLE_BUILTINS) as a stopgap
// until this leaf lands, and that stopgap leaves ordered comparisons of composite values undefined. Registering
// the table entries alone would never be reached, so this module also retires the six names from
// SIMPLE_BUILTINS: from then on the evaluator's builtin-table path (output argument, strict errors and all)
// calls the functions below, which is the form DESIGN.md "Builtins" gives a builtin.

import { SIMPLE_BUILTINS } from '../eval/eval/builtins.js';
import { defineBuiltin } from '../core/registry.js';
import { compare, equal } from '../core/value.js';

const NAMES = ['equal', 'neq', 'lt', 'lte', 'gt', 'gte'];
for (const name of NAMES) SIMPLE_BUILTINS.delete(name);

defineBuiltin('equal', { fn: ([a, b]) => equal(a, b) });
defineBuiltin('neq', { fn: ([a, b]) => !equal(a, b) });
defineBuiltin('lt', { fn: ([a, b]) => compare(a, b) < 0 });
defineBuiltin('lte', { fn: ([a, b]) => compare(a, b) <= 0 });
defineBuiltin('gt', { fn: ([a, b]) => compare(a, b) > 0 });
defineBuiltin('gte', { fn: ([a, b]) => compare(a, b) >= 0 });
