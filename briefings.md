---
title: 지난 브리핑 보기
---

[← 홈으로](./)

<div class="archive-grid">

<nav class="archive-list">
  <div class="archive-list-head">📅 날짜 선택</div>
  <ul id="archive-dates"><li class="archive-empty">불러오는 중…</li></ul>
</nav>

<article class="briefing-panel archive-view">
  <div class="briefing-head">
    <strong id="archive-title">📰 데일리 브리핑</strong>
    <span id="briefing-date"></span>
  </div>
  <div id="archive-body">왜쪽에서 날짜를 고르세요.</div>
</article>

</div>

<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify/dist/purify.min.js"></script>
<script>
  const BRIEFING_URL = 'https://script.google.com/macros/s/AKfycbxRps25hupKvBxl6IMGlSXo_YVkCj7fwmhkClKPnTzKFfMEPyn7-tQDZNUZt0pOWr9TGg/exec';

  (function () {
    const listEl = document.getElementById('archive-dates');
    const titleEl = document.getElementById('archive-title');
    const dateEl = document.getElementById('briefing-date');
    const bodyEl = document.getElementById('archive-body');

    function show(item, li) {
      listEl.querySelectorAll('li').forEach(function (x) { x.classList.remove('active'); });
      if (li) li.classList.add('active');
      titleEl.textContent = '📰 ' + item.date;
      dateEl.textContent = item.updated ? item.updated + ' 저장' : '';
      bodyEl.innerHTML = DOMPurify.sanitize(marked.parse(item.text || ''));
      bodyEl.querySelectorAll('a').forEach(function (a) { a.target = '_blank'; a.rel = 'noopener'; });
    }

    fetch(BRIEFING_URL + '?mode=list&limit=60')
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data.items) {
          listEl.innerHTML = '<li class="archive-empty">Apps Script를 새 버전으로 배포하면 목록이 표시됩니다.</li>';
          return;
        }
        if (!data.items.length) {
          listEl.innerHTML = '<li class="archive-empty">저장된 브리핑이 없습니다.</li>';
          return;
        }
        listEl.innerHTML = '';
        data.items.forEach(function (item, i) {
          const li = document.createElement('li');
          li.textContent = item.date;
          li.addEventListener('click', function () { show(item, li); });
          listEl.appendChild(li);
          if (i === 0) show(item, li);
        });
      })
      .catch(function () {
        listEl.innerHTML = '<li class="archive-empty">목록을 불러오지 못했습니다.</li>';
      });
  })();
</script>
