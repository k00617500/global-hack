// Watches the page until the app takes over. A file that fails to load (a restart, a new release, a
// dropped connection) used to leave the loader turning for ever. Now the page waits and reloads itself.
(function () {
  var KEY = 'latch.boot';
  var LIMIT = 3;
  var busy = false;
  var tries = 0;
  try { tries = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { tries = LIMIT; }
  function save(n) { try { if (n) sessionStorage.setItem(KEY, n); else sessionStorage.removeItem(KEY); return true; } catch (e) { return false; } }
  function loader() { return document.querySelector('.boot'); }
  function tell(text, stuck) {
    var box = loader();
    if (!box) return;
    var p = box.querySelector('p');
    p.textContent = text;
    p.hidden = false;
    if (!stuck) return;
    box.setAttribute('data-stuck', '');
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Try again';
    b.onclick = function () { save(0); location.reload(); };
    p.appendChild(b);
  }
  function retry() {
    if (busy || (document.body && !loader())) return;
    busy = true;
    if (tries >= LIMIT) { tell('Latch could not load. Check the connection or the server.', true); return; }
    tell('Reconnecting');
    var checks = 0;
    (function check() {
      fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(function (r) {
        if (!r.ok) throw new Error();
        if (!loader()) return;
        if (save(tries + 1)) location.reload(); else tell('Latch could not load. Check the connection or the server.', true);
      }).catch(function () {
        if (++checks < 40) setTimeout(check, 1500); else tell('Latch could not load. Check the connection or the server.', true);
      });
    })();
  }
  // Load failures do not bubble, so they are caught on the way down. Anything after start is the app's own business.
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t === window || (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK'))) setTimeout(retry, 600);
  }, true);
  document.addEventListener('DOMContentLoaded', function () {
    try { if (localStorage.getItem('latch.theme') === 'light' && loader()) loader().setAttribute('data-light', ''); } catch (e) { /* Dark is fine. */ }
    var root = document.getElementById('root');
    var seen = new MutationObserver(function () { if (!loader()) { seen.disconnect(); save(0); } });
    seen.observe(root, { childList: true });
    // Slow is not broken: say so, and let the person decide.
    setTimeout(function () { if (loader() && !busy) tell('Still loading'); }, 9000);
    setTimeout(function () { if (loader() && !busy) { busy = true; tell('This is taking too long.', true); } }, 25000);
  });
})();
