// L042-bits: bits.and, bits.or, bits.xor, bits.negate, bits.lsh, bits.rsh over arbitrary-precision integers.
// Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/bits.go reads every operand as a big integer exactly (builtins.BigIntOperand over NumberToInt:
// an integer literal, or a fractional or exponent form of an integer value such as 2.0 or 1e3; a genuinely
// fractional value is the floating-point operand error, and a non-number is refused as "integer"), then applies
// math/big's And, Or, Xor, Not, Lsh and Rsh, whose two's-complement reading of a negative operand is the one
// JavaScript's bigint operators already have. A shift count is read as a uint64, so it wraps modulo 2^64, and a
// negative one is refused before that.

import { decimalOf, isInteger, num, toBigInt } from '../core/number.js';
import { operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isNumber } from '../core/value.js';

// The exact integer a number holds, past toBigInt's digit cap as well: value = sign x digits x 10^(exp - len).
function exactInt(n) {
  const fast = toBigInt(n);
  if (fast !== null) return fast;
  const d = decimalOf(n);
  if (d.sign === 0) return 0n;
  const zeros = d.exp - BigInt(d.digits.length);
  return BigInt(d.sign) * BigInt(d.digits) * 10n ** zeros;
}

// builtins.BigIntOperand: an integer of any size, in OPA's words for what it refuses.
function integerOperand(name, pos, value) {
  if (!isNumber(value)) throw operandTypeError(name, pos, value, 'integer');
  if (!isInteger(value)) {
    throw operandError(name, pos, 'must be integer number but got floating-point number');
  }
  return exactInt(value);
}

// The shift count of bits.lsh and bits.rsh: unsigned, read as a uint64.
function shiftOperand(name, value) {
  const b = integerOperand(name, 2, value);
  if (b < 0n) {
    throw operandError(name, 2, 'must be an unsigned integer number but got a negative integer');
  }
  return BigInt.asUintN(64, b);
}

const PAIR_OPS = {
  'bits.and': (a, b) => a & b,
  'bits.or': (a, b) => a | b,
  'bits.xor': (a, b) => a ^ b,
};

function pair(name, [a, b]) {
  const x = integerOperand(name, 1, a);
  const y = integerOperand(name, 2, b);
  return num(PAIR_OPS[name](x, y));
}

function shift(name, [a, b]) {
  const x = integerOperand(name, 1, a);
  const count = shiftOperand(name, b);
  return num(name === 'bits.lsh' ? x << count : x >> count);
}

defineBuiltin('bits.and', { fn: (args) => pair('bits.and', args) });
defineBuiltin('bits.or', { fn: (args) => pair('bits.or', args) });
defineBuiltin('bits.xor', { fn: (args) => pair('bits.xor', args) });
defineBuiltin('bits.negate', { fn: ([a]) => num(~integerOperand('bits.negate', 1, a)) });
defineBuiltin('bits.lsh', { fn: (args) => shift('bits.lsh', args) });
defineBuiltin('bits.rsh', { fn: (args) => shift('bits.rsh', args) });
