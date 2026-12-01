---
title: 홈
---

<div class="home-grid">

<aside class="briefing-panel">
  <div class="briefing-head">
    <strong>📰 오늘의 데일리 브리핑</strong>
    <span id="briefing-date"></span>
  </div>
  <div id="briefing-body">브리핑을 불러오는 중입니다…</div>
</aside>

<div class="home-main" markdown="1">

## 소개

인사·총무 업무를 하면서 반복되는 일을 줄이기 위해 직접 만든 도구와, 문제를 해결한 과정을 기록하는 곳입니다.
같은 고민을 하는 분들께 조금이라도 도움이 되면 좋겠습니다.

## 업무 자동화

| 제목 | 한 줄 요약 | 사용 도구 |
|---|---|---|
| [급여명세서 PDF 자동 분할기](payroll-splitter.html) | 여러 명이 묶인 급여명세서·이체증 PDF를 직원별 파일로 나누기 | Python, tkinter, PyInstaller |
| [메일·ERP 발주 알림 자동화](order-alert-automation.html) | 발주 요청 메일을 걸러 시트에 기록하고 메신저로 알림 받기 | Gmail, Apps Script, Google Sheets, Discord |
| [매일 아침 경제 뉴스·날씨 브리핑 봇](daily-briefing-bot.html) | 매일 8시 30분 경제 뉴스 요약과 날씨를 자동으로 받기 | Apps Script, Discord |

## 업무 노하우

- ISO 사후심사 대응 정리 *(준비 중)*
- NAS 저장소 구성 기록 *(준비 중)*

---

*마지막 업데이트: 2026년 12월*

</div>

</div>

<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify/dist/purify.min.js"></script>
<script>
  // Apps Script 웹 앱 주소
  const BRIEFING_URL = 'https://script.google.com/macros/s/AKfycbxRps25hupKvBxl6IMGlSXo_YVkCj7fwmhkClKPnTzKFfMEPyn7-tQDZNUZt0pOWr9TGg/exec';

  (function () {
    const body = document.getElementById('briefing-body');
    const dateEl = document.getElementById('briefing-date');

    if (!BRIEFING_URL) {
      body.textContent = '브리핑 연결 준비 중입니다.';
      return;
    }

    fetch(BRIEFING_URL)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        dateEl.textContent = data.updated ? data.updated + ' 기준' : '';
        body.innerHTML = DOMPurify.sanitize(marked.parse(data.text || ''));
        body.querySelectorAll('a').forEach(function (a) {
          a.target = '_blank';
          a.rel = 'noopener';
        });
      })
      .catch(function () {
        body.textContent = '브리핑을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
      });
  })();
</script>
