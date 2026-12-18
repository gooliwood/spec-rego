# L042-bits

`bits.and`, `bits.or`, `bits.xor`, `bits.negate`, `bits.lsh` and `bits.rsh` over
arbitrary-precision integers, as OPA's `topdown/bits.go` runs them.

- `src/builtins/bits.js` registers the six builtins. Every operand is read as an exact
  big integer: an integer literal, or a fractional or exponent form of an integer value
  (`2.0`, `1e3`). A genuinely fractional operand is the floating-point operand error, and
  a non-number is refused as `integer`.
- The operations are `math/big`'s `And`, `Or`, `Xor`, `Not`, `Lsh` and `Rsh`; a negative
  operand reads in two's complement, as JavaScript's bigint operators already do, so a
  right shift of a negative number stays negative. A shift count is unsigned and read as
  a uint64, wrapping modulo 2^64; a negative one is the unsigned-operand error.
