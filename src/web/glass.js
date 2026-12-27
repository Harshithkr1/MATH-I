/* EqImage clear-glass refraction. Side-effect script: import it once (import './glass.js') or add <script src="glass.js"></script>.
   Chromium only (Chrome, Edge, Electron, Android WebView): builds one SVG displacement filter per glass element, sized in pixels
   (percent sizes do not work inside backdrop-filter), and turns on <html class="refract">. Everywhere else it does nothing and the
   plain CSS glass in chrome.css is used. Screens under 721px wide skip it to save battery. */
(function () {
  'use strict';
  var MAP = 'data:image/png;base64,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';
  var ua = navigator.userAgent;
  if (!/Chrome\/|Chromium\/|Edg\//.test(ua) || /CriOS|FxiOS/.test(ua)) return;
  if (!window.matchMedia || !window.ResizeObserver) return;
  var NS = 'http://www.w3.org/2000/svg', root = document.documentElement, svg, defs, n = 0, els = [];
  var SEL = '.pill, .popover, .photo-frame, .equation-panel, .action-pill', SKIP = '.popover-actions .mini-btn, .seg-btn, .chip';
  var mq = window.matchMedia('(min-width: 721px)');

  function el(name, attrs) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function matrix(ch) { var v = ['0 0 0 0 0', '0 0 0 0 0', '0 0 0 0 0', '0 0 0 1 0']; v[ch] = ch === 0 ? '1 0 0 0 0' : ch === 1 ? '0 1 0 0 0' : '0 0 1 0 0'; return v.join('  '); }

  function build(node) {
    var id = 'eq-g' + (++n);
    var f = el('filter', { id: id, x: '0', y: '0', width: '10', height: '10', filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    var img = el('feImage', { x: '0', y: '0', width: '10', height: '10', preserveAspectRatio: 'none', result: 'map' });
    img.setAttribute('href', MAP);
    f.appendChild(img);
    f.appendChild(el('feGaussianBlur', { 'in': 'SourceGraphic', stdDeviation: '1.4', result: 'soft' }));
    var maps = [];
    ['r', 'g', 'b'].forEach(function (c, i) {
      var d = el('feDisplacementMap', { 'in': 'soft', in2: 'map', scale: '10', xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + c });
      f.appendChild(d); maps.push(d);
      f.appendChild(el('feColorMatrix', { 'in': 'd' + c, type: 'matrix', values: matrix(i), result: 'c' + c }));
    });
    f.appendChild(el('feBlend', { 'in': 'cr', in2: 'cg', mode: 'screen', result: 'rg' }));
    f.appendChild(el('feBlend', { 'in': 'rg', in2: 'cb', mode: 'screen' }));
    defs.appendChild(f);
    var rec = { node: node, id: id, f: f, img: img, maps: maps };
    node.style.setProperty('--g-filter', 'url(#' + id + ')');
    return rec;
  }
  function size(rec, w, h) {
    if (w < 8 || h < 8) return;
    var s = Math.max(5, Math.min(26, Math.min(w, h) * 0.065));
    var W = String(Math.round(w)), H = String(Math.round(h));
    rec.f.setAttribute('width', W); rec.f.setAttribute('height', H);
    rec.img.setAttribute('width', W); rec.img.setAttribute('height', H);
    [0.9, 1, 1.12].forEach(function (k, i) { rec.maps[i].setAttribute('scale', (s * k).toFixed(1)); });
  }

  var ro = new ResizeObserver(function (list) {
    list.forEach(function (e) {
      for (var i = 0; i < els.length; i++) if (els[i].node === e.target) {
        var b = e.borderBoxSize && e.borderBoxSize[0];
        size(els[i], b ? b.inlineSize : e.contentRect.width, b ? b.blockSize : e.contentRect.height);
      }
    });
  });

  function start() {
    if (svg) return;
    svg = el('svg', { width: '0', height: '0', 'aria-hidden': 'true', focusable: 'false' });
    svg.style.cssText = 'position:absolute;width:0;height:0';
    defs = el('defs', {}); svg.appendChild(defs); document.body.appendChild(svg);
    var nodes = document.querySelectorAll(SEL);
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].matches(SKIP)) continue;
      var rec = build(nodes[i]); els.push(rec);
      var r = nodes[i].getBoundingClientRect(); size(rec, r.width, r.height);
      ro.observe(nodes[i]);
    }
    root.classList.add('refract');
  }
  function stop() { root.classList.remove('refract'); }
  function sync() { if (mq.matches) start(), root.classList.add('refract'); else stop(); }

  function boot() {
    if (!document.querySelector(SEL) && document.readyState !== 'complete') {
      window.addEventListener('load', boot, { once: true });
      return;
    }
    sync();
    if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync);
  }
  if (document.readyState === 'complete') boot(); else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
