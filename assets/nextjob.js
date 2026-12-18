/* Next job card: shrink-to-fit.
   Works out, for the font the phone is actually using, the biggest size (28px at most) at which every word fits:
   NEXT / JOB clear of the seam, the game name and the line beside the arrow, and everything inside the card.
   All three big words share that size. It measures the words themselves (canvas text measuring) rather than the
   page layout, so it gives the same answer whenever it runs, and re-runs when the card changes size or fonts load. */
(function () {
  "use strict";
  var P = "nextjob__", ARROW = 1.07, MAX = 28, MIN = 16, ONE_LINE_MIN = 26; // the game name goes on one line when it fits at 26px or more
  var ctx = document.createElement("canvas").getContext("2d");
  function style(el) {
    var cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 16;
    return { weight: cs.fontWeight, family: cs.fontFamily, ls: (parseFloat(cs.letterSpacing) || 0) / fs, upper: cs.textTransform === "uppercase" };
  }
  function lines(el) { return el.innerHTML.split(/<br\s*\/?>/i).map(function (t) { var d = document.createElement("div"); d.innerHTML = t; return d.textContent.trim(); }); }
  function width(text, st, size) {
    ctx.font = st.weight + " " + size + "px " + st.family;
    var t = st.upper ? text.toUpperCase() : text;
    return ctx.measureText(t).width + st.ls * size * t.length;
  }
  // the biggest size at which everything fits, with the game name as the given lines (0 if nothing fits)
  function biggest(card, N, floor) {
    var W = card.offsetWidth; if (!W) return 0;
    var left = card.querySelector("." + P + "left ." + P + "big"), name = card.querySelector("." + P + "name"), sub = card.querySelector("." + P + "sub");
    var sl = style(left), sn = style(name), ss = style(sub), L = lines(left), S = sub.textContent.trim();
    for (var s = MAX; s >= floor; s -= 0.5) {
      var lh = 0.94 * s, sub_s = Math.max(12, Math.round(s * 0.57)), ok = true;
      // left: lines centred on the card (52px); seam edge runs from 101px at the top to 73px at the bottom, keep 3px clear
      for (var i = 0; i < L.length && ok; i++) {
        var y = 52 - lh * L.length / 2 + lh * (i + 1) - 0.18 * s;
        if (12 + width(L[i], sl, s) > 101 - 28 * y / 104 - 3) ok = false;
      }
      // right: 100px in, 18px + 12px padding, 8px gap, then the arrow
      var room = W - 100 - 30 - 8 - ARROW * s;
      for (var j = 0; j < N.length && ok; j++) if (width(N[j], sn, s) > room) ok = false;
      if (ok && width(S, ss, sub_s) > room) ok = false;
      if (ok && lh * N.length + 6 + 1.25 * sub_s > 104 - 8) ok = false;
      if (ok) return s;
    }
    return 0;
  }
  function fit(card) {
    if (!card.offsetWidth) return;
    var name = card.querySelector("." + P + "name"), stacked = lines(name), one = [stacked.join(" ")];
    var s = biggest(card, one, ONE_LINE_MIN), oneLine = s > 0;
    if (!oneLine) s = biggest(card, stacked, MIN) || MIN;
    card.classList.toggle("is-oneline", oneLine);
    card.style.setProperty("--nj-big", s + "px");
    card.style.setProperty("--nj-sub", Math.max(12, Math.round(s * 0.57)) + "px");
  }
  function start() {
    var card = document.querySelector("." + P.slice(0, -2));
    if (!card) return;
    var again = function () { fit(card); };
    if (window.ResizeObserver) new ResizeObserver(again).observe(card); else window.addEventListener("resize", again);
    again();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", again);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

