/**
 * Einzige Stelle für Inhalte: Titel, Widmung, Karten, Ebenen, Quellen.
 * Grundlage: Kartenpaket quellen/kartenpaket_2026-12-24 (layer.json). Daten baut werkzeuge/daten_aufbauen.py.
 * Fehlende Dateien blendet die App aus (z. B. Rückegassen, bis sie geliefert werden).
 */
var RK = {
  VERSION: '0.4.1',
  PREFIX: 'rk',                     // alle Caches „rk-…“, alle Speicher-Schlüssel „rk:…“ — nie ändern

  titel: 'Gut Schildschwaig',
  widmung: '',                      // erscheint einmal beim ersten Öffnen; leer = keine

  // Passwortabfrage vor der Karte (nur Prüfwert, nicht das Passwort). Neu setzen: werkzeuge/passwort_setzen.py
  zugang: { salz: '8e8df5b3645d9a1191120ead0d490457', runden: 210000, hash: '94ed0c26dda60b568143fd30a5f5652a1f8567485f37e6869ce51784d9c09d26' },

  // Kartenausschnitt des Pakets [West, Süd, Ost, Nord] (WGS84)
  ausschnitt: [10.891938, 47.6580868, 10.9392343, 47.6890568],
  zoom: { min: 12, max: 20 },

  // Pflichtangaben (erscheinen unten im Ebenen-Blatt)
  quellen: [
    'Datenquelle: Bayerische Vermessungsverwaltung – <a href="https://www.geodaten.bayern.de" target="_blank" rel="noopener">www.geodaten.bayern.de</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>), bearbeitet',
    'Stromleitungen © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a> (ODbL)'
  ],

  // Grundkarten: genau eine ist sichtbar
  startGrund: 'orthofoto',            // Grundkarte beim ersten Öffnen
  grundkarten: [
    { id: 'relief', name: 'Relief', buendel: 'daten/relief/', maxNativ: 18,
      legende: { titel: 'Höhe', farben: ['#c2d6ae', '#d3dfb0', '#e2dea6', '#e5d197', '#dfc189', '#d4b07e', '#cba481', '#cdab97', '#dccbc2'],
                 skala: ['840', '920', '1000 m'] } },
    { id: 'orthofoto', name: 'Luftbild', untertitel: 'Luftbild 2024', buendel: 'daten/orthofoto/', maxNativ: 19 }
  ],

  // Ebenen über der Grundkarte, Reihenfolge = von oben nach unten.
  // Jede Ebene hat einen Schalter und besteht aus einem oder mehreren Teilen (raster / vektor).
  ebenen: [
    { id: 'grenze', name: 'Grenze Gut Schildschwaig', an: true, fest: true, teile: [
      { typ: 'vektor', datei: 'daten/vektor/grenze.geojson', fest: true,
        saum: { color: '#ffffff', weight: 6, opacity: 0.9, fill: false },
        stil: { color: '#d7191c', weight: 3, fill: false } }
    ] },
    { id: 'rueckegassen', name: 'Rückegassen', an: false, teile: [
      { typ: 'vektor', datei: 'daten/vektor/rueckegassen.geojson', name: 'Rückegasse',
        // Farbe und Breite stufenlos nach w (0 = unsicher … 1 = deutlich), dunkler Saum je ganzer Gasse
        verlauf: { feld: 'w', farben: [[0, '#ffffb2'], [0.25, '#fecc5c'], [0.5, '#fd8d3c'], [0.75, '#f03b20'], [1, '#a50021']], breite: [1.5, 3] },
        saum: { color: '#3a1a10', weight: 4, opacity: 0.9, fill: false },
        hinweis: 'Aus dem Geländemodell 2021 abgeleitet, im Gelände nicht geprüft. Hellgelb = unsicher, dunkelrot = deutlich.' }
    ] },
    { id: 'infrastruktur', name: 'Infrastruktur', an: false,
      probe: { color: '#404040' }, teile: [
      { typ: 'vektor', datei: 'daten/vektor/stromleitungen.geojson', name: 'Stromleitung',
        stil: { color: '#6a1b9a', weight: 2, dashArray: '4 3' }, felder: [['laenge_m', 'Länge', 'm', 0]] },
      { typ: 'vektor', datei: 'daten/vektor/gebaeude.geojson', name: 'Gebäude',
        stil: { color: '#202020', weight: 0.8, fillColor: '#404040', fillOpacity: 0.9 }, felder: [['flaeche_m2', 'Grundfläche', 'm²', 0]] },
      { typ: 'vektor', datei: 'daten/vektor/verkehrsflaechen.geojson', name: 'Verkehrsfläche',
        stil: { color: '#7a7a7a', weight: 0.8, fillColor: '#d9d9d9', fillOpacity: 0.9 }, felder: [['art', 'Art'], ['bez', 'Bezeichnung'], ['name', 'Name']] }
    ] },
    { id: 'wasser', name: 'Wasser', an: false,
      probe: { color: '#3182bd' }, teile: [
      { typ: 'vektor', datei: 'daten/vektor/fliesswege.geojson', name: 'Fließweg',
        stil: { color: '#3182bd', weight: 2 },
        klassen: { feld: 'klasse', werte: {
          1: { color: '#6baed6', weight: 1, name: '1–5 ha' },
          2: { color: '#3182bd', weight: 2, name: '5–20 ha' },
          3: { color: '#08519c', weight: 3, name: '20–100 ha' },
          4: { color: '#08306b', weight: 5, name: 'über 100 ha' } } },
        felder: [['einzug_ha', 'Einzugsgebiet', 'ha', 1], ['laenge_m', 'Länge', 'm', 0]],
        hinweis: 'Gerechnet aus dem Geländemodell. Fließwege enden in tiefen Becken, weil das Wasser dort vermutlich versickert.' },
      { typ: 'raster', name: 'Fülltiefe', buendel: 'daten/fuelltiefe/', maxNativ: 18 }
    ] },
    { id: 'kronenhoehe', name: 'Kronenhöhe (2021)', an: false, titel: true, deckkraft: 0.85, teile: [
      { typ: 'raster', buendel: 'daten/kronenhoehe/', maxNativ: 18 }
    ], legende: { titel: 'Kronenhöhe 2021',
      farben: ['#ebe6ef', '#ffff73', '#f2d600', '#f0b400', '#b4f0a0', '#4ce600', '#38a800', '#ffbebe', '#ff7f7f', '#e60000', '#bee8ff', '#00c5ff', '#2600ff', '#b2b2b2', '#828282', '#000000'],
      // 16 Klassen à 3 m (0–3 … 42–45, letzte ≥ 45): Marken an der Klassengrenze, Verlauf reicht bis 48
      bis: 48, marken: [[0, '0'], [15, '15'], [30, '30'], [45, '45']], einheit: 'm' } }
  ]
};
