/* 데일리 브리핑 사이트 — 계산기·날씨 (briefing.js에서 분리, 2026-12-11)
   briefing.js보다 먼저 불러옵니다. 계산기는 생활 정보 화면에서 BriefingTools로 부릅니다. */
(function () {
  'use strict';

  var BASE = (window.SITE_BASE || '/').replace(/\/$/, '');
  var IMG = BASE + '/assets/img/';
  function $(s, el) { return (el || document).querySelector(s); }
  function md(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }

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


  window.BriefingTools = { initPayCalc: initPayCalc, initLeaveCalc: initLeaveCalc };
  document.addEventListener('DOMContentLoaded', function () { if ($('#wx-today')) initWeather(); });
})();
