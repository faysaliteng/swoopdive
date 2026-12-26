'use strict';
/** Puts the chosen look on this page: the theme and the design for its colours (style.css), the size and the opacity for the bar. The window and the floating bar both load it first, so nothing is seen in the wrong colours. */
function wear(s) {
  const h = document.documentElement; const part = (v) => (Number(v) > 0 ? Number(v) / 100 : 1);
  h.dataset.theme = s.theme || 'ocean'; h.dataset.design = s.design || 'glass'; h.dataset.shows = s.boxShows || 'all'; h.dataset.wide = s.boxWide || 'normal'; h.dataset.floats = s.floats || 'bar'; h.dataset.beside = s.beside || 'box'; h.dataset.side = s.boxSide || 'right';
  h.style.setProperty('--size', part(s.barSize)); h.style.setProperty('--own', part(s.barSeen));
}
/** How many times larger than written this is drawn. An older WebKit has no currentCSSZoom: there it is worked out from what it lies in, or a window would be made too low for a large bar. */
function zoomOf(e) { if (e.currentCSSZoom) return e.currentCSSZoom; let z = 1; for (let n = e; n; n = n.parentElement) z *= Number(getComputedStyle(n).zoom) || 1; return z; }
/** Whether it is drawn at all. Safari before 17.4 has no checkVisibility. */
const isShown = (e) => (e.checkVisibility ? e.checkVisibility() : e.getClientRects().length > 0);
wear(Object.fromEntries(new URLSearchParams(location.search)));
