(function () {
  'use strict';

  var STORAGE_KEYS = {
    railradarKey: 'train_railradar_api_key'
  };
  var RAILRADAR_BASE = 'https://api.railradar.in/v1';

  var APP_CFG = window.APP_CONFIG || {};
  var ORIGIN = APP_CFG.ORIGIN_STATION || { code: 'BZA', name: 'Vijayawada' };
  var DESTS = Array.isArray(APP_CFG.DESTINATIONS) && APP_CFG.DESTINATIONS.length
    ? APP_CFG.DESTINATIONS
    : [
        { name: 'Palakollu', code: 'PKO' },
        { name: 'Bhimavaram Junction', code: 'BVRM' },
        { name: 'Bhimavaram Town', code: 'BVRT' }
      ];

  var DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAYFULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toYMD(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function sameDay(a, b) {
    return !!(a && b &&
      a.getDate() === b.getDate() &&
      a.getMonth() === b.getMonth() &&
      a.getFullYear() === b.getFullYear());
  }

  function getRailRadarKey() {
    var saved = '';
    try { saved = localStorage.getItem(STORAGE_KEYS.railradarKey) || ''; } catch (e) {}
    return (saved || APP_CFG.RAILRADAR_API_KEY || '').trim();
  }

  /* ============ background hearts & cursor ============ */
  var bg = document.getElementById('bg');
  var glyphs = ['❤', '♥', '✦', '❥'];
  for (var i = 0; i < 14; i++) {
    var s = document.createElement('span');
    s.className = 'bh';
    s.textContent = glyphs[i % glyphs.length];
    s.style.left = (Math.random() * 100) + '%';
    s.style.fontSize = (12 + Math.random() * 20) + 'px';
    s.style.animationDuration = (14 + Math.random() * 16) + 's';
    s.style.animationDelay = (-Math.random() * 24) + 's';
    bg.appendChild(s);
  }

  var cur = document.getElementById('cursor');
  if (window.matchMedia('(pointer:fine)').matches) {
    document.body.classList.add('cursor-on');
    window.addEventListener('mousemove', function (e) {
      cur.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
    });
  }

  document.addEventListener('click', function (e) {
    var n = 6;
    for (var j = 0; j < n; j++) {
      var p = document.createElement('span');
      p.className = 'spark';
      p.textContent = '❤';
      p.style.color = j % 2 ? '#ff87a8' : '#e0526b';
      p.style.left = e.clientX + 'px';
      p.style.top = e.clientY + 'px';
      var a = (Math.PI * 2 * j) / n + Math.random();
      var d = 26 + Math.random() * 30;
      p.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(a) * d - 10).toFixed(1) + 'px');
      document.body.appendChild(p);
      setTimeout((function (el) { return function () { el.remove(); }; })(p), 720);
    }
  });

  /* ============ steps ============ */
  function go(n) {
    var steps = document.querySelectorAll('.step');
    for (var k = 0; k < steps.length; k++) steps[k].classList.remove('active');
    document.getElementById('step' + n).classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function wireChoice(containerId, onYes, onNo) {
    var box = document.getElementById(containerId);
    var yes = box.querySelector('[data-yes]');
    var no = box.querySelector('[data-no]');
    var yScale = 1, nScale = 1;
    yes.addEventListener('click', onYes);
    no.addEventListener('click', function () {
      yScale = Math.min(yScale + 0.12, 2.1);
      nScale = Math.max(nScale - 0.09, 0.5);
      yes.style.transform = 'scale(' + yScale + ')';
      no.style.transform = 'scale(' + nScale + ')';
      if (onNo) onNo();
    });
  }

  var q1 = document.getElementById('q1');
  var q1sub = document.getElementById('q1sub');
  var noCount1 = 0;
  wireChoice('c1', function () { go(2); }, function () {
    noCount1++;
    q1.textContent = 'Are you serious bae?';
    q1sub.textContent = noCount1 > 2 ? 'I know it\'s you 😌 just say yes' : 'Try again, my love ❤️';
  });

  var q2sub = document.getElementById('q2sub');
  var noCount2 = 0;
  wireChoice('c2', function () {
    go(3);
    setTimeout(function () { go(4); }, 2600);
  }, function () {
    noCount2++;
    q2sub.textContent = noCount2 > 2 ? 'The Yes button is getting big for a reason 👀' : 'Are you serious bae? 🥺';
  });

  /* ============ app state ============ */
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  var state = {
    dest: DESTS[0],
    date: new Date(today.getTime()),
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth(),
    time: '09:00',
    trains: null,          // { going: [], ret: [] }
    selectedGoingIdx: 0,
    selectedRetIdx: 0,
    trainStatus: 'idle',   // 'idle' | 'loading' | 'ready' | 'error'
    trainError: '',
    trainErrorKind: ''     // 'missing_key' | 'auth' | 'rate' | 'network'
  };

  var trainCache = {};     // { 'PKO:2026-12-07': { going: [], ret: [] } }
  var activeFetchId = 0;

  /* ============ settings modal ============ */
  var settingsModal = document.getElementById('settingsModal');
  var railradarKeyInput = document.getElementById('railradarKeyInput');

  function openSettings() {
    railradarKeyInput.value = getRailRadarKey();
    settingsModal.hidden = false;
  }

  function closeSettings() {
    settingsModal.hidden = true;
  }

  document.getElementById('openSettingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettingsBtn').addEventListener('click', closeSettings);
  settingsModal.addEventListener('click', function (e) {
    if (e.target === settingsModal) closeSettings();
  });

  document.getElementById('saveSettingsBtn').addEventListener('click', function () {
    try {
      localStorage.setItem(STORAGE_KEYS.railradarKey, railradarKeyInput.value.trim());
    } catch (e) {}
    trainCache = {};
    closeSettings();
    loadTrains(true);
  });

  document.getElementById('clearSettingsBtn').addEventListener('click', function () {
    try {
      localStorage.removeItem(STORAGE_KEYS.railradarKey);
    } catch (e) {}
    railradarKeyInput.value = '';
    trainCache = {};
    closeSettings();
    loadTrains(true);
  });

  /* ============ destination tabs ============ */
  var tabs = document.getElementById('tabs');
  DESTS.forEach(function (destObj) {
    var b = document.createElement('button');
    b.className = 'tab';
    b.type = 'button';
    b.textContent = destObj.name;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', function () {
      state.dest = destObj;
      state.selectedGoingIdx = 0;
      state.selectedRetIdx = 0;
      renderTabs();
      loadTrains(false);
    });
    tabs.appendChild(b);
  });

  function renderTabs() {
    var bs = tabs.querySelectorAll('.tab');
    for (var idx = 0; idx < bs.length; idx++) {
      bs[idx].setAttribute('aria-selected', DESTS[idx].code === state.dest.code ? 'true' : 'false');
    }
  }

  /* ============ calendar ============ */
  var dowsEl = document.getElementById('dows');
  DOWS.forEach(function (d) {
    var s = document.createElement('div');
    s.className = 'dow';
    s.textContent = d;
    dowsEl.appendChild(s);
  });

  function renderCal() {
    document.getElementById('calhead').textContent = MONTHS[state.viewMonth] + ' ' + state.viewYear;
    var el = document.getElementById('days');
    el.innerHTML = '';

    var first = new Date(state.viewYear, state.viewMonth, 1).getDay();
    var total = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();

    for (var emptyIdx = 0; emptyIdx < first; emptyIdx++) {
      var e = document.createElement('div');
      e.className = 'day empty';
      el.appendChild(e);
    }

    for (var dnum = 1; dnum <= total; dnum++) {
      (function (dnum) {
        var dt = new Date(state.viewYear, state.viewMonth, dnum);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'day';
        b.textContent = dnum;
        if (dt.getDay() === 0) b.classList.add('sun');
        if (sameDay(dt, today)) b.classList.add('today');
        if (sameDay(dt, state.date)) b.classList.add('sel');
        b.addEventListener('click', function () {
          state.date = dt;
          state.selectedGoingIdx = 0;
          state.selectedRetIdx = 0;
          renderCal();
          loadTrains(false);
        });
        el.appendChild(b);
      })(dnum);
    }
  }

  function shiftMonth(delta) {
    var d = new Date(state.viewYear, state.viewMonth + delta, 1);
    state.viewYear = d.getFullYear();
    state.viewMonth = d.getMonth();
    renderCal();
  }

  document.getElementById('prevMonthBtn').addEventListener('click', function () { shiftMonth(-1); });
  document.getElementById('nextMonthBtn').addEventListener('click', function () { shiftMonth(1); });

  /* ============ RailRadar API ============ */
  function extractHHMM(val) {
    if (!val) return '';
    var m = String(val).match(/(\d{1,2}):(\d{2})/);
    if (!m) return '';
    return pad2(parseInt(m[1], 10)) + ':' + m[2];
  }

  function formatDuration(dur) {
    if (dur == null || dur === '') return '';
    if (typeof dur === 'number' && isFinite(dur)) {
      var mins = Math.round(dur);
      var h = Math.floor(mins / 60);
      var m = mins % 60;
      if (h && m) return h + 'h ' + m + 'm';
      if (h) return h + 'h';
      return m + 'm';
    }
    return String(dur);
  }

  function normalizeTrain(raw) {
    var tInfo = (raw && raw.train && typeof raw.train === 'object') ? raw.train : (raw || {});
    var fromInfo = (raw && raw.from && typeof raw.from === 'object') ? raw.from : ((raw && raw.fromSchedule) || {});
    var toInfo = (raw && raw.to && typeof raw.to === 'object') ? raw.to : ((raw && raw.toSchedule) || {});

    var no = tInfo.number || tInfo.trainNumber || raw.number || raw.trainNumber || raw.trainNo || '';
    var name = tInfo.name || tInfo.trainName || raw.name || raw.trainName || 'Train';
    var dep = fromInfo.departure || fromInfo.departureTime || raw.departureTime || raw.departure || raw.fromTime || '';
    var arr = toInfo.arrival || toInfo.arrivalTime || raw.arrivalTime || raw.arrival || raw.toTime || '';
    var dur = formatDuration(raw.duration != null ? raw.duration : raw.travelTime);
    var type = tInfo.type || tInfo.category || raw.type || raw.category || '';

    var timeLabel = '';
    if (dep && arr) timeLabel = dep + ' → ' + arr + (dur ? ' (' + dur + ')' : '');
    else if (dep) timeLabel = 'Departs ' + dep + (dur ? ' (' + dur + ')' : '');
    else if (dur) timeLabel = dur;
    else if (type) timeLabel = String(type);
    else timeLabel = 'Schedule via RailRadar';

    if (type && (dep || arr)) timeLabel += ' · ' + type;

    return {
      no: String(no || '—'),
      name: String(name),
      dep: String(dep || ''),
      arr: String(arr || ''),
      dur: dur,
      type: String(type || ''),
      time: timeLabel
    };
  }

  function compareByDeparture(a, b) {
    var ta = extractHHMM(a.dep) || '99:99';
    var tb = extractHHMM(b.dep) || '99:99';
    return ta.localeCompare(tb);
  }

  function fetchTrainsBetween(fromCode, toCode, dateStr, apiKey) {
    var url = RAILRADAR_BASE + '/trains/between/' +
      encodeURIComponent(fromCode) + '/' + encodeURIComponent(toCode) +
      '?date=' + encodeURIComponent(dateStr);

    return fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Accept': 'application/json'
      }
    }).then(function (res) {
      if (res.status === 401 || res.status === 403) {
        var authErr = new Error('RailRadar rejected the API key (' + res.status + ').');
        authErr.kind = 'auth';
        throw authErr;
      }
      if (res.status === 429) {
        var rateErr = new Error('RailRadar rate limit reached. Try again shortly.');
        rateErr.kind = 'rate';
        throw rateErr;
      }
      if (!res.ok) {
        var httpErr = new Error('RailRadar API returned status ' + res.status + '.');
        httpErr.kind = 'network';
        throw httpErr;
      }
      return res.json();
    }).then(function (json) {
      if (json && json.success === false) {
        var apiErr = new Error((json.error && json.error.message) || json.message || 'RailRadar lookup failed.');
        apiErr.kind = 'network';
        throw apiErr;
      }
      var payload = (json && json.data) ? json.data : json;
      var list = Array.isArray(payload && payload.trains)
        ? payload.trains
        : (Array.isArray(payload) ? payload : []);
      return list.map(normalizeTrain).sort(compareByDeparture);
    });
  }

  function applySelectedArrivalTime() {
    if (!state.trains || !state.trains.going.length) return;
    var chosen = state.trains.going[state.selectedGoingIdx] || state.trains.going[0];
    var hhmm = extractHHMM(chosen.arr);
    if (hhmm) {
      state.time = hhmm;
      timeInput.value = hhmm;
    }
  }

  function loadTrains(forceRefresh) {
    if (!state.date) {
      state.trains = null;
      state.trainStatus = 'idle';
      state.trainError = '';
      renderTrains();
      return;
    }

    var apiKey = getRailRadarKey();
    if (!apiKey) {
      state.trains = null;
      state.trainStatus = 'error';
      state.trainErrorKind = 'missing_key';
      state.trainError = 'Add your RailRadar API key (railradar.in/docs) to load live trains.';
      renderTrains();
      return;
    }

    var dateStr = toYMD(state.date);
    var cacheKey = state.dest.code + ':' + dateStr;
    if (!forceRefresh && trainCache[cacheKey]) {
      state.trains = trainCache[cacheKey];
      state.trainStatus = 'ready';
      state.trainError = '';
      applySelectedArrivalTime();
      renderTrains();
      return;
    }

    var fetchId = ++activeFetchId;
    state.trainStatus = 'loading';
    state.trainError = '';
    renderTrains();

    Promise.all([
      fetchTrainsBetween(ORIGIN.code, state.dest.code, dateStr, apiKey),
      fetchTrainsBetween(state.dest.code, ORIGIN.code, dateStr, apiKey)
    ]).then(function (results) {
      if (fetchId !== activeFetchId) return;
      var bundle = { going: results[0], ret: results[1] };
      trainCache[cacheKey] = bundle;
      state.trains = bundle;
      state.selectedGoingIdx = 0;
      state.selectedRetIdx = 0;
      state.trainStatus = 'ready';
      applySelectedArrivalTime();
      renderTrains();
    }).catch(function (err) {
      if (fetchId !== activeFetchId) return;
      state.trains = null;
      state.trainStatus = 'error';
      state.trainErrorKind = (err && err.kind) || 'network';
      state.trainError = (err && err.message) || 'Could not reach RailRadar API.';
      renderTrains();
    });
  }

  document.getElementById('refreshTrainsBtn').addEventListener('click', function () {
    loadTrains(true);
  });

  function buildTrainCard(kindLabel, routeLabel, list, selectedIdx, directionKey) {
    var card = document.createElement('div');
    card.className = 'tcard';
    card.innerHTML =
      '<div class="kind">' + escapeHtml(kindLabel) + '</div>' +
      '<div class="route">' + escapeHtml(routeLabel) + '</div>';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'ttime';
      empty.textContent = 'No trains returned for this date.';
      card.appendChild(empty);
      return card;
    }

    list.forEach(function (t, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tline selectable' + (idx === selectedIdx ? ' selected' : '');
      btn.innerHTML =
        '<div class="tno">' + escapeHtml(t.no) + '</div>' +
        '<div><div class="tname">' + escapeHtml(t.name) + '</div>' +
        '<div class="ttime">' + escapeHtml(t.time) + '</div></div>';
      btn.addEventListener('click', function () {
        if (directionKey === 'going') {
          state.selectedGoingIdx = idx;
          applySelectedArrivalTime();
        } else {
          state.selectedRetIdx = idx;
        }
        renderTrains();
      });
      card.appendChild(btn);
    });
    return card;
  }

  function renderTrains() {
    var area = document.getElementById('trainArea');
    area.innerHTML = '';

    if (!state.date) {
      area.innerHTML = '<div class="note">Pick a date on the calendar to load trains 💗</div>';
      updateConfirm();
      return;
    }

    if (state.trainStatus === 'loading') {
      area.innerHTML = '<div class="note">Checking live trains from RailRadar… 🚆</div>';
      updateConfirm();
      return;
    }

    if (state.trainStatus === 'error') {
      var note = document.createElement('div');
      note.className = 'note';
      note.textContent = state.trainError;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-btn';
      if (state.trainErrorKind === 'missing_key' || state.trainErrorKind === 'auth') {
        btn.textContent = 'Open API Settings';
        btn.addEventListener('click', openSettings);
      } else {
        btn.textContent = 'Retry';
        btn.addEventListener('click', function () { loadTrains(true); });
      }
      note.appendChild(document.createElement('br'));
      note.appendChild(btn);
      area.appendChild(note);
      updateConfirm();
      return;
    }

    if (!state.trains || (!state.trains.going.length && !state.trains.ret.length)) {
      area.innerHTML = '<div class="note">No trains listed for ' + escapeHtml(toYMD(state.date)) + ' — pick another date 💗</div>';
      updateConfirm();
      return;
    }

    var cards = document.createElement('div');
    cards.className = 'cards';
    cards.appendChild(buildTrainCard(
      'Going · Select train',
      ORIGIN.name + ' (' + ORIGIN.code + ') → ' + state.dest.name + ' (' + state.dest.code + ')',
      state.trains.going,
      state.selectedGoingIdx,
      'going'
    ));
    cards.appendChild(buildTrainCard(
      'Return · Select train',
      state.dest.name + ' (' + state.dest.code + ') → ' + ORIGIN.name + ' (' + ORIGIN.code + ')',
      state.trains.ret,
      state.selectedRetIdx,
      'ret'
    ));
    area.appendChild(cards);
    updateConfirm();
  }

  function chosenTrains() {
    if (!state.trains) return null;
    var going = state.trains.going[state.selectedGoingIdx] || state.trains.going[0] || null;
    var ret = state.trains.ret[state.selectedRetIdx] || state.trains.ret[0] || null;
    if (!going && !ret) return null;
    return { going: going, ret: ret };
  }

  /* ============ time, confirm & summary ============ */
  var timeInput = document.getElementById('timeInput');
  timeInput.addEventListener('input', function () {
    state.time = timeInput.value;
    updateConfirm();
  });

  function updateConfirm() {
    var ready = Boolean(state.date && timeInput.value && chosenTrains());
    document.getElementById('confirmBtn').disabled = !ready;
  }

  document.getElementById('cancelBtn').addEventListener('click', function () {
    state.date = null;
    state.time = '';
    timeInput.value = '';
    state.trains = null;
    state.trainStatus = 'idle';
    renderCal();
    renderTrains();
  });

  function pretty(t) {
    if (!t) return '';
    var p = t.split(':'), h = parseInt(p[0], 10), m = p[1];
    var ap = h >= 12 ? 'PM' : 'AM';
    var hh = h % 12;
    if (hh === 0) hh = 12;
    return hh + ':' + m + ' ' + ap;
  }

  document.getElementById('confirmBtn').addEventListener('click', function () {
    renderSummary();
    go(5);
  });

  document.getElementById('backBtn').addEventListener('click', function () {
    go(4);
  });

  function renderSummary() {
    var picked = chosenTrains();
    if (!picked || !state.date) return;
    var d = state.date;
    var dayName = DAYFULL[d.getDay()];

    var h = '';
    h += '<span class="sumheart" style="top:14px;left:16px">❤</span><span class="sumheart" style="top:14px;right:16px">❤</span>';
    h += '<span class="sumheart" style="bottom:14px;left:16px">❤</span><span class="sumheart" style="bottom:14px;right:16px">❤</span>';
    h += '<div class="sumtitle">I\'m coming to you ❤️</div><div class="sumsub">our little travel plan</div>';
    h += '<div class="rows">';
    h += '<div class="row"><span class="k">Destination</span><span class="v">' + escapeHtml(state.dest.name + ' (' + state.dest.code + ')') + '</span></div>';
    h += '<div class="row"><span class="k">Date</span><span class="v">' + escapeHtml(d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear()) + '</span></div>';
    h += '<div class="row"><span class="k">Day</span><span class="v">' + escapeHtml(dayName) + '</span></div>';
    h += '<div class="row"><span class="k">Expect me</span><span class="v">' + escapeHtml(pretty(state.time)) + '</span></div>';
    h += '</div><div class="sumtrains">';

    function block(kind, route, train) {
      if (!train) return '';
      return '<div class="sumtrain"><div class="kind">' + escapeHtml(kind) + '</div>' +
        '<div style="font-family:Fraunces,serif;font-size:15px;margin:4px 0 6px">' + escapeHtml(route) + '</div>' +
        '<div style="display:flex;gap:8px;font-size:14px"><b style="color:#e0526b">' + escapeHtml(train.no) + '</b>' +
        '<span>' + escapeHtml(train.name) + ' · <span style="color:#8a6a70">' + escapeHtml(train.time) + '</span></span></div></div>';
    }

    h += block('Going', ORIGIN.name + ' → ' + state.dest.name, picked.going);
    h += block('Return', state.dest.name + ' → ' + ORIGIN.name, picked.ret);
    h += '</div><div class="sumfoot">counting days till ' + escapeHtml(dayName) + ' 💕</div>';
    document.getElementById('summary').innerHTML = h;
  }

  document.getElementById('dlBtn').addEventListener('click', function () {
    var node = document.getElementById('summary');
    if (typeof html2canvas !== 'function') {
      alert('Download tool is still loading, try again in a second 💗');
      return;
    }
    html2canvas(node, {
      backgroundColor: '#fff7f2',
      scale: Math.min(3, window.devicePixelRatio * 2 || 2),
      useCORS: true
    }).then(function (canvas) {
      var a = document.createElement('a');
      a.download = 'come-to-you.jpg';
      a.href = canvas.toDataURL('image/jpeg', 0.95);
      a.click();
    });
  });

  renderTabs();
  renderCal();
  loadTrains(false);
})();
