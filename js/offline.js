/**
 * Offline: lädt alle Kartenkacheln aus daten/kacheln.json in den eigenen Cache (rk-karte-…).
 * Fasst nur Caches mit dem eigenen Präfix an.
 */
var Offline = (function () {
  var CACHE_KARTE = RK.PREFIX + '-karte-v3';
  var SCHLUESSEL = RK.PREFIX + ':offline';

  function stand() {
    try { return JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null'); } catch (e) { return null; }
  }

  async function liste() {
    var r = await fetch('daten/kacheln.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('keine Kachelliste');
    var j = await r.json();
    return Array.isArray(j) ? j : (j.kacheln || []);
  }

  /** fortschritt(fertig, gesamt) wird laufend aufgerufen. */
  async function laden(fortschritt) {
    if (!('caches' in window)) throw new Error('Dieser Browser kann nichts offline speichern.');
    var dateien = await liste(), cache = await caches.open(CACHE_KARTE), fertig = 0, fehler = 0, i = 0;
    async function arbeiter() {
      while (i < dateien.length) {
        var url = dateien[i++];
        try {
          if (!(await cache.match(url))) {
            var r = await fetch(url);
            if (r.ok) await cache.put(url, r); else fehler++;
          }
        } catch (e) { fehler++; }
        fertig++;
        fortschritt(fertig, dateien.length);
      }
    }
    await Promise.all([arbeiter(), arbeiter(), arbeiter(), arbeiter(), arbeiter(), arbeiter()]);
    var s = { am: Date.now(), dateien: dateien.length, fehler: fehler, version: RK.VERSION };
    localStorage.setItem(SCHLUESSEL, JSON.stringify(s));
    return s;
  }

  return { laden: laden, stand: stand, CACHE_KARTE: CACHE_KARTE };
})();
