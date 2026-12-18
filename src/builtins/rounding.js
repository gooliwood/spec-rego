// L039-rounding: abs, ceil, floor, round. Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/arithmetic.go runs these unary operations in the narrowest representation that holds the
// operand exactly: an int in the int32 window (util.Atoi64 reads a number's text: digits, a sign, zeros after a
// decimal point), then a big.Float of 64 bits of precision. abs is the magnitude; ceil, floor and round are
// identities on a small int and otherwise the big.Float operations arithCeil, arithFloor and arithRound (round
// adds or subtracts a half away from zero, then truncates). The result prints as FloatToNumber writes it, which
// is arith/format.js's floatText over arith/bigfloat.js's float, the same pair L038-arith uses.

import { add, bitLen, fromParts, parseFloat, sub } from './arith/bigfloat.js';
import { floatText } from './arith/format.js';
import { num } from '../core/number.js';
import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';

const MIN_SMALL = -(2n ** 31n);
const MAX_SMALL = 2n ** 31n - 1n;

// The int of the int32 window the number's text is, or null. OPA reads it with util.Atoi64 (digits, a sign,
// zeros after a decimal point, a wrapping int64); a wrapped value never lands back in the int32 window, so
// reading the integer part exactly and checking the window decides the same cases.
function smallInt(n) {
  const m = /^(-?[0-9]+)(?:\.0+)?$/.exec(n.text);
  if (m === null) return null;
  const x = BigInt(m[1]);
  return x >= MIN_SMALL && x <= MAX_SMALL ? x : null;
}

// The integer a float truncates to (big.Float.Int), and whether a fraction was dropped.
function truncated(f) {
  if (f.m === 0n) return { value: 0n, fraction: false };
  const mag = f.e >= 0 ? f.m << BigInt(f.e) : f.m >> BigInt(-f.e);
  const fraction = f.e < 0 && (f.m & ((1n << BigInt(-f.e)) - 1n)) !== 0n;
  return { value: f.neg ? -mag : mag, fraction };
}

// The number a big.Int result prints as: new(big.Float).SetInt(i) keeps at least 64 bits of precision, then
// FloatToNumber writes an integer value in 'f' form.
function integerNumber(i) {
  const mag = i < 0n ? -i : i;
  return num(floatText(fromParts(i, 0, Math.max(64, bitLen(mag)))));
}

const HALF = { neg: false, m: 1n, e: -1, prec: 53 };

const FLOAT_OPS = {
  abs: (f) => num(floatText({ ...f, neg: false })),
  ceil: (f) => {
    const { value, fraction } = truncated(f);
    return integerNumber(fraction && !f.neg ? value + 1n : value);
  },
  floor: (f) => {
    const { value, fraction } = truncated(f);
    return integerNumber(fraction && f.neg ? value - 1n : value);
  },
  round: (f) => integerNumber(truncated(f.neg ? sub(f, HALF) : add(f, HALF)).value),
};

function unary(name, [a]) {
  operandOf(name, 1, a, 'number');
  const x = smallInt(a);
  if (x !== null) return num(name === 'abs' && x < 0n ? -x : x);
  return FLOAT_OPS[name](parseFloat(a.text));
}

defineBuiltin('abs', { fn: (args) => unary('abs', args) });
defineBuiltin('ceil', { fn: (args) => unary('ceil', args) });
defineBuiltin('floor', { fn: (args) => unary('floor', args) });
defineBuiltin('round', { fn: (args) => unary('round', args) });
