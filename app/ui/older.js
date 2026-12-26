'use strict';
/**
 * For a web view that is older than these pages: macOS 12 and 13 come with one that has no :has() (Safari before 15.4) and no @container (before 16). There this puts a class on whatever the style sheets
 * ask about, and right behind each such rule stands the same one with the class, in "@supports not". A newer web view needs none of it, and nothing happens here. test/app-older.test.js keeps both in step.
 * The names o.o and #o.o in those rules belong to nothing: they give the class the weight that :has() has.
 */
(() => {
  const HAS = [ // where the class goes, what has to be in there, the class
    ['html', ':scope body.box', 'has-box'], ['body.box', ':scope #box.asking', 'has-asking'], ['body.box', ':scope #box.voice', 'has-voice'], ['body.box', ':scope #box.tiny', 'has-tiny'],
    ['#box form', ':scope #with > :not([hidden])', 'has-with'], ['#with, #what, .pair', ':scope > :not([hidden])', 'has-some'], ['#box', ':scope #files:not([hidden])', 'has-files'], ['#box', ':scope #stop:not([hidden])', 'has-stop'],
    ['#box', ':scope #told.bad:not([hidden]), :scope #answer:not([hidden]), :scope #plan:not([hidden]), :scope #watch:not([hidden])', 'has-loud'], ['.set', ':scope > button:not(.q)', 'has-button'], ['nav', ':scope .dot:not([hidden])', 'has-dot'],
    ['div', ':scope > .maker:first-child', 'has-first-mark'], ['button', ':scope > .maker', 'has-mark'],
  ];
  const WIDTHS = [['most-34', (w) => w <= 34], ['most-24', (w) => w <= 24], ['most-20', (w) => w <= 20], ['least-22', (w) => w >= 22], ['least-17h', (w) => w >= 17.5]]; // of the bar, in rem
  const put = (e, name, on) => { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); };
  function classes() { for (const [where, what, name] of HAS) for (const e of document.querySelectorAll(where)) put(e, name, !!e.querySelector(what)); }
  function widths() { const b = document.body; if (!b || !b.classList.contains('box')) return; const c = getComputedStyle(b); const w = (b.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)) / 16; for (const [name, is] of WIDTHS) put(b, name, is(w)); }
  const lacks = (test) => !(window.CSS && CSS.supports && CSS.supports(test));
  if (lacks('selector(:has(a))')) { new MutationObserver(classes).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] }); classes(); }
  if (lacks('(container-type: inline-size)')) { const w = () => { widths(); new ResizeObserver(widths).observe(document.body); }; if (document.body) w(); else document.addEventListener('DOMContentLoaded', w); }
})();
