regress 0.12.0 from https://github.com/ridiculousfish/regress (MIT OR Apache-2.0, both texts stand here), without its tests.

Two functions are changed only to be quicker; tests with "swoopdive" in their name hold each against what it was:
- `add_icase_code_points` in src/unicode.rs: the original needs about 5 ms for each `\p{L}` in an expression with the flags `iu`, and SwoopDive has hundreds of those; now about 0.1 ms.
- `add_set` in src/codepointset.rs: `[\p{L}\p{M}\p{N}]` was put together with one insertion for each interval.

Two mistakes are mended:
- without the flag `u`, `/s/i` matched "ſ" and `/i/i` matched "ı". ECMAScript says that a letter beyond ASCII never folds into ASCII there (`uppercase` in src/unicode.rs);
- on text that is all ASCII, `/\uFEFF?a/` found nothing in "a": a loop over a letter above U+00FF counted as failed instead of as zero times (`with_scm_loop_impl` and `with_scm_compute_max` in src/classicalbacktrack.rs).
