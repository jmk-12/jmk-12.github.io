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
  function get(params) {
    var url = API + (params ? (API.indexOf('?') > -1 ? '&' : '?') + params : '');
    return fetch(url).then(function (r) { return r.json(); });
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

  /* ───────── 상단 메뉴: 스크롤하면 배경 생김 ───────── */
  var topbar = $('.topbar');
  if (document.body.classList.contains('is-home') && topbar) {
    var onScroll = function () { topbar.classList.toggle('scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ───────── 홈 화면 ───────── */
  function initHome() {
    get('mode=latest').then(function (d) {
      $('#brief-date').textContent = d.date ? koDate(d.date) : (d.updated || '');
      $('#brief-headline').textContent = d.headline || '';

      var list = $('#brief-list');
      if (d.items && d.items.length) {
        list.innerHTML = d.items.slice(0, 5).map(function (it) {
          return '<li><div>' + chip(it.category) + '<a href="' + firstUrl(it) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a></div></li>';
        }).join('');
      } else if (d.text) {                      // 예전 Apps Script 형식(마크다운)도 표시
        list.outerHTML = '<div class="md-mini">' + mdToHtml(d.text) + '</div>';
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

      var wk = d.weekly;
      if (wk && wk.title) {
        $('#weekly-title').textContent = wk.title;
        $('#weekly-summary').textContent = wk.summary || '';
        $('#weekly-top').innerHTML = (wk.top3 || []).map(function (t, i) {
          return '<li>' + ['🥇', '🥈', '🥉'][i] + ' ' + esc(t.title) + '</li>';
        }).join('');
      }
    }).catch(function () {
      $('#brief-date').textContent = '불러오지 못했습니다';
      $('#brief-list').innerHTML = '<li class="muted">잠시 후 다시 시도해 주세요.</li>';
      $('#hr-list').innerHTML = '';
    });

    get('mode=trend&days=30').then(function (t) {
      if (!t.keywords || !t.keywords.length) return;
      $('#keyword-cloud').innerHTML = t.keywords.slice(0, 12).map(function (k) {
        return '<a href="briefings.html?q=' + encodeURIComponent(k.word) + '">#' + esc(k.word) + '<small>' + k.total + '</small></a>';
      }).join('');
    }).catch(function () {});
  }

  /* ───────── 아카이브 화면 ───────── */
  function initArchive() {
    var state = { tab: 'econ', list: null, weekly: null, trend: {}, sel: 0, q: '' };
    var view = $('#archive-view');
    var dateList = $('#date-list');
    var search = $('#search');
    var archive = $('#archive');

    var qs = new URLSearchParams(location.search).get('q');
    if (qs) { state.q = qs; search.value = qs; }

    function setTab(tab, push) {
      if (['econ', 'hr', 'weekly', 'trend'].indexOf(tab) < 0) tab = 'econ';
      state.tab = tab;
      document.querySelectorAll('.tabs button').forEach(function (b) {
        b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
      });
      if (push) history.replaceState(null, '', location.pathname + location.search + (tab === 'econ' ? '' : '#' + tab));
      archive.classList.toggle('no-nav', tab === 'trend');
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
      if (state.tab === 'trend') return renderTrend(30);
      if (state.tab === 'weekly') return renderWeekly();

      if (!state.list) {
        view.innerHTML = '<div class="card empty">불러오는 중…</div>';
        return get('mode=list&limit=90').then(function (d) {
          state.list = d.items || [];
          render();
        }).catch(fail);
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
      var html = '<div class="view-head"><div><h2>' + esc(koDate(d.date)) + '</h2>' +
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
        return get('mode=weekly&limit=26').then(function (d) { state.weekly = d.items || []; render(); }).catch(fail);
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
      if (!state.trend[days]) {
        view.innerHTML = '<div class="card empty">불러오는 중…</div>';
        return get('mode=trend&days=' + days).then(function (d) { state.trend[days] = d; renderTrend(days); }).catch(fail);
      }
      var t = state.trend[days];
      var ks = t.keywords || [];
      var max = Math.max.apply(null, ks.map(function (k) { return k.total; }).concat([1]));
      var html = '<div class="card trend-card"><div class="view-head"><div><h2>자주 나온 키워드</h2>' +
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
      view.innerHTML = '<div class="card empty">데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</div>';
      dateList.innerHTML = '';
      if (state.tab === 'hr') mountHrCalendar(view);
    }

    setTab(location.hash.slice(1) || 'econ', false);
  }

  /* ───────── 시장 지표 띠 ───────── */
  function fmtNum(v) {
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function marketStrip(list, date) {
    return '<section class="market card" aria-label="시장 지표">' +
      '<div class="market-head"><span class="label">시장 지표</span><span class="muted">' + esc(date) + ' 아침 수집 · 전일 종가 기준</span></div>' +
      '<div class="market-grid">' + list.map(function (m) {
        var dir = m.change > 0 ? 'up' : m.change < 0 ? 'down' : 'flat';
        var arrow = dir === 'up' ? '▲' : dir === 'down' ? '▼' : '–';
        return '<div class="mk ' + dir + '">' +
          '<div class="mk-top"><span class="mk-name">' + esc(m.name) + '</span>' + mkSpark(m.series || [], dir) + '</div>' +
          '<div class="mk-val">' + esc(m.unit || '') + fmtNum(m.value) + '</div>' +
          '<div class="mk-chg">' + arrow + ' ' + fmtNum(Math.abs(m.change)) + ' <span>(' + (m.pct > 0 ? '+' : '') + m.pct + '%)</span></div>' +
          '</div>';
      }).join('') + '</div></section>';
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
    var y = new Date().getFullYear();
    var hol = [y, y + 1].map(function (yy) {
      return fetch('https://date.nager.at/api/v3/PublicHolidays/' + yy + '/KR').then(function (r) { return r.json(); })
        .then(function (list) { list.forEach(function (h) { HR.holidays[h.date] = h.localName; }); })
        .catch(function () {});
    });
    var data = fetch(BASE + '/assets/data/hr-schedule.json').then(function (r) { return r.json(); })
      .then(function (j) { HR.data = j; });
    return Promise.all(hol.concat([data]));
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
  if (!API) return;
  if ($('#home-brief')) initHome();
  if ($('#archive')) initArchive();
})();
