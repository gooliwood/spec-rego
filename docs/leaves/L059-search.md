# L059-search

`contains`, `indexof`, `indexof_n` and `strings.count`, in
`src/builtins/search.js`.

All four search a string for a substring and count indices in code points.
`indexof` gives the first occurrence's index or -1; `indexof_n` gives every
occurrence's index, overlapping ones included; both refuse the empty needle with
`empty search character`. `strings.count` counts non-overlapping occurrences,
the empty needle counting one more than the haystack's code points.
`contains` is true of the empty needle everywhere. A non-string operand is
the `eval_type_error` `<name>: operand <pos> must be string but got <type>`.
