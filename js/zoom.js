/* Zoomen am Laptop: Touchpad-Zusammenziehen (Safari: gesture-Ereignisse, Chrome/Firefox: Mausrad mit Strg) skaliert
   erst das vorhandene Bild und lädt Kacheln, wenn die Finger stillstehen; rastet weich auf Viertelstufen ein. */
var RKZoom = (function () {
function touchpadPinch(map) {
  if (navigator.maxTouchPoints > 0) return;
  var box = map.getContainer(), z0 = null, punkt = null, aktiv = false, ende = null;
  /* Zoomen wie beim Zusammenziehen am Handy (Leaflet TouchZoom): während der Bewegung wird das vorhandene Kartenbild nur
     skaliert (_move mit pinch), neue Kacheln lädt die Karte erst, wenn die Finger kurz stillstehen (_moveEnd).
     Vorher wurde bei jedem kleinen Schritt neu gezoomt → Kacheln luden ständig nach, die Karte flackerte und wurde blass. */
  function schieben(cp, z) {
    var halb = map.getSize().divideBy(2), scale = map.getZoomScale(z);
    var mitte = map.containerPointToLatLng(halb.add(cp.subtract(halb).multiplyBy(1 - 1 / scale)));
    map._move(mitte, z, { pinch: true, round: false });
  }
  var gleiten = null;
  function zoomUm(cp, z) {
    z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), z));
    if (gleiten) { cancelAnimationFrame(gleiten); gleiten = null; } // weiter gezoomt: Einrasten abbrechen
    if (!aktiv) { map._stop(); map._moveStart(true, false); aktiv = true; }
    schieben(cp, z);
    clearTimeout(ende);
    ende = setTimeout(function () {
      // Auf die nächste Viertelstufe einrasten (krumme Zoomwerte ließen Kacheln verrutschen) — noch innerhalb der Bewegung
      // (ein zweiter Zoom ohne Animation warf alle Kacheln weg → schwarz) und weich gleitend statt mit einem Ruck.
      var von = map.getZoom(), fest = map._limitZoom(von), t0 = null, DAUER = 260;
      function fertig() { gleiten = null; aktiv = false; map._moveEnd(true); }
      if (Math.abs(fest - von) < 1e-6) { fertig(); return; }
      gleiten = requestAnimationFrame(function schritt(ts) {
        if (t0 == null) t0 = ts;
        var f = Math.min(1, (ts - t0) / DAUER), e = 1 - Math.pow(1 - f, 3); // sanft auslaufen
        schieben(cp, von + (fest - von) * e);
        if (f < 1) gleiten = requestAnimationFrame(schritt); else fertig();
      });
    }, 160);
  }
  // Chrome/Firefox/Edge: Zusammenziehen kommt als Mausrad mit Strg in vielen kleinen Schritten. Normales Mausrad bleibt bei Leaflet.
  box.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation();
    var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomUm(map.mouseEventToContainerPoint(e), map.getZoom() - dy * 0.02);
  }, { capture: true, passive: false });
  if (!('ongesturestart' in window)) return;
  // Safari am Mac: eigene gesture-Ereignisse mit Maßstab seit Beginn
  box.addEventListener('gesturestart', function (e) { e.preventDefault(); z0 = map.getZoom(); punkt = map.mouseEventToContainerPoint(e); });
  box.addEventListener('gesturechange', function (e) {
    e.preventDefault();
    if (z0 == null) return;
    zoomUm(punkt, z0 + Math.log2(e.scale));
  });
  box.addEventListener('gestureend', function (e) { e.preventDefault(); z0 = null; });
}
return { touchpad: touchpadPinch };
})();
