/* 데일리 브리핑 앱(PWA)
 * 1) 오프라인 도우미(sw.js)를 등록합니다.
 * 2) 폰·PC에서 앱으로 설치할 수 있을 때 왼쪽 아래에 "앱 설치" 버튼을 보여 줍니다.
 *    × 를 누르면 14일 동안 다시 보이지 않습니다. 이미 앱으로 열었으면 보이지 않습니다. */
(function () {
  'use strict';
  var base = window.SITE_BASE || '/';
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(base + 'sw.js').catch(function () {});
    });
  }

  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  if (standalone) { document.documentElement.classList.add('is-app'); return; }

  var KEY = 'pwa-install-dismissed';
  function dismissed() {
    try { var t = +localStorage.getItem(KEY); return t && Date.now() - t < 14 * 864e5; } catch (e) { return false; }
  }

  var deferred = null, box = null;
  function show() {
    if (box || dismissed()) return;
    if (!document.getElementById('pwa-install-css')) {
      var st = document.createElement('style');
      st.id = 'pwa-install-css';
      st.textContent = '.pwa-install{position:fixed;left:20px;bottom:24px;z-index:60;display:flex;align-items:center;gap:2px;background:var(--ink,#0f1b33);color:#fff;border-radius:999px;box-shadow:0 6px 18px rgba(23,32,51,.25);opacity:0;transform:translateY(12px);transition:opacity .2s,transform .2s}.pwa-install.show{opacity:1;transform:none}.pwa-install button{border:0;background:none;color:inherit;cursor:pointer;font:inherit}.pwa-install-go{display:flex;align-items:center;gap:6px;padding:12px 6px 12px 16px;font-size:14px;font-weight:700}.pwa-install-x{padding:10px 14px 10px 8px;font-size:18px;line-height:1;opacity:.7}.pwa-install-x:hover,.pwa-install-go:hover{opacity:1;color:var(--sun,#ffcf5c)}@media (max-width:720px){.pwa-install{left:14px;bottom:calc(16px + env(safe-area-inset-bottom))}}';
      document.head.appendChild(st);
    }
    box = document.createElement('div');
    box.className = 'pwa-install';
    box.innerHTML =
      '<button type="button" class="pwa-install-go" aria-label="데일리 브리핑 앱 설치">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span>앱 설치</span></button>' +
      '<button type="button" class="pwa-install-x" aria-label="설치 안내 닫기">×</button>';
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add('show'); });
    box.querySelector('.pwa-install-go').addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.finally(function () { deferred = null; hide(); });
    });
    box.querySelector('.pwa-install-x').addEventListener('click', function () {
      try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
      hide();
    });
  }
  function hide() { if (box) { box.remove(); box = null; } }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    show();
  });
  window.addEventListener('appinstalled', hide);
})();
