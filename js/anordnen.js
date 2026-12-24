/**
 * Bedienelemente frei anordnen: lange drücken (0,45 s), dann ziehen und loslassen.
 * Gilt für den Titelkasten und jeden runden Knopf einzeln. Die Lage wird als Anteil des freien Platzes
 * gespeichert (rk:lage), passt sich also an Drehen und andere Bildschirmgrößen an.
 * Zurücksetzen: Ebenen-Blatt → „Anordnung zurücksetzen“.
 */
var RKAnordnen = (function () {
  var KEY = RK.PREFIX + ':lage', HALTEN = 450, TOLERANZ = 8, RAND = 8;
  var lage = {};
  try { lage = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  function speichern() { try { localStorage.setItem(KEY, JSON.stringify(lage)); } catch (e) {} }

  // sichere Ränder (Notch, Home-Balken) als Pixel
  var sonde = document.createElement('div');
  sonde.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:var(--oben) 0 var(--unten) 0';
  document.body.appendChild(sonde);
  function raender() { var s = getComputedStyle(sonde); return { o: parseFloat(s.paddingTop) || 0, u: parseFloat(s.paddingBottom) || 0 }; }

  function grenzen(el) {
    var r = raender();
    return { x0: RAND, y0: r.o + RAND, x1: innerWidth - el.offsetWidth - RAND, y1: innerHeight - r.u - el.offsetHeight - RAND };
  }
  function klemme(v, a, b) { return Math.max(a, Math.min(Math.max(a, b), v)); }
  function stelle(el, x, y) {
    el.classList.add('verschoben');
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  }
  function anwenden() {
    Object.keys(lage).forEach(function (id) {
      var el = document.getElementById(id); if (!el) return;
      var g = grenzen(el), p = lage[id];
      stelle(el, g.x0 + p.x * Math.max(0, g.x1 - g.x0), g.y0 + p.y * Math.max(0, g.y1 - g.y0));
    });
  }

  function beweglich(el) {
    var uhr = null, start = null, ziehen = false, basis = null, sperreKlick = false;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      clearTimeout(uhr);
      uhr = setTimeout(function () {
        ziehen = true; sperreKlick = true;
        var r = el.getBoundingClientRect(); basis = { x: r.left, y: r.top };
        stelle(el, r.left, r.top);
        el.classList.add('hebt');
        try { el.setPointerCapture(start.id); } catch (err) {}
        if (navigator.vibrate) navigator.vibrate(8);
      }, HALTEN);
    });
    el.addEventListener('pointermove', function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!ziehen) { if (Math.abs(dx) > TOLERANZ || Math.abs(dy) > TOLERANZ) { clearTimeout(uhr); start = null; } return; }
      e.preventDefault();
      var g = grenzen(el);
      stelle(el, klemme(basis.x + dx, g.x0, g.x1), klemme(basis.y + dy, g.y0, g.y1));
    });
    function ende() {
      clearTimeout(uhr);
      if (ziehen) {
        // Lage aus left/top, nicht aus getBoundingClientRect (das ist beim Anheben vergrößert)
        var g = grenzen(el), l = parseFloat(el.style.left) || 0, t = parseFloat(el.style.top) || 0;
        lage[el.id] = { x: g.x1 > g.x0 ? klemme((l - g.x0) / (g.x1 - g.x0), 0, 1) : 0, y: g.y1 > g.y0 ? klemme((t - g.y0) / (g.y1 - g.y0), 0, 1) : 0 };
        speichern(); el.classList.remove('hebt'); melde();
        setTimeout(function () { sperreKlick = false; }, 400);
      }
      ziehen = false; start = null;
    }
    el.addEventListener('pointerup', ende);
    el.addEventListener('pointercancel', ende);
    el.addEventListener('lostpointercapture', function () { if (ziehen) ende(); });
    // Nach dem Verschieben kein Klick auslösen (sonst öffnet z. B. das Ebenen-Blatt)
    el.addEventListener('click', function (e) { if (sperreKlick) { e.preventDefault(); e.stopImmediatePropagation(); sperreKlick = false; } }, true);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  var hoerer = [];
  function melde() { hoerer.forEach(function (f) { f(); }); }

  return {
    starten: function (ids) {
      ids.forEach(function (id) { var el = document.getElementById(id); if (el) beweglich(el); });
      anwenden();
      addEventListener('resize', anwenden);
      addEventListener('orientationchange', function () { setTimeout(anwenden, 300); });
    },
    anwenden: anwenden,
    verschoben: function () { return Object.keys(lage).length > 0; },
    zuruecksetzen: function () {
      Object.keys(lage).forEach(function (id) {
        var el = document.getElementById(id); if (!el) return;
        el.classList.remove('verschoben'); el.style.left = ''; el.style.top = '';
      });
      lage = {}; try { localStorage.removeItem(KEY); } catch (e) {} melde();
    },
    beiAenderung: function (f) { hoerer.push(f); }
  };
})();
