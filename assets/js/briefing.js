/* 데일리 브리핑 사이트 스크립트 — 홈 화면과 브리핑 아카이브 화면을 그립니다. */
(function () {
  'use strict';

  var API = window.BRIEFING_URL;
  var BASE = (window.SITE_BASE || '/').replace(/\/$/, '');
  var IMG = BASE + '/assets/img/';

  var ECON_IMG = { '증시': 'cat-stock', '금리': 'cat-rate', '환율': 'cat-fx', '부동산': 'cat-realestate',
    '산업': 'cat-industry', '정책': 'cat-policy', '고용': 'cat-job', '글로벌': 'cat-global' };
  var HR_IMG = { '임금': 'hr-wage', '근로시간': 'hr-time', '휴가·휴직': 'hr-leave', '안전': 'hr-safety',
    '보험·연금': 'hr-insurance', '채용·고용': 'hr-hiring' };

  /* ───────── 도우미 ───────── */
  function $(s, el) { return (el || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : '#'; }
  function hl(text, q) {
    var s = esc(text);
    if (!q) return s;
    var re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    return s.replace(re, '<mark>$1</mark>');
  }
  function koDate(ymd) {
    if (!ymd) return '';
    var p = ymd.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return p[1] + '월 ' + p[2] + '일 ' + '일월화수목금토'[d.getDay()] + '요일';
  }
  /* 데이터 불러오기
     1) 사이트에 올라간 JSON 파일(/data/*.json)을 먼저 읽고 — 빠름
     2) 없거나 실패하면 Apps Script 웹 앱에서 읽음 — 느리지만 항상 최신
     3) 받은 데이터는 브라우저에 저장해 두었다가, 다음에 열 때 먼저 보여 주고 뒤에서 새로 받아 바꿈 */
  var STATIC = BASE + '/data/';
  var CACHE = 'db1:';
  function fetchJson(url, opt) {
    return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function staticName(params) {
    var q = new URLSearchParams(params || ''), mode = q.get('mode') || 'latest';
    if (mode === 'trend') return 'trend-' + (q.get('days') || 30) + '.json';
    return ['latest', 'list', 'weekly', 'life'].indexOf(mode) > -1 ? mode + '.json' : null;
  }
  function fromApi(params) {
    return fetchJson(API + (params ? (API.indexOf('?') > -1 ? '&' : '?') + params : ''));
  }
  function fetchFresh(params) {
    var name = staticName(params);
    if (!name) return fromApi(params);
    return fetchJson(STATIC + name, { cache: 'no-cache' }).catch(function () { return fromApi(params); });
  }
  function readCache(params) {
    try { var v = localStorage.getItem(CACHE + params); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function writeCache(params, d) {
    try { localStorage.setItem(CACHE + params, JSON.stringify(d)); } catch (e) {}
  }
  // cb는 최대 두 번 불립니다: 저장해 둔 데이터로 한 번, 새 데이터가 다르면 한 번 더
  function load(params, cb, onFail) {
    var cached = readCache(params), shown = cached ? JSON.stringify(cached) : null;
    if (cached) cb(cached);
    fetchFresh(params).then(function (d) {
      writeCache(params, d);
      if (JSON.stringify(d) !== shown) cb(d);
    }).catch(function (e) { if (!cached && onFail) onFail(e); });
  }
  // 다른 탭에서 쓸 데이터를 미리 받아 둠 (탭을 옮기면 바로 뜨도록)
  var PREFETCH = ['mode=latest', 'mode=list&limit=90', 'mode=trend&days=30', 'mode=weekly&limit=26', 'mode=life'];
  function prefetch(skip) {
    setTimeout(function () {
      PREFETCH.forEach(function (p) {
        if (p === skip) return;
        fetchFresh(p).then(function (d) { writeCache(p, d); }).catch(function () {});
      });
    }, 1200);
  }
  function catImg(item, isHr) {
    var map = isHr ? HR_IMG : ECON_IMG;
    return IMG + (map[item.category] || (isHr ? 'hr-etc' : 'cat-etc')) + '.svg';
  }
  function chip(cat, isHr) {
    return '<span class="chip ' + (isHr ? 'hr' : 'c-' + esc(cat)) + '">' + esc(cat || '기타') + '</span>';
  }
  function firstUrl(it) { return safeUrl(it.sources && it.sources[0] && it.sources[0].url); }
  function weatherHtml(w) {
    if (!w) return '';
    return '<img src="' + IMG + 'wx-' + esc(w.icon || 'partly') + '.svg" alt="">' +
      '<div><div class="t">' + esc(w.now) + '°</div>' +
      '<div class="s">' + esc(w.city) + ' ' + esc(w.text) + '<br>' + esc(w.min) + '° / ' + esc(w.max) + '° · ☔ ' + esc(w.rain) + '%</div></div>';
  }
  function mdToHtml(md) {
    if (window.marked && window.DOMPurify) return DOMPurify.sanitize(marked.parse(md || ''));
    return '<p>' + esc(md).replace(/\n/g, '<br>') + '</p>';
  }
  function externalLinks(el) {
    el.querySelectorAll('a[href^="http"]').forEach(function (a) { a.target = '_blank'; a.rel = 'noopener'; });
  }

  /* ───────── 현재 날짜·시간 (한국 시간) ───────── */
  function kstParts(d) {
    var f = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric',
      weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
    var o = {};
    f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function todayKst(offset) {
    var p = kstParts(new Date(Date.now() + (offset || 0) * 86400000));
    return p.year + '-' + ('0' + p.month).slice(-2) + '-' + ('0' + p.day).slice(-2);
  }
  function dayTag(ymd) {
    if (ymd === todayKst()) return '<span class="day-tag today">오늘</span>';
    if (ymd === todayKst(-1)) return '<span class="day-tag">어제</span>';
    return '';
  }
  var clock = $('#clock');
  if (clock) {
    var tick = function () {
      var p = kstParts(new Date());
      clock.querySelector('.clock-date').innerHTML = '<span class="y">' + p.year + '년 </span>' + p.month + '월 ' + p.day + '일 (' + p.weekday + ')';
      clock.querySelector('.clock-time').textContent = (p.hour === '24' ? '00' : p.hour) + ':' + p.minute;
      setTimeout(tick, 60000 - Date.now() % 60000 + 50);   // 다음 정각 분에 맞춰 갱신
    };
    tick();
  }

  /* ───────── 지금 보고 있는 메뉴 표시 ───────── */
  function markNav() {
    var path = location.pathname.replace(BASE, '') || '/', hash = location.hash;
    if (path === '/' || path === '/index.html') path = '/';
    document.querySelectorAll('.nav a').forEach(function (a) {
      var u = new URL(a.href, location.href), p = u.pathname.replace(BASE, '') || '/';
      if (p === '/index.html') p = '/';
      var on = p === path && (p !== '/briefings.html' || (u.hash || '') === (hash === '#econ' ? '' : hash));
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  markNav();
  window.addEventListener('hashchange', markNav);

  /* ───────── 홈 상단: 오늘 날짜 ───────── */
  var heroDate = $('#hero-date');
  if (heroDate) {
    var hp = kstParts(new Date());
    heroDate.textContent = hp.month + '월 ' + hp.day + '일 ' + '일월화수목금토'['일월화수목금토'.indexOf(hp.weekday)] + '요일';
  }

  /* ───────── 상단 메뉴: 스크롤하면 배경 생김 ───────── */
  var topbar = $('.topbar');
  if (document.body.classList.contains('is-home') && topbar) {
    var onScroll = function () { topbar.classList.toggle('scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ───────── 홈 화면 ───────── */
  function initHome() {
    load('mode=latest', function (d) {
      $('#brief-date').innerHTML = d.date ? esc(koDate(d.date)) + dayTag(d.date) : esc(d.updated || '');
      $('#brief-headline').textContent = d.headline || '';
      if (d.headline) $('#hero-lead').textContent = d.headline;
      if (d.updated) {
        var ud = d.updated.slice(0, 10), ut = d.updated.slice(11, 16);
        $('#hero-meta').textContent = (ud === todayKst() ? '오늘 ' : ud === todayKst(-1) ? '어제 ' : koDate(ud) + ' ') + ut + ' 업데이트된 브리핑';
      }

      var list = $('#brief-list') || $('#home-brief .md-mini');
      if (list.classList.contains('md-mini') && d.items && d.items.length) {
        list.outerHTML = '<ol class="brief-list" id="brief-list"></ol>';
        list = $('#brief-list');
      }
      if (d.items && d.items.length) {
        list.innerHTML = d.items.slice(0, 5).map(function (it) {
          return '<li><div>' + chip(it.category) + '<a href="' + firstUrl(it) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a></div></li>';
        }).join('');
      } else if (d.text) {                      // 예전 Apps Script 형식(마크다운)도 표시
        if (list.classList.contains('md-mini')) list.innerHTML = mdToHtml(d.text);
        else list.outerHTML = '<div class="md-mini">' + mdToHtml(d.text) + '</div>';
        externalLinks($('#home-brief'));
      } else {
        list.innerHTML = '<li class="muted">아직 오늘 브리핑이 없습니다.</li>';
      }

      var hr = $('#hr-list');
      if (d.hr && d.hr.length) {
        hr.innerHTML = d.hr.slice(0, 3).map(function (it) {
          return '<li>' + chip(it.category, true) + ' <a href="' + firstUrl(it) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>' +
            (it.point ? '<div class="point">✅ ' + esc(it.point) + '</div>' : '') + '</li>';
        }).join('');
      } else {
        hr.innerHTML = '<li class="muted">새 버전 Apps Script를 연결하면 인사·노무 소식이 여기에 표시됩니다.</li>';
      }

      if (d.spotlight) {
        $('#spot-grid').innerHTML = spotlightHtml(d.spotlight, 4);
        $('#spot-updated').textContent = d.spotlight.updated ? '(' + d.spotlight.updated.slice(5).replace('-', '/') + ' 업데이트)' : '';
      } else {
        $('#spot-grid').innerHTML = '<div class="card empty">키워드 뉴스는 2시간마다 새로 모읍니다. 잠시 후 다시 확인해 주세요.</div>';
      }
      $('#home-alerts').innerHTML = alertsHtml(d.alerts, 4);
      $('#breaking-list').innerHTML = breakingHtml(d.breaking);
      if (d.breaking && d.breaking.updated) $('#breaking-updated').textContent = d.breaking.updated.slice(11, 16) + ' 기준 · 매시간 갱신';
      if (d.terms && d.terms.length) {
        $('#term-body').innerHTML = termsHtml(d.terms.slice(0, 1), true);
        $('#term-card').hidden = false;
      }

      var wk = d.weekly;
      if (wk && wk.title) {
        $('#weekly-title').textContent = wk.title;
        $('#weekly-summary').textContent = wk.summary || '';
        $('#weekly-top').innerHTML = (wk.top3 || []).map(function (t, i) {
          return '<li>' + ['🥇', '🥈', '🥉'][i] + ' ' + esc(t.title) + '</li>';
        }).join('');
      }
    }, function () {
      $('#brief-date').textContent = '불러오지 못했습니다';
      $('#brief-list').innerHTML = '<li class="muted">잠시 후 다시 시도해 주세요.</li>';
      $('#hr-list').innerHTML = '';
      $('#spot-grid').innerHTML = '';
      $('#home-alerts').innerHTML = '';
      $('#breaking-list').innerHTML = '';
    });
    renderLifeMini();
    prefetch('mode=latest');
  }

  /* ───────── 아카이브 화면 ───────── */
  function initArchive() {
    var state = { tab: 'econ', list: null, weekly: null, trend: {}, sel: 0, q: '', days: 30, busy: {} };
    var view = $('#archive-view');
    var dateList = $('#date-list');
    var search = $('#search');
    var archive = $('#archive');

    var qs = new URLSearchParams(location.search).get('q');
    if (qs) { state.q = qs; search.value = qs; }

    function setTab(tab, push) {
      if (['econ', 'hr', 'weekly', 'trend', 'market'].indexOf(tab) < 0) tab = 'econ';
      state.tab = tab;
      document.querySelectorAll('.tabs button').forEach(function (b) {
        b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
      });
      if (push) history.replaceState(null, '', location.pathname + location.search + (tab === 'econ' ? '' : '#' + tab));
      markNav();
      archive.classList.toggle('no-nav', tab === 'trend' || tab === 'market');
      search.hidden = tab === 'weekly';
      state.sel = 0;
      render();
    }

    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab, true); });
    });
    window.addEventListener('hashchange', function () { setTab(location.hash.slice(1), false); });
    search.addEventListener('input', function () { state.q = search.value.trim(); state.sel = 0; render(); });

    function matches(day, q) {
      if (!q) return true;
      var items = state.tab === 'hr' ? (day.hr || []) : (day.items || []);
      var hay = items.map(function (it) {
        return [it.title, it.summary, it.point, it.category, (it.keywords || []).join(' ')].join(' ');
      }).join(' ') + (state.tab === 'econ' ? ' ' + (day.text || '') : '');
      return hay.toLowerCase().indexOf(q.toLowerCase()) > -1;
    }

    function render() {
      if (state.tab === 'trend') return renderTrend(state.days);
      if (state.tab === 'weekly') return renderWeekly();
      if (state.tab === 'market' && state.list) return renderMarket();

      if (!state.list) {
        view.innerHTML = '<div class="card empty">불러오는 중…</div>';
        if (state.busy.list) return;
        state.busy.list = true;
        return load('mode=list&limit=90', function (d) {
          state.list = d.items || [];
          if (state.tab === 'econ' || state.tab === 'hr' || state.tab === 'market') render();
        }, fail);
      }
      var days = state.list.filter(function (d) {
        if (state.tab === 'hr' && !(d.hr && d.hr.length)) return false;
        return matches(d, state.q);
      });
      dateList.innerHTML = days.length ? days.map(function (d, i) {
        var n = state.tab === 'hr' ? (d.hr || []).length : (d.items || []).length;
        return '<li><button data-i="' + i + '" class="' + (i === state.sel ? 'active' : '') + '">' +
          esc(d.date) + (n ? '<small>' + n + '건</small>' : '') + '</button></li>';
      }).join('') : '<li class="muted" style="padding:8px">' + (state.q ? '검색 결과가 없습니다.' : '저장된 브리핑이 없습니다.') + '</li>';
      dateList.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { state.sel = +b.dataset.i; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      });
      if (!days.length) {
        view.innerHTML = '<div class="card empty">' + (state.tab === 'hr'
          ? 'HR 동향 뉴스는 새 버전 Apps Script를 연결한 날부터 쌓입니다.'
          : '표시할 브리핑이 없습니다.') + '</div>';
      } else {
        renderDay(days[Math.min(state.sel, days.length - 1)]);
      }
      if (state.tab === 'hr') mountHrCalendar(view);
    }

    function renderDay(d) {
      var isHr = state.tab === 'hr';
      var items = isHr ? (d.hr || []) : (d.items || []);
      var q = state.q;
      var html = '<div class="view-head"><div><h2>' + esc(koDate(d.date)) + dayTag(d.date) + '</h2>' +
        '<p class="muted">' + (isHr ? 'HR 동향' : '경제 브리핑') + ' · ' + esc(d.updated || '') + ' 저장</p></div>' +
        (!isHr && d.weather ? '<div class="weather">' + weatherHtml(d.weather) + '</div>' : '') + '</div>';

      if (!items.length && d.text && !isHr) {
        html += '<div class="card prose md-fallback">' + mdToHtml(d.text) + '</div>';
      } else {
        if (!isHr && d.market && d.market.length) html += marketStrip(d.market, d.date);
        if (!isHr && d.headline) html += '<div class="headline-box">' + esc(d.headline) + '</div>';
        html += '<div class="items">' + items.map(function (it) {
          return '<article class="item card"><img src="' + catImg(it, isHr) + '" alt="" loading="lazy">' +
            '<div class="item-body">' + chip(it.category, isHr) +
            ((it.keywords || []).length ? '<span class="kw">#' + it.keywords.map(esc).join(' #') + '</span>' : '') +
            '<h3>' + hl(it.title, q) + '</h3>' +
            (it.summary ? '<p>' + hl(it.summary, q) + '</p>' : '') +
            (it.point ? '<div class="point">✅ ' + hl(it.point, q) + '</div>' : '') +
            '<div class="sources">' + (it.sources || []).map(function (s) {
              return '<a href="' + safeUrl(s.url) + '" target="_blank" rel="noopener">' + esc(s.press || '원문') + '</a>';
            }).join('') + '</div></div></article>';
        }).join('') + '</div>';
      }
      view.innerHTML = html;
      externalLinks(view);
    }

    function renderWeekly() {
      if (!state.weekly) {
        view.innerHTML = '<div class="card empty">불러오는 중…</div>';
        if (state.busy.weekly) return;
        state.busy.weekly = true;
        return load('mode=weekly&limit=26', function (d) {
          state.weekly = d.items || [];
          if (state.tab === 'weekly') render();
        }, fail);
      }
      var weeks = state.weekly;
      dateList.innerHTML = weeks.length ? weeks.map(function (w, i) {
        return '<li><button data-i="' + i + '" class="' + (i === state.sel ? 'active' : '') + '">' +
          esc(w.start ? w.start.slice(5) + ' ~ ' + w.end.slice(5) : w.week) + '<small>' + esc(w.week || '') + '</small></button></li>';
      }).join('') : '<li class="muted" style="padding:8px">아직 주간 요약이 없습니다.</li>';
      dateList.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { state.sel = +b.dataset.i; render(); });
      });
      if (!weeks.length) {
        view.innerHTML = '<div class="card empty">첫 주간 요약은 이번 주 금요일 오후 5시쯤 만들어집니다.</div>';
        return;
      }
      var w = weeks[Math.min(state.sel, weeks.length - 1)];
      var medals = ['🥇', '🥈', '🥉'];
      view.innerHTML =
        '<div class="card weekly-hero"><div class="body"><p class="label label-weekly">' + esc(w.start) + ' ~ ' + esc(w.end) + ' · 브리핑 ' + esc(w.days || 0) + '일</p>' +
        '<h2>' + esc(w.title) + '</h2><p>' + esc(w.summary) + '</p></div>' +
        '<img src="' + IMG + 'cover-weekly.svg" alt=""></div>' +
        ((w.top3 || []).length ? '<div class="top3">' + w.top3.map(function (t, i) {
          return '<div class="card"><div class="medal">' + medals[i] + '</div><h3>' + esc(t.title) + '</h3><p>' + esc(t.why) + '</p></div>';
        }).join('') + '</div>' : '') +
        '<div class="two-col">' +
        (w.hr ? '<div class="card"><h3>🧑‍💼 인사·노무 체크</h3><p>' + esc(w.hr) + '</p></div>' : '') +
        (w.next ? '<div class="card"><h3>👀 다음 주 지켜볼 것</h3><p>' + esc(w.next) + '</p></div>' : '') +
        '</div>' +
        ((w.keywords || []).length ? '<div class="card keyword-cloud" style="margin-top:14px">' + w.keywords.map(function (k) {
          return '<a href="?q=' + encodeURIComponent(k.word) + '">#' + esc(k.word) + '<small>' + k.count + '</small></a>';
        }).join('') + '</div>' : '');
    }

    function renderTrend(days) {
      state.days = days;
      if (!state.trend[days]) {
        view.innerHTML = '<div class="card empty">불러오는 중…</div>';
        if (state.busy['t' + days]) return;
        state.busy['t' + days] = true;
        return load('mode=trend&days=' + days, function (d) {
          state.trend[days] = d;
          if (state.tab === 'trend' && state.days === days) renderTrend(days);
        }, fail);
      }
      var t = state.trend[days];
      var ks = t.keywords || [];
      var max = Math.max.apply(null, ks.map(function (k) { return k.total; }).concat([1]));
      var html = '<div class="card trend-card"><div class="view-head"><div><h2>키워드 추이</h2>' +
        '<p class="muted">경제 브리핑 이슈에 붙은 키워드를 날짜별로 센 값입니다 (' + esc(t.dates && t.dates.length ? t.dates[0] + ' ~ ' + t.dates[t.dates.length - 1] : '-') + ')</p></div>' +
        '<div class="trend-controls">' + [7, 30, 90].map(function (n) {
          return '<button data-days="' + n + '" aria-pressed="' + (n === days) + '">' + n + '일</button>';
        }).join('') + '</div></div>';
      if (!ks.length) {
        html += '<div class="empty">아직 키워드 데이터가 없습니다. 새 버전 Apps Script가 며칠 돌면 채워집니다.</div></div>';
      } else {
        html += '<table class="trend-table"><thead><tr><th>키워드</th><th>등장 횟수</th><th class="num">합계</th><th class="spark">날짜별 추이</th></tr></thead><tbody>' +
          ks.map(function (k, i) {
            return '<tr><td class="word"><a href="?q=' + encodeURIComponent(k.word) + '">' + esc(k.word) + '</a></td>' +
              '<td><div class="bar-track"><div class="bar" data-tip="' + esc(k.word) + ' · ' + k.total + '회" style="width:' + (k.total / max * 100).toFixed(1) + '%"></div></div></td>' +
              '<td class="num">' + k.total + '</td><td class="spark">' + spark(k.series, t.dates, k.word) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      if (t.spotlight && t.spotlight.keywords && t.spotlight.keywords.length) {
        html = '<div class="section-head" style="margin-top:0"><div><h2>오늘 새로 뜬 이슈</h2>' +
          '<p class="trust-note">오늘 브리핑에서 지난주보다 많이 나온 키워드부터, 공신력 있는 언론사·공공기관 기사만 골랐습니다. (' + esc(t.spotlight.updated || '') + ' 업데이트)</p></div></div>' +
          '<div class="spot-grid" style="margin-bottom:22px">' + spotlightHtml(t.spotlight, 6) + '</div>' + html;
      }
      view.innerHTML = html;
      view.querySelectorAll('.trend-controls button').forEach(function (b) {
        b.addEventListener('click', function () { renderTrend(+b.dataset.days); });
      });
      bindTips(view);
    }

    function spark(series, dates, word) {
      var w = 200, h = 34, n = series.length;
      if (n < 2) return '';
      var mx = Math.max.apply(null, series.concat([1]));
      var x = function (i) { return (i / (n - 1)) * w; };
      var y = function (v) { return h - 3 - (v / mx) * (h - 8); };
      var d = series.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
      var hits = series.map(function (v, i) {
        return '<rect x="' + (x(i) - w / n / 2).toFixed(1) + '" y="0" width="' + (w / n).toFixed(1) + '" height="' + h +
          '" fill="transparent" data-tip="' + esc(word) + ' · ' + esc(dates[i]) + ' · ' + v + '회"></rect>';
      }).join('');
      return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(word) + ' 날짜별 추이">' +
        '<path d="M0 ' + (h - 3) + ' H' + w + '" stroke="#e4e8f1" stroke-width="1"/>' +
        '<path d="' + d + '" fill="none" stroke="#2f6fde" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' + hits + '</svg>';
    }

    /* 지표 추세: 최근 약 1개월 거래일 종가 + 브리핑에 기록된 아침 값 */
    function renderMarket() {
      dateList.innerHTML = '';
      var latest = state.list[0];
      var ms = (latest && latest.market) || [];
      if (!ms.length) { view.innerHTML = '<div class="card empty">아직 시장 지표 데이터가 없습니다.</div>'; return; }
      var html = '<div class="view-head"><div><h2>지표 추세</h2><p class="muted">최근 약 1개월 거래일 종가 · ' +
        esc(latest.date) + ' 아침 수집' + (asofNote(ms, latest.date) ? ' · ' + esc(asofNote(ms, latest.date)) : '') + '</p></div></div>' +
        '<div class="mk-charts">' + ms.map(function (m) {
          var s = m.series || [];
          var first = s.length ? s[0] : m.value, last = s.length ? s[s.length - 1] : m.value;
          var pct = first ? Math.round((last - first) / first * 10000) / 100 : 0;
          var dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
          var hi = s.length ? Math.max.apply(null, s) : m.value, lo = s.length ? Math.min.apply(null, s) : m.value;
          return '<article class="card mk-chart ' + dir + '">' +
            '<div class="mk-chart-head"><div><h3>' + esc(m.name) + (m.suspect ? ' ⚠️' : '') + '</h3>' +
            '<div class="mk-chart-val">' + esc(m.unit || '') + fmtNum(m.value) + ' <span class="mk-chg">' +
            (m.change > 0 ? '▲' : m.change < 0 ? '▼' : '–') + ' ' + (m.pct > 0 ? '+' : '') + m.pct + '% 전일</span></div></div>' +
            '<div class="mk-chart-sum"><b class="' + dir + '">' + (pct > 0 ? '+' : '') + pct + '%</b><small>기간 등락</small></div></div>' +
            bigChart(s, m.dates || [], m) +
            '<div class="mk-chart-foot muted">최고 ' + esc(m.unit || '') + fmtNum(hi) + ' · 최저 ' + esc(m.unit || '') + fmtNum(lo) +
            ' · 거래일 ' + s.length + '일</div></article>';
        }).join('') + '</div>';
      // 브리핑 기록: 날짜별 아침 값 (최근 14일)
      var rows = state.list.slice(0, 14);
      var keys = ms.map(function (m) { return m.key; });
      html += '<div class="card mk-history"><h3>날짜별 아침 기록</h3><div class="mk-history-scroll"><table class="trend-table"><thead><tr><th>날짜</th>' +
        ms.map(function (m) { return '<th class="num">' + esc(m.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (d, i) {
          var byKey = {}, older = {};
          (d.market || []).forEach(function (m) { byKey[m.key] = m; });
          ((state.list[i + 1] || {}).market || []).forEach(function (m) { older[m.key] = m; });
          return '<tr><td>' + esc(d.date.slice(5).replace('-', '/')) + '</td>' + keys.map(function (k) {
            var m = byKey[k], o = older[k];
            if (!m) return '<td class="num muted">-</td>';
            // 주말·휴장 다음 날은 직전 거래일 값이 그대로 들어옴
            if (o && o.value === m.value && o.change === m.change)
              return '<td class="num"><span class="mk-cell flat muted">' + fmtNum(m.value) + '<small>휴장</small></span></td>';
            var dir = m.pct > 0 ? 'up' : m.pct < 0 ? 'down' : 'flat';
            return '<td class="num"><span class="mk-cell ' + dir + '">' + fmtNum(m.value) + '<small>' + (m.pct > 0 ? '+' : '') + m.pct + '%</small></span></td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div><p class="muted" style="margin:8px 0 0">아침 7시에 받은 값입니다. 주말·휴장일 다음 날에는 직전 거래일 값이 그대로 보입니다.</p></div>';
      view.innerHTML = html;
      bindTips(view);
    }

    function bigChart(series, dates, m) {
      var n = series.length;
      if (n < 2) return '<div class="empty">추이를 그릴 데이터가 부족합니다.</div>';
      var w = 600, h = 170, pt = 12, pb = 12;
      var mn = Math.min.apply(null, series), mx = Math.max.apply(null, series), sp = (mx - mn) || 1;
      var x = function (i) { return (i / (n - 1)) * w; };
      var y = function (v) { return pt + (1 - (v - mn) / sp) * (h - pt - pb); };
      var line = series.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
      var area = line + ' L' + w + ' ' + h + ' L0 ' + h + ' Z';
      var hits = series.map(function (v, i) {
        return '<rect x="' + Math.max(0, x(i) - w / n / 2).toFixed(1) + '" y="0" width="' + (w / n).toFixed(1) + '" height="' + h +
          '" fill="transparent" data-tip="' + esc((dates[i] ? dates[i] + ' · ' : '') + (m.unit || '') + fmtNum(v)) + '"></rect>';
      }).join('');
      return '<svg class="mk-big" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(m.name) + ' 최근 추이">' +
        '<path class="grid" d="M0 ' + y(mx).toFixed(1) + ' H' + w + ' M0 ' + y(mn).toFixed(1) + ' H' + w + '"/>' +
        '<path class="area" d="' + area + '"/><path class="line" d="' + line + '"/>' +
        '<circle cx="' + x(n - 1).toFixed(1) + '" cy="' + y(series[n - 1]).toFixed(1) + '" r="4"/>' + hits + '</svg>' +
        (dates.length ? '<div class="mk-axis muted"><span>' + esc(dates[0]) + '</span><span>' + esc(dates[dates.length - 1]) + '</span></div>' : '');
    }

    function bindTips(root) {
      var tip = $('.tip') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'tip', hidden: true }));
      root.querySelectorAll('[data-tip]').forEach(function (el) {
        el.addEventListener('mousemove', function (e) {
          tip.textContent = el.getAttribute('data-tip');
          tip.hidden = false;
          tip.style.left = (e.clientX + 12) + 'px';
          tip.style.top = (e.clientY - 34) + 'px';
        });
        el.addEventListener('mouseleave', function () { tip.hidden = true; });
      });
    }

    function fail() {
      state.busy = {};
      view.innerHTML = '<div class="card empty">데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</div>';
      dateList.innerHTML = '';
      if (state.tab === 'hr') mountHrCalendar(view);
    }

    setTab(location.hash.slice(1) || 'econ', false);
    prefetch();
  }

  /* ───────── 키워드 뉴스 · 생활 알림 · 경제 용어 ───────── */
  function ago(t) {
    if (!t) return '';
    var d = new Date(t.replace(' ', 'T') + ':00+09:00'), m = Math.round((Date.now() - d) / 60000);
    if (isNaN(m)) return t;
    if (m < 60) return Math.max(m, 1) + '분 전';
    if (m < 60 * 24) return Math.round(m / 60) + '시간 전';
    return Math.round(m / 1440) + '일 전';
  }
  function spotlightHtml(sp, limit) {
    var ks = (sp && sp.keywords) || [];
    if (!ks.length) return '<div class="card empty">아직 모은 키워드 뉴스가 없습니다.</div>';
    return ks.slice(0, limit).map(function (k) {
      var badge = k.status === 'new' ? '<span class="kw-badge new">새 이슈</span>' :
        k.status === 'rising' ? '<span class="kw-badge up">급상승</span>' :
        k.streak > 1 ? '<span class="kw-badge">' + esc(k.streak) + '일째</span>' : '';
      var meta = k.status ? '오늘 ' + esc(k.today) + '회 · ' + (k.status === 'new' ? '지난주 없음' : '평소 ' + esc(k.avg) + '회') : (k.count ? '최근 7일 ' + esc(k.count) + '회' : '');
      return '<article class="card spot-card"><div class="spot-head"><span class="spot-kw">#' + esc(k.word) + badge + '</span>' +
        (meta ? '<span class="muted">' + meta + '</span>' : '') + '</div><ul class="spot-list">' +
        (k.articles || []).map(function (a) {
          return '<li><a href="' + safeUrl(a.url) + '" target="_blank" rel="noopener">' +
            (a.breaking ? '<span class="tag-breaking">속보</span>' : '') + esc(a.title) + '</a>' +
            '<div class="spot-meta">' + (a.official ? '<span class="tag-official">공공기관</span>' : '') +
            '<b>' + esc(a.press) + '</b> · ' + esc(ago(a.time)) + '</div></li>';
        }).join('') + '</ul></article>';
    }).join('');
  }
  function breakingHtml(br) {
    var items = (br && br.items) || [];
    if (!items.length) return '<li class="breaking-empty">최근 12시간 안에 나온 속보가 없습니다. 매시간 다시 확인합니다.</li>';
    return items.map(function (it) {
      return '<li><time>' + esc((it.time || '').slice(11, 16)) + '</time><div>' +
        '<p class="b-title">' + esc(it.title) + '</p>' + (it.summary ? '<p class="b-sum">' + esc(it.summary) + '</p>' : '') +
        '<p class="b-src">' + (it.sources || []).map(function (s) {
          return '<a href="' + safeUrl(s.url) + '" target="_blank" rel="noopener">' + esc(s.press || '원문') + '</a>';
        }).join('') + '<span>' + esc(ago(it.time)) + '</span></p></div></li>';
    }).join('');
  }
  var ALERT_ICON = { '제도·정책': '📜', '소비자·리콜': '🛒', '사기·안전': '🚨' };
  function alertsHtml(al, limit, filter) {
    var items = ((al && al.items) || []).filter(function (it) { return !filter || it.category === filter; });
    if (!items.length) return '<div class="card empty">' + (al ? '해당하는 알림이 없습니다.' : '생활 알림은 하루 두 번 새로 모읍니다. 잠시 후 다시 확인해 주세요.') + '</div>';
    return items.slice(0, limit || 99).map(function (it) {
      return '<article class="card alert-card a-' + esc((it.category || '').replace('·', '')) + '">' +
        '<div class="alert-top"><span class="alert-cat">' + (ALERT_ICON[it.category] || '📌') + ' ' + esc(it.category) + '</span><span class="muted">' + esc(ago(it.time)) + '</span></div>' +
        '<h3>' + esc(it.title) + '</h3>' + (it.summary ? '<p>' + esc(it.summary) + '</p>' : '') +
        (it.action ? '<div class="alert-action">👉 ' + esc(it.action) + '</div>' : '') +
        '<div class="sources">' + (it.sources || []).map(function (s) {
          return '<a href="' + safeUrl(s.url) + '" target="_blank" rel="noopener">' + esc(s.press || '원문') + '</a>';
        }).join('') + '</div></article>';
    }).join('');
  }
  function termsHtml(terms, compact) {
    if (!terms || !terms.length) return '<div class="card empty">오늘의 경제 용어는 아침 브리핑과 함께 만들어집니다.</div>';
    return terms.map(function (t) {
      var rel = t.related && t.related.source ? '<a href="' + safeUrl(t.related.source.url) + '" target="_blank" rel="noopener">관련 기사: ' + esc(t.related.title) + ' ↗</a>' : '';
      var body = '<h3 class="term-name">' + esc(t.term) + '</h3><p class="term-def">' + esc(t.definition) + '</p>' +
        (t.example ? '<p class="term-ex">📰 ' + esc(t.example) + '</p>' : '') + (rel ? '<div class="term-rel">' + rel + '</div>' : '');
      return compact ? body : '<article class="card term-card">' + body + '</article>';
    }).join('');
  }

  /* ───────── 공휴일 (공개 공휴일 데이터) ───────── */
  var HOLIDAYS = null;
  function loadHolidays() {
    if (HOLIDAYS) return Promise.resolve(HOLIDAYS);
    HOLIDAYS = {};
    var y = new Date().getFullYear();
    return Promise.all([y, y + 1].map(function (yy) {
      return fetch('https://date.nager.at/api/v3/PublicHolidays/' + yy + '/KR').then(function (r) { return r.json(); })
        .then(function (list) { list.forEach(function (h) { HOLIDAYS[h.date] = h.localName; }); }).catch(function () {});
    })).then(function () { return HOLIDAYS; });
  }

  /* ───────── 생활 세금 캘린더 ───────── */
  var LIFE_TYPE = { tax: { n: '세금 신고', c: '#2f6fde' }, car: { n: '자동차세', c: '#d98a0b' }, home: { n: '재산·주민세', c: '#7c5cf0' }, benefit: { n: '신청·혜택', c: '#12936d' } };
  function lifeEvents() {
    return Promise.all([fetch(BASE + '/assets/data/life-schedule.json').then(function (r) { return r.json(); }), loadHolidays()])
      .then(function (res) {
        var data = res[0], hol = res[1], today = new Date(); today.setHours(0, 0, 0, 0);
        var off = function (d) { var k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); return d.getDay() === 0 || d.getDay() === 6 || !!hol[k]; };
        var list = [];
        [today.getFullYear(), today.getFullYear() + 1].forEach(function (y) {
          data.items.forEach(function (it) {
            var sp = it.start.split('-').map(Number), ep = it.end.split('-').map(Number);
            var start = new Date(y, sp[0] - 1, sp[1]), end = new Date(y, ep[0] - 1, ep[1]), orig = new Date(end);
            while (off(end)) end.setDate(end.getDate() + 1);
            list.push({ start: start, end: end, moved: end - orig !== 0, orig: orig, type: it.type, title: it.title, desc: it.desc || '', year: y });
          });
        });
        list.sort(function (a, b) { return a.end - b.end; });
        return { list: list, today: today };
      });
  }
  function md(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function lifeRow(e, today, rich) {
    var dd = Math.round((e.end - today) / 86400000), on = e.start <= today && today <= e.end;
    var t = LIFE_TYPE[e.type] || LIFE_TYPE.tax;
    var period = e.start - e.orig === 0 && !e.moved ? md(e.end) : md(e.start) + ' ~ ' + md(e.end);
    return '<li style="--tc:' + t.c + '"><span class="dday' + (on ? ' on' : dd <= 7 ? ' soon' : '') + '">' + (on ? '진행 중' : dd === 0 ? 'D-day' : 'D-' + dd) + '</span>' +
      '<div><div class="ev-title">' + esc(e.title) + '</div><div class="ev-meta"><span class="tag">' + t.n + '</span>' + period +
      (e.moved ? ' <em>· 마감 ' + md(e.orig) + '이 휴일이라 연기</em>' : '') + '</div>' +
      (rich && e.desc ? '<div class="ev-desc">' + esc(e.desc) + '</div>' : '') + '</div></li>';
  }
  function renderLifeMini() {
    var box = $('#life-mini .life-mini-list');
    if (!box) return;
    lifeEvents().then(function (r) {
      var next = r.list.filter(function (e) { return e.end >= r.today; }).slice(0, 3);
      box.className = 'ev-list life-mini-list';
      box.innerHTML = next.map(function (e) { return lifeRow(e, r.today, false); }).join('');
    }).catch(function () { box.innerHTML = '<li class="muted">일정을 불러오지 못했습니다.</li>'; });
  }

  /* ───────── 생활 정보 페이지 ───────── */
  function initLife() {
    lifeEvents().then(function (r) {
      var upcoming = r.list.filter(function (e) { return e.end >= r.today; });
      $('#tax-next').innerHTML = '<h3>다가오는 일정</h3><ul class="ev-list">' + upcoming.slice(0, 5).map(function (e) { return lifeRow(e, r.today, true); }).join('') + '</ul>';
      var y = r.today.getFullYear();
      var thisYear = r.list.filter(function (e) { return e.year === y; });
      $('#tax-year').innerHTML = '<h3>' + y + '년 전체 일정</h3><table class="tax-table"><thead><tr><th>기간</th><th>항목</th><th>내용</th></tr></thead><tbody>' +
        thisYear.map(function (e) {
          var t = LIFE_TYPE[e.type] || LIFE_TYPE.tax, past = e.end < r.today;
          return '<tr class="' + (past ? 'past' : '') + '"><td class="nowrap">' + md(e.start) + (e.start - e.orig ? ' ~ ' + md(e.end) : '') + '</td>' +
            '<td><span class="tag" style="--tc:' + t.c + '">' + t.n + '</span> <b>' + esc(e.title) + '</b></td><td class="muted">' + esc(e.desc) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }).catch(function () { $('#tax-next').innerHTML = '<p class="muted">일정을 불러오지 못했습니다.</p>'; });

    var alerts = null, filter = '';
    function drawAlerts() {
      var cats = ['', '제도·정책', '소비자·리콜', '사기·안전'];
      $('#alert-filter').innerHTML = cats.map(function (c) {
        return '<button data-c="' + c + '" aria-pressed="' + (c === filter) + '">' + (c ? (ALERT_ICON[c] + ' ' + c) : '전체') + '</button>';
      }).join('');
      $('#alert-filter').querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { filter = b.dataset.c; drawAlerts(); });
      });
      $('#alert-list').innerHTML = alertsHtml(alerts, 99, filter);
    }
    if (API) {
      load('mode=life', function (d) {
        alerts = d.alerts;
        $('#alerts-updated').textContent = alerts && alerts.updated ? '(' + alerts.updated + ' 업데이트)' : '';
        drawAlerts();
        $('#term-list').innerHTML = termsHtml(d.terms, false);
      }, function () {
        $('#alert-list').innerHTML = '<div class="card empty">알림을 불러오지 못했습니다.</div>';
        $('#term-list').innerHTML = '';
      });
      prefetch('mode=life');
    }
    initPayCalc();
    initLeaveCalc();
  }

  /* ───────── 계산기 (2026년 기준, 참고용 추정치) ───────── */
  var RATE = {
    pension: 0.0475, pensionMin: 410000, pensionMax: 6590000,  // 국민연금 근로자 4.75%, 기준소득월액 41만~659만원 (2026.7~2027.6)
    health: 0.03595,                                         // 건강보험 근로자 3.595%
    care: 0.004724,                                          // 장기요양 근로자 0.4724% (소득 대비 0.9448%의 절반)
    employ: 0.009                                            // 고용보험 근로자 0.9%
  };
  function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
  function earnedDeduction(g) {          // 근로소득공제 (한도 2,000만원)
    var d = g <= 5e6 ? g * 0.7 : g <= 15e6 ? 3.5e6 + (g - 5e6) * 0.4 : g <= 45e6 ? 7.5e6 + (g - 15e6) * 0.15 :
      g <= 1e8 ? 12e6 + (g - 45e6) * 0.05 : 14.75e6 + (g - 1e8) * 0.02;
    return Math.min(d, 2e7);
  }
  function incomeTax(base) {             // 종합소득세 기본세율
    var B = [[14e6, .06, 0], [50e6, .15, 1.26e6], [88e6, .24, 5.76e6], [150e6, .35, 15.44e6], [300e6, .38, 19.94e6], [500e6, .40, 25.94e6], [1e9, .42, 35.94e6], [Infinity, .45, 65.94e6]];
    for (var i = 0; i < B.length; i++) if (base <= B[i][0]) return Math.max(0, base * B[i][1] - B[i][2]);
  }
  function earnedCredit(tax, g) {        // 근로소득세액공제 + 한도
    var c = tax <= 1.3e6 ? tax * 0.55 : 715000 + (tax - 1.3e6) * 0.3;
    var lim = g <= 33e6 ? 740000 : g <= 70e6 ? Math.max(660000, 740000 - (g - 33e6) * 0.008) :
      g <= 120e6 ? Math.max(500000, 660000 - (g - 70e6) * 0.5) : Math.max(200000, 500000 - (g - 120e6) * 0.5);
    return Math.min(c, lim);
  }
  function initPayCalc() {
    var f = $('#calc-pay'); if (!f) return;
    function calc() {
      var salary = (+f.salary.value || 0) * 10000, nontax = (+f.nontax.value || 0) * 10000;
      var fam = Math.max(1, +f.family.value || 1), kids = Math.max(0, +f.kids.value || 0);
      var month = salary / 12, taxable = Math.max(0, month - nontax);
      var pen = Math.min(Math.max(taxable, RATE.pensionMin), RATE.pensionMax) * RATE.pension;
      if (taxable === 0) pen = 0;
      var hea = taxable * RATE.health, care = taxable * RATE.care, emp = taxable * RATE.employ;
      var gross = taxable * 12;
      var base = Math.max(0, gross - earnedDeduction(gross) - fam * 1.5e6 - pen * 12 - (hea + care + emp) * 12);
      var t = incomeTax(base);
      var kidCredit = kids === 0 ? 0 : kids === 1 ? 250000 : kids === 2 ? 550000 : 950000 + (kids - 3) * 400000;
      var annualTax = Math.max(0, t - earnedCredit(t, gross) - 130000 - kidCredit);
      var itax = annualTax / 12, ltax = itax * 0.1;
      var ded = pen + hea + care + emp + itax + ltax, net = month - ded;
      $('#pay-out').innerHTML =
        '<div class="net"><small>월 예상 실수령액</small><b>' + won(net) + '</b><span>연 ' + won(net * 12) + '</span></div>' +
        '<table><tr><td>월 세전 급여</td><td>' + won(month) + '</td></tr>' +
        '<tr><td>국민연금 (4.75%)</td><td>-' + won(pen) + '</td></tr>' +
        '<tr><td>건강보험 (3.595%)</td><td>-' + won(hea) + '</td></tr>' +
        '<tr><td>장기요양 (0.4724%)</td><td>-' + won(care) + '</td></tr>' +
        '<tr><td>고용보험 (0.9%)</td><td>-' + won(emp) + '</td></tr>' +
        '<tr><td>소득세 (추정)</td><td>-' + won(itax) + '</td></tr>' +
        '<tr><td>지방소득세 (소득세의 10%)</td><td>-' + won(ltax) + '</td></tr>' +
        '<tr class="sum"><td>공제 합계</td><td>-' + won(ded) + '</td></tr></table>' +
        '<p class="calc-note">소득세는 연간 세액을 기본공제·근로소득공제·표준세액공제·자녀세액공제만으로 계산해 12로 나눈 추정치입니다. 회사는 국세청 근로소득 간이세액표로 매달 떼고, 차이는 연말정산 때 정산됩니다. 국민연금은 기준소득월액 41만~659만원(2026.7~2027.6) 범위로 계산합니다.</p>';
    }
    f.addEventListener('input', calc);
    calc();
  }
  function initLeaveCalc() {
    var f = $('#calc-leave'); if (!f) return;
    var today = new Date(), iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    f.base.value = iso(today);
    var j = new Date(today); j.setFullYear(j.getFullYear() - 3); f.join.value = iso(j);
    function calc() {
      if (!f.join.value || !f.base.value) return;
      var a = new Date(f.join.value), b = new Date(f.base.value);
      if (b < a) { $('#leave-out').innerHTML = '<p class="muted">기준일이 입사일보다 빠릅니다.</p>'; return; }
      var months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
      var years = Math.floor(months / 12);
      var html, n;
      if (years < 1) {
        n = Math.min(months, 11);
        var next = new Date(a); next.setFullYear(next.getFullYear() + 1);
        html = '<div class="net"><small>지금까지 생긴 연차</small><b>' + n + '일</b><span>입사 1년 미만 · 한 달 개근할 때마다 1일 (최대 11일)</span></div>' +
          '<p>' + md(next) + '(' + next.getFullYear() + '년)에 1년이 되면 <b>15일</b>이 새로 생깁니다.</p>';
      } else {
        n = Math.min(25, 15 + Math.floor((years - 1) / 2));
        var nx = new Date(a); nx.setFullYear(a.getFullYear() + years + 1);
        var nn = Math.min(25, 15 + Math.floor(years / 2));
        html = '<div class="net"><small>올해(근속 ' + years + '년차) 연차</small><b>' + n + '일</b><span>근속 ' + years + '년 ' + (months % 12) + '개월</span></div>' +
          '<p>다음 발생일 ' + nx.getFullYear() + '. ' + md(nx) + ' → <b>' + nn + '일</b></p>';
      }
      $('#leave-out').innerHTML = html;
    }
    f.addEventListener('input', calc);
    calc();
  }

  /* ───────── 시장 지표 띠 ───────── */
  function fmtNum(v) {
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function marketStrip(list, date) {
    return '<section class="market card" aria-label="시장 지표">' +
      '<div class="market-head"><span class="label">시장 지표</span><span class="muted">' + esc(date) + ' 아침 수집 · ' +
        esc(asofNote(list, date) || '전일 종가 기준') + '</span></div>' +
      '<div class="market-grid">' + list.map(function (m) {
        var dir = m.change > 0 ? 'up' : m.change < 0 ? 'down' : 'flat';
        var arrow = dir === 'up' ? '▲' : dir === 'down' ? '▼' : '–';
        return '<div class="mk ' + dir + '">' +
          '<div class="mk-top"><span class="mk-name">' + esc(m.name) + (m.suspect ? ' <span title="등락폭이 비정상적으로 커서 확인이 필요한 값">⚠️</span>' : '') + '</span>' + mkSpark(m.series || [], dir) + '</div>' +
          '<div class="mk-val">' + esc(m.unit || '') + fmtNum(m.value) + '</div>' +
          '<div class="mk-chg">' + arrow + ' ' + fmtNum(Math.abs(m.change)) + ' <span>(' + (m.pct > 0 ? '+' : '') + m.pct + '%)</span></div>' +
          '</div>';
      }).join('') + '</div></section>';
  }
  // 코스피 시세가 브리핑 전날보다 오래됐으면(주말·휴장) 'M/D 종가 기준 (휴장)'
  function asofNote(list, date) {
    var k = (list || []).filter(function (m) { return m.key === 'kospi'; })[0];
    if (!k || !k.asof || !date) return '';
    var p = date.split('-').map(Number), prev = new Date(Date.UTC(p[0], p[1] - 1, p[2]) - 864e5).toISOString().slice(0, 10);
    if (k.asof >= prev) return '';
    var a = k.asof.split('-').map(Number);
    return '국내 증시 ' + a[1] + '/' + a[2] + ' 종가 기준 (휴장)';
  }
  function mkSpark(series, dir) {
    if (!series || series.length < 3) return '';
    var w = 56, h = 20, mn = Math.min.apply(null, series), mx = Math.max.apply(null, series), sp = (mx - mn) || 1;
    var d = series.map(function (v, i) {
      return (i ? 'L' : 'M') + (i / (series.length - 1) * w).toFixed(1) + ' ' + (h - 2 - (v - mn) / sp * (h - 4)).toFixed(1);
    }).join(' ');
    return '<svg class="mk-spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  /* ───────── HR 일정 캘린더 ───────── */
  var HR = { data: null, holidays: {}, month: null, picked: null };
  var TYPE = { tax: '세무', ins: '4대보험', edu: '교육·기타', company: '회사' };

  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function isOff(d) { return d.getDay() === 0 || d.getDay() === 6 || !!HR.holidays[ymd(d)]; }
  function shift(d, step) {          // 휴일이면 다음(+1)/이전(-1) 영업일로
    var x = new Date(d), moved = false;
    while (isOff(x)) { x.setDate(x.getDate() + step); moved = true; }
    return { date: x, moved: moved };
  }
  function lastDay(y, m) { return new Date(y, m + 1, 0).getDate(); }

  function eventsOfMonth(y, m) {    // m: 0~11
    var D = HR.data, out = [];
    function add(day, it, step) {
      var raw = new Date(y, m, day === 'last' ? lastDay(y, m) : Math.min(day, lastDay(y, m)));
      var s = shift(raw, step || 1);
      out.push({ date: s.date, orig: s.moved ? raw : null, type: it.type, title: it.title, desc: it.desc || '' });
    }
    var ym = y + '-' + ('0' + (m + 1)).slice(-2);
    (D.monthly || []).forEach(function (it) {
      if (it.from && ym < it.from) return;
      if (it.until && ym > it.until) return;
      add(it.day, it);
    });
    (D.yearly || []).forEach(function (it) {
      if (it.month !== m + 1) return;
      if (it.until && y > it.until) return;
      if (it.from && y < it.from) return;
      add(it.day, it);
    });
    if (D.payday) add(D.payday, { type: 'company', title: '급여 지급일', desc: '' }, -1);
    (D.custom || []).forEach(function (it) {
      var p = (it.date || '').split('-').map(Number);
      if (p[0] === y && p[1] === m + 1) out.push({ date: new Date(p[0], p[1] - 1, p[2]), type: it.type || 'company', title: it.title, desc: it.desc || '' });
    });
    return out.sort(function (a, b) { return a.date - b.date; });
  }

  function loadHr() {
    if (HR.data) return Promise.resolve();
    var hol = loadHolidays().then(function (h) { HR.holidays = h; });
    var data = fetch(BASE + '/assets/data/hr-schedule.json').then(function (r) { return r.json(); })
      .then(function (j) { HR.data = j; });
    return Promise.all([hol, data]);
  }

  function mountHrCalendar(view) {
    var host = document.createElement('section');
    host.className = 'card hrcal';
    host.innerHTML = '<div class="empty" style="padding:24px">HR 일정을 불러오는 중…</div>';
    view.insertBefore(host, view.firstChild);
    loadHr().then(function () {
      if (!HR.data) throw new Error('no data');
      if (!HR.month) { var t = new Date(); HR.month = new Date(t.getFullYear(), t.getMonth(), 1); }
      drawHr(host);
    }).catch(function () { host.innerHTML = '<div class="empty" style="padding:24px">HR 일정을 불러오지 못했습니다.</div>'; });
  }

  function drawHr(host) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var y = HR.month.getFullYear(), m = HR.month.getMonth();
    var evs = eventsOfMonth(y, m);
    var byDay = {};
    evs.forEach(function (e) { (byDay[ymd(e.date)] = byDay[ymd(e.date)] || []).push(e); });

    // 달력
    var first = new Date(y, m, 1).getDay(), n = lastDay(y, m), cells = '';
    for (var i = 0; i < first; i++) cells += '<span class="cal-cell blank"></span>';
    for (var dd = 1; dd <= n; dd++) {
      var dt = new Date(y, m, dd), key = ymd(dt), list = byDay[key] || [];
      var cls = ['cal-cell'];
      if (dt.getDay() === 0 || HR.holidays[key]) cls.push('off');
      else if (dt.getDay() === 6) cls.push('sat');
      if (dt.getTime() === today.getTime()) cls.push('today');
      if (HR.picked === key) cls.push('picked');
      if (list.length) cls.push('has');
      var tip = (HR.holidays[key] ? HR.holidays[key] + (list.length ? ' · ' : '') : '') + list.map(function (e) { return e.title; }).join(', ');
      cells += '<button class="' + cls.join(' ') + '" data-day="' + key + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' +
        '<span class="n">' + dd + '</span><span class="dots">' +
        list.slice(0, 3).map(function (e) { return '<i class="t-' + e.type + '"></i>'; }).join('') + '</span></button>';
    }

    // 목록: 고른 날짜 또는 오늘부터 45일
    var listEvents, listTitle;
    if (HR.picked) {
      listEvents = (byDay[HR.picked] || []);
      var pp = HR.picked.split('-').map(Number);
      listTitle = pp[1] + '월 ' + pp[2] + '일 일정' + (HR.holidays[HR.picked] ? ' · ' + HR.holidays[HR.picked] : '');
    } else {
      var end = new Date(today); end.setDate(end.getDate() + 45);
      listEvents = [];
      [0, 1, 2].forEach(function (k) {
        var mm = new Date(today.getFullYear(), today.getMonth() + k, 1);
        eventsOfMonth(mm.getFullYear(), mm.getMonth()).forEach(function (e) { if (e.date >= today && e.date <= end) listEvents.push(e); });
      });
      listEvents.sort(function (a, b) { return a.date - b.date; });
      listEvents = listEvents.slice(0, 7);
      listTitle = '다가오는 일정';
    }

    var listHtml = listEvents.length ? listEvents.map(function (e) {
      var diff = Math.round((e.date - today) / 86400000);
      var dl = diff === 0 ? 'D-day' : diff > 0 ? 'D-' + diff : 'D+' + (-diff);
      return '<li class="t-' + e.type + '"><span class="dday' + (diff >= 0 && diff <= 3 ? ' soon' : '') + (diff < 0 ? ' past' : '') + '">' + dl + '</span>' +
        '<div><div class="ev-title">' + esc(e.title) + '</div>' +
        '<div class="ev-meta"><span class="tag t-' + e.type + '">' + TYPE[e.type] + '</span>' + (e.date.getMonth() + 1) + '/' + e.date.getDate() + '(' + '일월화수목금토'[e.date.getDay()] + ')' +
        (e.orig ? ' <em>· ' + (e.orig.getMonth() + 1) + '/' + e.orig.getDate() + '이 휴일이라 연기</em>' : '') + '</div>' +
        (e.desc ? '<div class="ev-desc">' + esc(e.desc) + '</div>' : '') + '</div></li>';
    }).join('') : '<li class="none muted">' + (HR.picked ? '이날은 일정이 없습니다.' : '45일 안에 예정된 일정이 없습니다.') + '</li>';

    host.innerHTML =
      '<div class="hrcal-head"><div><p class="label label-hr">HR 일정 캘린더</p><h2>신고·납부 기한 한눈에 보기</h2></div>' +
      '<div class="legend">' + Object.keys(TYPE).map(function (k) { return '<span><i class="t-' + k + '"></i>' + TYPE[k] + '</span>'; }).join('') + '</div></div>' +
      '<div class="hrcal-body"><div class="cal">' +
      '<div class="cal-nav"><button data-nav="-1" aria-label="이전 달">‹</button><strong>' + y + '년 ' + (m + 1) + '월</strong><button data-nav="1" aria-label="다음 달">›</button></div>' +
      '<div class="cal-grid">' + '일월화수목금토'.split('').map(function (w, i) { return '<span class="cal-w' + (i === 0 ? ' off' : i === 6 ? ' sat' : '') + '">' + w + '</span>'; }).join('') + cells + '</div></div>' +
      '<div class="ev"><div class="ev-head"><strong>' + esc(listTitle) + '</strong>' + (HR.picked ? '<button class="ev-reset">다가오는 일정 보기</button>' : '') + '</div>' +
      '<ul class="ev-list">' + listHtml + '</ul>' +
      '<p class="ev-note">기한이 주말·공휴일이면 다음 영업일로 옮겨 표시합니다. 정확한 기한은 홈택스·4대보험 포털 공지를 함께 확인하세요.</p></div></div>';

    host.querySelectorAll('[data-nav]').forEach(function (b) {
      b.addEventListener('click', function () { HR.month = new Date(y, m + (+b.dataset.nav), 1); HR.picked = null; drawHr(host); });
    });
    host.querySelectorAll('.cal-cell[data-day]').forEach(function (b) {
      b.addEventListener('click', function () { HR.picked = HR.picked === b.dataset.day ? null : b.dataset.day; drawHr(host); });
    });
    var rs = host.querySelector('.ev-reset');
    if (rs) rs.addEventListener('click', function () { HR.picked = null; drawHr(host); });
  }

  /* ───────── 날씨 (Open-Meteo, 브라우저에서 바로 조회 · 키 필요 없음) ───────── */
  var WX = { name: '서울', lat: 37.5665, lon: 126.978 };   // 다른 지역은 여기 좌표만 바꾸면 됩니다

  function wmo(c, day) {
    if (c === 0) return { t: '맑음', i: day === 0 ? 'moon' : 'sun' };
    if (c <= 2) return { t: '구름 조금', i: day === 0 ? 'moon' : 'partly' };
    if (c === 3) return { t: '흐림', i: 'cloud' };
    if (c === 45 || c === 48) return { t: '안개', i: 'fog' };
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { t: '눈', i: 'snow' };
    if (c >= 95) return { t: '뇌우', i: 'storm' };
    if (c >= 51 && c <= 57) return { t: '이슬비', i: 'rain' };
    return { t: '비', i: 'rain' };
  }
  function dust(v, cuts) {          // 환경부 등급 기준
    if (v == null) return { g: '-', c: 'g0' };
    if (v <= cuts[0]) return { g: '좋음', c: 'g1' };
    if (v <= cuts[1]) return { g: '보통', c: 'g2' };
    if (v <= cuts[2]) return { g: '나쁨', c: 'g3' };
    return { g: '매우나쁨', c: 'g4' };
  }
  function r(n) { return Math.round(n); }

  function initWeather() {
    var base = 'latitude=' + WX.lat + '&longitude=' + WX.lon + '&timezone=Asia%2FSeoul';
    var fUrl = 'https://api.open-meteo.com/v1/forecast?' + base +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
      '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max' +
      '&forecast_days=7&wind_speed_unit=ms';
    var aUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?' + base + '&current=pm10,pm2_5';
    var air = fetch(aUrl).then(function (x) { return x.json(); }).catch(function () { return null; });

    fetch(fUrl).then(function (x) { return x.json(); }).then(function (f) {
      return air.then(function (a) { renderToday(f, a); renderWeek(f); });
    }).catch(function () {
      $('#wx-today').innerHTML = '<div class="wx-head"><p class="label">오늘의 날씨</p></div><p class="muted">날씨를 불러오지 못했습니다.</p>';
      $('#wx-week').hidden = true;
    });
  }

  function renderToday(f, a) {
    var c = f.current, d = f.daily, w = wmo(c.weather_code, c.is_day);
    var pm10 = a && a.current ? a.current.pm10 : null, pm25 = a && a.current ? a.current.pm2_5 : null;
    var g10 = dust(pm10, [30, 80, 150]), g25 = dust(pm25, [15, 35, 75]);
    var uvv = d.uv_index_max ? d.uv_index_max[0] : null;
    var uv = uvv == null ? { g: '-', c: 'g0' } : uvv < 3 ? { g: '낮음', c: 'g1' } : uvv < 6 ? { g: '보통', c: 'g2' } : uvv < 8 ? { g: '높음', c: 'g3' } : { g: '매우높음', c: 'g4' };
    // 지금부터 3시간 간격 6칸
    var nowIdx = Math.max(0, f.hourly.time.indexOf(c.time.slice(0, 13) + ':00'));
    var hours = [];
    for (var i = nowIdx + 1; i < f.hourly.time.length && hours.length < 6; i += 3) {
      var hw = wmo(f.hourly.weather_code[i], f.hourly.is_day[i]);
      hours.push('<li><span>' + (+f.hourly.time[i].slice(11, 13)) + '시</span><img src="' + IMG + 'wx-' + hw.i + '.svg" alt="' + hw.t + '">' +
        '<b>' + r(f.hourly.temperature_2m[i]) + '°</b><small>' + (f.hourly.precipitation_probability[i] || 0) + '%</small></li>');
    }
    $('#wx-today').innerHTML =
      '<div class="wx-head"><p class="label">오늘의 날씨</p><span class="muted">' + WX.name + ' · ' + c.time.slice(11, 16) + ' 기준</span></div>' +
      '<div class="wx-main"><img src="' + IMG + 'wx-' + w.i + '.svg" alt="">' +
      '<div><div class="wx-temp">' + r(c.temperature_2m) + '°</div><div class="wx-desc">' + w.t + ' · 체감 ' + r(c.apparent_temperature) + '°</div>' +
      '<div class="wx-range">최저 ' + r(d.temperature_2m_min[0]) + '° / 최고 ' + r(d.temperature_2m_max[0]) + '°</div></div></div>' +
      '<div class="wx-stats">' +
      '<div><small>강수확률</small><b>' + (d.precipitation_probability_max[0] || 0) + '%</b></div>' +
      '<div><small>습도</small><b>' + r(c.relative_humidity_2m) + '%</b></div>' +
      '<div><small>바람</small><b>' + c.wind_speed_10m.toFixed(1) + 'm/s</b></div>' +
      '<div><small>미세먼지</small><b class="dust ' + g10.c + '">' + g10.g + '</b></div>' +
      '<div><small>초미세먼지</small><b class="dust ' + g25.c + '">' + g25.g + '</b></div>' +
      '<div><small>자외선</small><b class="dust ' + uv.c + '">' + uv.g + '</b></div>' +
      '</div><ul class="wx-hours">' + hours.join('') + '</ul>';
  }

  function renderWeek(f) {
    var d = f.daily;
    var lo = Math.min.apply(null, d.temperature_2m_min), hi = Math.max.apply(null, d.temperature_2m_max);
    var span = Math.max(hi - lo, 1);
    $('#wx-week').querySelector('.wx-days').innerHTML = d.time.map(function (t, i) {
      var p = t.split('-').map(Number), dt = new Date(p[0], p[1] - 1, p[2]);
      var w = wmo(d.weather_code[i], 1);
      var mn = d.temperature_2m_min[i], mx = d.temperature_2m_max[i];
      var rain = d.precipitation_probability_max[i] || 0;
      return '<li' + (dt.getDay() === 0 ? ' class="sun"' : dt.getDay() === 6 ? ' class="sat"' : '') + '>' +
        '<span class="wd">' + (i === 0 ? '오늘' : '일월화수목금토'[dt.getDay()]) + '<small>' + p[1] + '/' + p[2] + '</small></span>' +
        '<img src="' + IMG + 'wx-' + w.i + '.svg" alt="' + w.t + '" title="' + w.t + '">' +
        '<span class="rain' + (rain >= 50 ? ' hi' : '') + '">' + (rain ? rain + '%' : '') + '</span>' +
        '<span class="lo">' + r(mn) + '°</span>' +
        '<span class="range"><i style="left:' + ((mn - lo) / span * 100).toFixed(1) + '%;right:' + ((hi - mx) / span * 100).toFixed(1) + '%"></i></span>' +
        '<span class="hi">' + r(mx) + '°</span></li>';
    }).join('');
  }

  if ($('#wx-today')) initWeather();
  if ($('#calc-pay')) initLife();
  if (!API) return;
  if ($('#home-brief')) initHome();
  if ($('#archive')) initArchive();
})();
