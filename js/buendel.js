/**
 * Kacheln aus Bündeln lesen (werkzeuge/buendeln.py): index.json + teil-N.bin.
 * Online: Range-Anfrage nur für die eine Kachel. Liefert der Server statt 206 die ganze Datei,
 * wird sie einmal im Speicher gehalten und weiter daraus geschnitten.
 * Offline: der Service Worker beantwortet die Range-Anfrage aus dem gespeicherten Bündel.
 */
var Buendel = (function () {
  var indizes = {}, ganz = {};

  function index(basis) {
    if (!indizes[basis]) indizes[basis] = fetch(basis + 'index.json').then(function (r) {
      if (!r.ok) throw new Error('kein Index'); return r.json();
    });
    return indizes[basis];
  }

  async function kachel(basis, z, x, y) {
    var ix = await index(basis), e = ix.k[z + '/' + x + '/' + y];
    if (!e) return null;
    var url = basis + ix.teile[e[0]], typ = 'image/' + ix.typ;
    if (ganz[url]) return new Blob([(await ganz[url]).slice(e[1], e[1] + e[2])], { type: typ });
    var r = await fetch(url, { headers: { Range: 'bytes=' + e[1] + '-' + (e[1] + e[2] - 1) } });
    if (r.status === 206) return new Blob([await r.arrayBuffer()], { type: typ });
    if (!r.ok) throw new Error('Bündel fehlt');
    ganz[url] = r.arrayBuffer();                       // Server kann kein Range: ganze Datei behalten
    return new Blob([(await ganz[url]).slice(e[1], e[1] + e[2])], { type: typ });
  }

  /** Leaflet-Ebene, die Kacheln aus einem Bündel zeichnet. */
  var Ebene = L.GridLayer.extend({
    initialize: function (basis, opt) { this._basis = basis; L.GridLayer.prototype.initialize.call(this, opt); },
    createTile: function (c, fertig) {
      var img = document.createElement('img');
      img.alt = ''; img.setAttribute('role', 'presentation');
      kachel(this._basis, c.z, c.x, c.y).then(function (blob) {
        if (!blob) { img.style.visibility = 'hidden'; return fertig(null, img); }
        var u = URL.createObjectURL(blob);
        img.onload = function () { URL.revokeObjectURL(u); fertig(null, img); };
        img.onerror = function () { URL.revokeObjectURL(u); fertig(new Error('Kachel'), img); };
        img.src = u;
      }).catch(function (err) { img.style.visibility = 'hidden'; fertig(err, img); });
      return img;
    }
  });

  return { Ebene: Ebene, kachel: kachel };
})();
