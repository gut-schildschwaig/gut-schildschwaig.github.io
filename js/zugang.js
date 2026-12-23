/**
 * Passwortabfrage vor der Karte. Geprüft wird im Gerät: PBKDF2-SHA256 (RK.zugang: salz, runden, hash).
 * Das Passwort selbst steht nirgends im Code. Nach richtiger Eingabe merkt sich das Gerät den Zugang (rk:zugang).
 * Hinweis: Das ist ein Türschild, kein Tresor — die Kartendateien selbst sind nicht verschlüsselt.
 */
(function () {
  var Z = RK.zugang, SCHLUESSEL = RK.PREFIX + ':zugang';
  if (!Z || !Z.hash) return;
  try { if (localStorage.getItem(SCHLUESSEL) === Z.hash) return; } catch (e) {}

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function bytes(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  async function pruefe(pw) {
    var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(Z.salz), iterations: Z.runden }, k, 256);
    return hex(bits) === Z.hash;
  }

  var logo = document.querySelector('#start .start-logo');
  var el = document.createElement('div');
  el.id = 'zugang';
  el.innerHTML = (logo ? logo.outerHTML : '') +
    '<p class="start-name">' + RK.titel + '</p>' +
    '<form class="zugang-form" autocomplete="on">' +
    '<input type="text" name="username" autocomplete="username" value="' + RK.titel + '" hidden>' +
    '<input type="password" id="zugang-pw" name="password" autocomplete="current-password" placeholder="Passwort" aria-label="Passwort" required>' +
    '<button type="submit" class="knopf">Öffnen</button>' +
    '<p class="zugang-fehler" id="zugang-fehler" aria-live="polite"></p></form>';
  document.body.appendChild(el);
  document.documentElement.classList.add('gesperrt');

  el.querySelector('form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var inp = document.getElementById('zugang-pw'), f = document.getElementById('zugang-fehler');
    f.textContent = '';
    var ok = false;
    try { ok = await pruefe(inp.value); } catch (e) { f.textContent = 'Dieser Browser kann das Passwort nicht prüfen.'; return; }
    if (!ok) { f.textContent = 'Passwort stimmt nicht.'; inp.select(); el.classList.remove('wackeln'); void el.offsetWidth; el.classList.add('wackeln'); return; }
    try { localStorage.setItem(SCHLUESSEL, Z.hash); } catch (e) {}
    inp.blur();
    el.classList.add('weg');
    document.documentElement.classList.remove('gesperrt');
    setTimeout(function () { el.remove(); }, 700);
  });
})();
