# L039-rounding

`abs`, `ceil`, `floor` and `round`, as OPA's `topdown/arithmetic.go` runs them.

- `src/builtins/rounding.js` registers the four builtins. An operand in the int32 window
  (read from the number's text as `util.Atoi64` reads it) is answered exactly: `abs` is the
  magnitude and the other three are the identity. Any other number goes through a
  `big.Float` of 64 bits of precision (`arith/bigfloat.js`, L038-arith's float): `abs`
  clears the sign, `ceil` and `floor` truncate and step one towards the side the fraction
  fell on, and `round` adds or subtracts a half away from zero before truncating, so a
  half rounds away from zero. The result prints as `FloatToNumber` writes it
  (`arith/format.js`).
- A non-number operand is the operand type error `operand 1 must be number but got <type>`.
