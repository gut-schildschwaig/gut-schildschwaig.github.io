/**
 * Revierkarte: Karte, Ebenen, Standort, Legende, Info beim Antippen, Widmung.
 * Speicher-Schlüssel nur mit Präfix RK.PREFIX + ':' (siehe README, Trennung).
 */
(function () {
  var P = RK.PREFIX + ':';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function lies(k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function schreib(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} }

  var A = RK.ausschnitt, gebiet = L.latLngBounds([[A[1], A[0]], [A[3], A[2]]]);
  var map = L.map('karte', { zoomControl: false, attributionControl: false, minZoom: RK.zoom.min, maxZoom: RK.zoom.max,
    zoomSnap: 0.25, wheelPxPerZoomLevel: 45, wheelDebounceTime: 10, bounceAtZoomLimits: false, maxBounds: gebiet.pad(0.5), maxBoundsViscosity: 0.85,
    renderer: L.canvas({ tolerance: 8, padding: 0.5 }) });
  /* Start: gerade so weit hineingezoomt, dass die Karte den ganzen Bildschirm bedeckt (kein heller Rand),
     mittig auf dem Revier und nie über den Kartenrand hinaus. */
  function startAnsicht(mitte) {
    var z = map.getBoundsZoom(gebiet, true);
    map.setView(mitte || gebiet.getCenter(), z, { animate: false });
    map.panInsideBounds(gebiet, { animate: false });
  }
  startAnsicht();
  RKZoom.touchpad(map);
  // Safari (iPhone und Mac): Seite selbst nie mit zwei Fingern zoomen — nur die Karte zoomt
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  L.control.scale({ position: 'bottomright', metric: true, imperial: false, maxWidth: 90 }).addTo(map);

  var wahl = lies('wahl', {});   // { ebenenId: true/false, grund: 'orthofoto' } — Schlüssel 'wahl' seit 0.3.3 (Start = Luftbild ohne Ebenen)
  var grundLayer = null, vorhanden = {}, grenzeBounds = null;
  var teilLayer = [];                                  // je Ebene: Liste der Leaflet-Layer ihrer Teile

  /* ---------- Titel & Quellen ---------- */
  document.title = RK.titel;
  $('version').textContent = RK.titel + ' · ' + RK.VERSION;
  $('quellen').innerHTML = (RK.quellen || []).map(function (q) { return '<p class="fuss">' + q + '</p>'; }).join('');

  /* ---------- Grundkarte ---------- */
  function aktuelleGrund() { return RK.grundkarten.filter(function (x) { return x.id === (wahl.grund || RK.startGrund); })[0] || RK.grundkarten[0]; }
  function zeigeGrund(id) {
    wahl.grund = id; var g = aktuelleGrund();
    if (grundLayer) map.removeLayer(grundLayer);
    grundLayer = new Buendel.Ebene(g.buendel, { maxNativeZoom: g.maxNativ, maxZoom: RK.zoom.max, keepBuffer: 4, zIndex: 1, bounds: gebiet }).addTo(map);
    wahl.grund = g.id; schreib('wahl', wahl);
    legende(); kartenName();
  }

  /* ---------- Ebenen ---------- */
  function an(e) { return e.fest || (wahl[e.id] != null ? wahl[e.id] : !!e.an); }
  function deckkraft(e) { var d = lies('deckkraft', {}); return d[e.id] != null ? d[e.id] : (e.deckkraft == null ? 1 : e.deckkraft); }
  var zahl = function (v, st) { return Number(v).toLocaleString('de-DE', { maximumFractionDigits: st == null ? 1 : st }); };

  function laenge(g) {
    var m = 0, linien = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
    linien.forEach(function (c) { for (var i = 1; i < c.length; i++) m += L.latLng(c[i - 1][1], c[i - 1][0]).distanceTo(L.latLng(c[i][1], c[i][0])); });
    return m;
  }
  function info(teil, f) {
    var p = f.properties || {}, k = teil.klassen && teil.klassen.werte[p[teil.klassen.feld]];
    var extra = '', eigen = null;
    if (teil.verlauf) {                     // Rückegasse: ganze Gasse zeigen, nicht nur das angetippte Stück
      var gz = teil._gassen && teil._gassen[p.g];
      var w = gz ? gz.properties.w : p[teil.verlauf.feld];
      eigen = { saum: '#2a140c', farbe: '#ffffff' };
      extra = '<dt>Spur</dt><dd>' + (w < 0.35 ? 'unsicher' : w < 0.7 ? 'wahrscheinlich' : 'deutlich') + '</dd>' +
        '<dt>Herkunft</dt><dd>' + (p.q === 'H' ? 'von Hand nachgezogen' : 'berechnet') + '</dd>';
      if (gz) { f = gz; extra += '<dt>Länge</dt><dd>' + zahl(Math.round(laenge(f.geometry) / 10) * 10, 0) + ' m</dd>'; }
    }
    var zeilen = extra + (k ? '<dt>Klasse</dt><dd>' + esc(k.name) + '</dd>' : '') + (teil.felder || []).filter(function (x) { return p[x[0]] !== '' && p[x[0]] != null; })
      .map(function (x) { var v = p[x[0]]; return '<dt>' + esc(x[1]) + '</dt><dd>' + esc(typeof v === 'number' ? zahl(v, x[3]) : v) + (x[2] ? ' ' + esc(x[2]) : '') + '</dd>'; }).join('');
    $('info-inhalt').innerHTML = '<h3>' + esc(p.name || teil.name || '') + '</h3>' + (zeilen ? '<dl>' + zeilen + '</dl>' : '') +
      (teil.hinweis ? '<p class="info-hinweis">' + esc(teil.hinweis) + '</p>' : '');
    markiere(f, eigen);
    oeffne('blatt-info');
  }

  /* Angetipptes Objekt hervorheben (Weg, Haus, Bach …): heller Saum + Linie in der Akzentfarbe, Flächen leicht getönt.
     Eigene SVG-Ebene über allem, damit sie weich einblenden kann; verschwindet mit dem Info-Blatt. */
  var markierung = null, markRenderer = L.svg({ padding: 0.5 });
  function akzent() { return getComputedStyle(document.documentElement).getPropertyValue('--akzent').trim() || '#8a2f1d'; }
  function markiere(f, eigen) {
    entmarkiere();
    // eigen: {saum, farbe} für Ebenen, deren Farben der Akzentfarbe zu ähnlich sind (Rückegassen: rot)
    var farbe = eigen ? eigen.farbe : akzent(), flaeche = /Polygon/.test(f.geometry && f.geometry.type);
    var saum = L.geoJSON(f, { renderer: markRenderer, interactive: false,
      style: function () { return { color: eigen ? eigen.saum : '#fffefa', weight: 11, opacity: eigen ? 0.9 : 0.75, fill: false, lineCap: 'round', lineJoin: 'round', className: 'markierung' }; } });
    var linie = L.geoJSON(f, { renderer: markRenderer, interactive: false,
      style: function () { return { color: farbe, weight: 4, opacity: 1, fill: flaeche, fillColor: farbe, fillOpacity: 0.3, lineCap: 'round', lineJoin: 'round', className: 'markierung' }; } });
    markierung = L.featureGroup([saum, linie]).addTo(map);
  }
  function entmarkiere() { if (markierung) { map.removeLayer(markierung); markierung = null; } }

  // Linien werden beim Herauszoomen feiner (Übersicht bleibt ruhig), ab Zoom 16 volle Breite
  function faktor() { return Math.max(0.4, Math.min(1, 0.4 + (map.getZoom() - 13) * 0.2)); }
  function mische(stopps, w) {               // Farbverlauf [[wert, '#rrggbb'], …] an Stelle w
    for (var i = 1; i < stopps.length && w > stopps[i][0]; i++);
    var a = stopps[Math.max(0, i - 1)], b = stopps[Math.min(i, stopps.length - 1)];
    var t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (w - a[0]) / (b[0] - a[0])));
    var h = function (c, j) { return parseInt(c.substr(1 + 2 * j, 2), 16); };
    return '#' + [0, 1, 2].map(function (j) { return ('0' + Math.round(h(a[1], j) + (h(b[1], j) - h(a[1], j)) * t).toString(16)).slice(-2); }).join('');
  }
  function stilFuer(teil, f) {
    if (teil.verlauf) {
      var v = teil.verlauf, w = f && f.properties ? +f.properties[v.feld] || 0 : 1;
      return { color: mische(v.farben, w), weight: (v.breite[0] + (v.breite[1] - v.breite[0]) * w) * faktor(), opacity: 1, lineCap: 'round', lineJoin: 'round' };
    }
    var k = teil.klassen && f && f.properties ? teil.klassen.werte[f.properties[teil.klassen.feld]] : null;
    var st = Object.assign({ lineCap: 'round', lineJoin: 'round' }, teil.stil, k ? { color: k.color, weight: k.weight } : null);
    if (!teil.fest) st.weight = st.weight * faktor();
    return st;
  }
  map.on('zoomend', function () {
    RK.ebenen.forEach(function (e) { e.teile.forEach(function (t) {
      if (t.typ === 'vektor' && !t.fest && t._linien) t._linien.setStyle(function (f) { return stilFuer(t, f); });
      if (t._saum && !t.fest) t._saum.setStyle(saumStil(t));
    }); });
  });

  var rasterZ = 2;
  RK.ebenen.slice().reverse().forEach(function (e) {      // von unten nach oben anlegen
    var idx = RK.ebenen.indexOf(e); teilLayer[idx] = [];
    e.teile.slice().reverse().forEach(function (t) {
      if (t.typ === 'raster') {
        teilLayer[idx].push(new Buendel.Ebene(t.buendel, { maxNativeZoom: t.maxNativ, maxZoom: RK.zoom.max, opacity: deckkraft(e), keepBuffer: 4, zIndex: rasterZ++, bounds: gebiet }));
        vorhanden[e.id] = true;
      }
    });
  });

  function saumStil(t) {
    var st = Object.assign({ lineCap: 'round', lineJoin: 'round' }, t.saum);
    if (!t.fest) st.weight = st.weight * faktor();
    return st;
  }
  async function ladeTeil(e, t) {
    try {
      var r = await fetch(t.datei); if (!r.ok) throw 0;
      var gj = await r.json(); if (!(gj.features && gj.features.length)) throw 0;
      // Saum zuerst anlegen: Leaflet stapelt Gruppen in Anlege-Reihenfolge, der Saum muss unter der Linie liegen
      var saumDaten = gj;
      if (t.verlauf) {                      // Stücke einer Gasse zusammenfassen: ein Saum je Gasse, ganze Gasse beim Antippen
        var gr = {}, ws = {};               // ws: längengewichtete Spur je Gasse
        gj.features.forEach(function (f) {
          var g = f.properties.g, m = laenge(f.geometry);
          (gr[g] = gr[g] || []).push(f.geometry.coordinates);
          ws[g] = ws[g] || [0, 0]; ws[g][0] += m * f.properties[t.verlauf.feld]; ws[g][1] += m;
        });
        t._gassen = {};
        saumDaten = { type: 'FeatureCollection', features: Object.keys(gr).map(function (g) {
          return (t._gassen[g] = { type: 'Feature', properties: { g: +g, w: ws[g][1] ? ws[g][0] / ws[g][1] : 0 }, geometry: { type: 'MultiLineString', coordinates: gr[g] } });
        }) };
      }
      var saum = t.saum ? L.geoJSON(saumDaten, { style: function () { return saumStil(t); }, interactive: false }) : null;
      var lay = L.geoJSON(gj, {
        style: function (f) { return stilFuer(t, f); },
        onEachFeature: function (f, layer) {
          if (t.fest) return;
          layer.on('click', function (ev) { L.DomEvent.stopPropagation(ev); info(t, f); });
        },
        interactive: !t.fest
      });
      t._linien = lay; t._saum = saum;
      if (saum) lay = L.featureGroup([saum, lay]);
      t._layer = lay; vorhanden[e.id] = true;
      if (e.id === 'grenze') grenzeBounds = lay.getBounds();
    } catch (err) { t._layer = null; }
  }
  function ladeAlle() {
    var jobs = [];
    RK.ebenen.forEach(function (e) { e.teile.forEach(function (t) { if (t.typ === 'vektor') jobs.push(ladeTeil(e, t)); }); });
    return Promise.all(jobs).then(function () {
      RK.ebenen.forEach(function (e, idx) {
        e.teile.slice().reverse().forEach(function (t) { if (t._layer) teilLayer[idx].push(t._layer); });
      });
    });
  }

  function anwenden() {
    RK.ebenen.forEach(function (e, idx) {
      var soll = vorhanden[e.id] && an(e);
      teilLayer[idx].forEach(function (l) {
        if (soll && !map.hasLayer(l)) l.addTo(map);
        if (!soll && map.hasLayer(l)) map.removeLayer(l);
      });
    });
    // Vektoren: unterste Ebene zuerst nach vorn, oberste zuletzt
    for (var i = RK.ebenen.length - 1; i >= 0; i--) {
      teilLayer[i].forEach(function (l) { if (map.hasLayer(l) && l.bringToFront) l.bringToFront(); });
    }
    legende();
    kartenName();
  }

  /* Unterzeile im Titel: welche Karte gerade vorliegt */
  function kartenName() {
    var e = RK.ebenen.filter(function (x) { return x.titel && vorhanden[x.id] && an(x); })[0];
    var g = aktuelleGrund();
    var name = e ? e.name : (g.untertitel || g.name);
    var el = $('untertitel');
    if (el.textContent === name) return;
    el.style.opacity = 0;
    setTimeout(function () { el.textContent = name; el.style.opacity = 1; }, el.textContent ? 200 : 0);
  }

  function stufen(farben) {
    var n = farben.length;
    return 'linear-gradient(90deg,' + farben.map(function (f, i) { return f + ' ' + (i / n * 100).toFixed(2) + '% ' + ((i + 1) / n * 100).toFixed(2) + '%'; }).join(',') + ')';
  }
  function legende() {
    var e = RK.ebenen.filter(function (x) { return x.legende && vorhanden[x.id] && an(x); })[0];
    var lg = e ? e.legende : aktuelleGrund().legende;
    var el = $('legende');
    if (!lg) { el.hidden = true; el.parentNode.classList.remove('mit-legende'); if (window.RKAnordnen) RKAnordnen.anwenden(); return; }
    var skala = lg.marken
      ? '<div class="skala marken">' + lg.marken.map(function (m) {
          var letzte = m === lg.marken[lg.marken.length - 1];
          return '<span style="left:' + (100 * m[0] / lg.bis) + '%">' + esc(m[1]) +
            (letzte && lg.einheit ? '<em>' + esc(lg.einheit) + '</em>' : '') + '</span>'; }).join('') + '</div>'
      : '<div class="skala">' + lg.skala.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</div>';
    el.innerHTML = '<div class="verlauf" style="background:' + stufen(lg.farben) + '"></div>' + skala;
    el.hidden = false; el.parentNode.classList.add('mit-legende');
    if (window.RKAnordnen) RKAnordnen.anwenden();
  }

  /* ---------- Ebenen-Blatt ---------- */
  function probe(e) {
    if (e.legende) return '<span class="probe"><span style="width:26px;height:10px;border-radius:3px;background:' + stufen(e.legende.farben) + '"></span></span>';
    var vl = e.teile[0] && e.teile[0].verlauf;
    if (vl) return '<span class="probe"><span style="width:26px;height:5px;border-radius:3px;background:linear-gradient(90deg,' +
      vl.farben.map(function (s) { return s[1] + ' ' + (s[0] * 100) + '%'; }).join(',') + ');box-shadow:0 0 0 1px ' + e.teile[0].saum.color + '"></span></span>';
    var st = e.probe || (e.teile[0] && e.teile[0].stil) || {};
    return '<span class="probe"><svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true"><path d="M2 5h22" stroke="' + st.color + '" stroke-width="3" stroke-linecap="round"' + (st.dashArray ? ' stroke-dasharray="' + st.dashArray + '"' : '') + '/></svg></span>';
  }

  function ebenenListe() {
    $('block-grund').hidden = RK.grundkarten.length < 2;
    $('liste-grund').innerHTML = RK.grundkarten.map(function (g) {
      return '<button type="button" data-grund="' + g.id + '" class="' + (aktuelleGrund().id === g.id ? 'an' : '') + '">' + esc(g.name) + '</button>';
    }).join('');
    $('liste-ebenen').innerHTML = RK.ebenen.filter(function (e) { return !e.fest && vorhanden[e.id]; }).map(function (e) {
      var html = '<label class="zeile"><span class="name">' + probe(e) + esc(e.name) + '</span>' +
        '<input type="checkbox" class="schalter" data-id="' + e.id + '"' + (an(e) ? ' checked' : '') + '></label>';
      if (e.deckkraft != null) {
        var p = Math.round(deckkraft(e) * 100);
        html += '<div class="regler"><span>Deckkraft</span><input type="range" min="20" max="100" step="5" value="' + p + '" data-regler="' + e.id + '" aria-label="Deckkraft ' + esc(e.name) + '"><span>' + p + ' %</span></div>';
      }
      return html;
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#liste-ebenen .schalter'), function (inp) {
      inp.onchange = function () { wahl[inp.dataset.id] = inp.checked; schreib('wahl', wahl); anwenden(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#liste-ebenen [data-regler]'), function (inp) {
      inp.oninput = function () {
        var v = Number(inp.value) / 100, d = lies('deckkraft', {}), id = inp.dataset.regler;
        d[id] = v; schreib('deckkraft', d);
        var idx = RK.ebenen.findIndex(function (x) { return x.id === id; });
        teilLayer[idx].forEach(function (l) { if (l.setOpacity) l.setOpacity(v); });
        inp.nextElementSibling.textContent = inp.value + ' %';
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#liste-grund button'), function (btn) {
      btn.onclick = function () {
        zeigeGrund(btn.dataset.grund);
        Array.prototype.forEach.call(document.querySelectorAll('#liste-grund button'), function (b) { b.classList.toggle('an', b === btn); });
      };
    });
    offlineText();
  }

  var offen = null;
  function oeffne(id) {
    if (offen && offen !== id) $(offen).classList.remove('an'), $(offen).hidden = true;
    offen = id;
    var b = $(id), a = $('abdeckung');
    b.hidden = false; a.hidden = false;
    requestAnimationFrame(function () { b.classList.add('an'); a.classList.add('an'); });
  }
  function schliesse() {
    if (!offen) return;
    var b = $(offen), a = $('abdeckung');
    b.classList.remove('an'); a.classList.remove('an');
    setTimeout(function () { b.hidden = true; a.hidden = true; }, 320);
    if (offen === 'blatt-info') entmarkiere();
    offen = null;
  }
  $('abdeckung').onclick = schliesse;
  // Blatt nach unten ziehen = schließen
  ['blatt-ebenen', 'blatt-info'].forEach(function (id) {
    var b = $(id), y0 = null;
    b.addEventListener('touchstart', function (e) { if (b.scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
    b.addEventListener('touchmove', function (e) { if (y0 == null) return; var d = e.touches[0].clientY - y0; if (d > 0) b.style.transform = 'translateY(' + d + 'px)'; }, { passive: true });
    b.addEventListener('touchend', function (e) {
      if (y0 == null) return; var d = (e.changedTouches[0].clientY - y0); y0 = null; b.style.transform = '';
      if (d > 80) schliesse();
    });
  });

  /* Vollbild: ein Tipp auf die Karte blendet Titel und Legende aus, noch ein Tipp holt sie zurück.
     Doppeltipp (Zoomen) zählt nicht. */
  var tippUhr = null;
  map.on('click', function () {
    clearTimeout(tippUhr);
    tippUhr = setTimeout(vollbild, 280);
  });
  map.on('dblclick', function () { clearTimeout(tippUhr); });

  $('btn-ebenen').onclick = function () { ebenenListe(); oeffne('blatt-ebenen'); };

  /* Titel und Knöpfe frei verschieben (lange drücken) */
  function anordnungZeile() {
    var v = RKAnordnen.verschoben();
    $('btn-anordnung').hidden = !v;
    $('anordnung-text').textContent = v ? 'Eigene Anordnung' : 'Titel und Knöpfe lange drücken, dann verschieben.';
  }
  RKAnordnen.starten(['kopf', 'btn-ebenen', 'btn-standort', 'btn-vollbild']);
  RKAnordnen.beiAenderung(anordnungZeile); anordnungZeile();
  $('btn-anordnung').onclick = function () { RKAnordnen.zuruecksetzen(); };
  function vollbild() { var an = document.body.classList.toggle('vollbild'); $('btn-vollbild').classList.toggle('aktiv', an); }
  $('btn-vollbild').onclick = vollbild;

  /* ---------- Standort ---------- */
  var standort = null, folgen = false;
  $('btn-standort').onclick = function () {
    if (!navigator.geolocation) return hinweis('Standort ist auf diesem Gerät nicht verfügbar.');
    folgen = true; $('btn-standort').classList.add('aktiv');
    if (standort) map.flyTo(standort.getLatLng(), Math.max(map.getZoom(), 15), { duration: 0.6 });
  };
  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(function (p) {
      var ll = [p.coords.latitude, p.coords.longitude];
      if (!standort) standort = L.marker(ll, { interactive: false, icon: L.divIcon({ className: '', html: '<div class="standort"></div>', iconSize: [18, 18] }) }).addTo(map);
      else standort.setLatLng(ll);
      if (folgen) { map.flyTo(ll, Math.max(map.getZoom(), 15), { duration: 0.6 }); folgen = false; }
    }, function () { if (folgen) hinweis('Standort nicht freigegeben.'); folgen = false; $('btn-standort').classList.remove('aktiv'); },
    { enableHighAccuracy: true, maximumAge: 10000 });
  }

  /* ---------- Hinweis ---------- */
  var hTimer = null;
  function hinweis(text) {
    var el = $('hinweis'); el.textContent = text; el.hidden = false;
    clearTimeout(hTimer); hTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  /* ---------- Offline ---------- */
  function offlineText() {
    var s = Offline.stand();
    $('offline-text').textContent = s ? 'Gespeichert am ' + new Date(s.am).toLocaleDateString('de-DE') : 'Karte für unterwegs aufs Gerät laden';
    $('btn-offline').textContent = s ? 'Neu laden' : 'Laden';
  }
  $('btn-offline').onclick = async function () {
    var b = $('btn-offline'); b.disabled = true;
    try {
      await Offline.laden(function (f, g) { $('offline-text').textContent = 'Lädt … ' + Math.round(f / g * 100) + ' %'; });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      offlineText(); hinweis('Karte ist jetzt offline verfügbar.');
    } catch (e) { $('offline-text').textContent = 'Noch keine Kartendaten zum Speichern.'; }
    b.disabled = false;
  };

  /* ---------- Widmung ---------- */
  if (RK.widmung && !lies('widmungGesehen', false)) {
    $('widmung-text').textContent = RK.widmung;
    $('widmung').hidden = false;
    $('btn-widmung').onclick = function () { $('widmung').hidden = true; schreib('widmungGesehen', true); };
  }

  /* ---------- Start ---------- */
  zeigeGrund(wahl.grund);
  ladeAlle().then(function () {
    anwenden();
    if (grenzeBounds) startAnsicht(grenzeBounds.getCenter());
    $('leer').hidden = RK.ebenen.some(function (e) { return vorhanden[e.id]; });
  });

  /* ---------- Ladebild ausblenden (mind. 1,2 s sichtbar) ---------- */
  (function () {
    var el = $('start'); if (!el) return;
    var t0 = Date.now();
    function weg() {
      setTimeout(function () {
        el.classList.add('weg');
        setTimeout(function () { el.remove(); }, 800);
      }, Math.max(0, 1200 - (Date.now() - t0)));
    }
    if (document.readyState === 'complete') weg(); else window.addEventListener('load', weg);
  })();

  /* ---------- Service Worker (nur eigener Ordner) ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
  }
})();
