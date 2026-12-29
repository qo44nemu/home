(function () {
  'use strict';

  var STORAGE_KEY = 'stopwatch-v1';
  var MAX_SESSIONS = 500;

  var display = document.getElementById('sw-display');
  var status = document.getElementById('sw-status');
  var toggleBtn = document.getElementById('sw-toggle');
  var finishBtn = document.getElementById('sw-finish');
  var resetBtn = document.getElementById('sw-reset');
  var clearBtn = document.getElementById('sw-clear');
  var todayTotal = document.getElementById('sw-today-total');
  var todayMeta = document.getElementById('sw-today-meta');
  var historyList = document.getElementById('sw-history-list');

  if (!display || !toggleBtn || !finishBtn || !resetBtn) return;

  var state = {
    running: false,
    accumulatedMs: 0,
    startedAt: null,
    breakStartedAt: null,
    runDate: null,
    breaks: [],
    sessions: []
  };

  function todayKey(date) {
    var d = date || new Date();
    var year = d.getFullYear();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function positiveNumber(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? n : null;
  }

  function nonNegativeNumber(value) {
    var n = Number(value);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;

      state.accumulatedMs = nonNegativeNumber(saved.accumulatedMs);
      var started = positiveNumber(saved.startedAt);
      var breakStarted = positiveNumber(saved.breakStartedAt);
      state.running = Boolean(saved.running) && started !== null;
      state.startedAt = state.running ? started : null;
      state.breakStartedAt = state.running ? null : breakStarted;
      state.runDate = typeof saved.runDate === 'string' ? saved.runDate : todayKey();

      if (Array.isArray(saved.breaks)) {
        state.breaks = saved.breaks.map(function (b) {
          return { startedAt: nonNegativeNumber(b && b.startedAt), endedAt: nonNegativeNumber(b && b.endedAt) };
        }).filter(function (b) { return b.endedAt >= b.startedAt; });
      }
      if (Array.isArray(saved.sessions)) {
        state.sessions = saved.sessions.map(function (s) {
          return {
            date: typeof s.date === 'string' ? s.date : todayKey(),
            activeMs: nonNegativeNumber(s.activeMs),
            breakMs: nonNegativeNumber(s.breakMs),
            breaks: Math.max(0, Math.floor(nonNegativeNumber(s.breaks))),
            finishedAt: nonNegativeNumber(s.finishedAt)
          };
        }).slice(-MAX_SESSIONS);
      }
    } catch (e) { /* ignore corrupted or unavailable storage */ }
  }

  function save() {
    var now = Date.now();
    if (state.running) {
      state.accumulatedMs = activeMs(now);
      state.startedAt = now;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* ignore */ }
  }

  function formatDuration(ms) {
    var total = Math.floor(Math.max(0, ms) / 1000);
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    return [hours, minutes, seconds].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
  }

  function activeMs(now) {
    var elapsed = state.running && state.startedAt ? Math.max(0, now - state.startedAt) : 0;
    return state.accumulatedMs + elapsed;
  }

  function currentBreakMs(now) {
    if (state.running || !state.breakStartedAt) return 0;
    return Math.max(0, now - state.breakStartedAt);
  }

  function breakCount() {
    return state.breaks.length + (state.breakStartedAt ? 1 : 0);
  }

  function breakTotalMs(now) {
    var total = currentBreakMs(now);
    state.breaks.forEach(function (b) {
      total += Math.max(0, b.endedAt - b.startedAt);
    });
    return total;
  }

  function hasCurrentRun() {
    return state.running || state.accumulatedMs > 0 || state.breakStartedAt !== null || state.breaks.length > 0;
  }

  function todayTotals(now) {
    var key = todayKey(new Date(now));
    var active = 0;
    var count = 0;
    state.sessions.forEach(function (s) {
      if (s.date === key) {
        active += s.activeMs;
        count += 1;
      }
    });
    if (state.runDate === key) active += activeMs(now);
    return { activeMs: active, count: count };
  }

  function closeBreak(now) {
    if (!state.breakStartedAt) return;
    state.breaks.push({ startedAt: state.breakStartedAt, endedAt: now });
    state.breakStartedAt = null;
  }

  function clearCurrentRun() {
    state.running = false;
    state.accumulatedMs = 0;
    state.startedAt = null;
    state.breakStartedAt = null;
    state.runDate = null;
    state.breaks = [];
  }

  function startOrPause() {
    var now = Date.now();
    if (state.running) {
      state.accumulatedMs = activeMs(now);
      state.startedAt = null;
      state.breakStartedAt = now;
      state.running = false;
    } else {
      closeBreak(now);
      if (!state.runDate) state.runDate = todayKey(new Date(now));
      state.startedAt = now;
      state.running = true;
    }
    save();
    render();
    renderHistory();
  }

  function finish() {
    if (!hasCurrentRun()) return;
    var now = Date.now();
    var active = activeMs(now);
    closeBreak(now);
    if (active > 0) {
      state.sessions.push({
        date: state.runDate || todayKey(new Date(now)),
        activeMs: active,
        breakMs: breakTotalMs(now),
        breaks: state.breaks.length,
        finishedAt: now
      });
      if (state.sessions.length > MAX_SESSIONS) {
        state.sessions = state.sessions.slice(-MAX_SESSIONS);
      }
    }
    clearCurrentRun();
    save();
    render();
    renderHistory();
  }

  function resetCurrent() {
    clearCurrentRun();
    save();
    render();
    renderHistory();
  }

  function clearHistory() {
    if (!state.sessions.length) return;
    if (!window.confirm('Delete all recorded times? The current stopwatch is kept.')) return;
    state.sessions = [];
    save();
    render();
    renderHistory();
  }

  function renderHistory() {
    if (!historyList) return;
    historyList.textContent = '';
    if (!state.sessions.length) {
      var empty = document.createElement('li');
      empty.className = 'muted';
      empty.textContent = 'No recorded times yet.';
      historyList.append(empty);
    } else {
      var frag = document.createDocumentFragment();
      state.sessions.slice().reverse().forEach(function (s) {
        var li = document.createElement('li');
        li.className = 'sw-history-item';
        var date = document.createElement('span');
        date.className = 'sw-history-date';
        date.textContent = s.date;
        var leader = document.createElement('span');
        leader.className = 'menu-leader';
        leader.setAttribute('aria-hidden', 'true');
        var result = document.createElement('span');
        result.className = 'sw-history-result';
        var duration = document.createElement('span');
        duration.className = 'sw-history-duration';
        duration.textContent = formatDuration(s.activeMs);
        var detail = document.createElement('span');
        detail.className = 'sw-history-detail';
        detail.textContent = s.breaks + (s.breaks === 1 ? ' break' : ' breaks') + ' (' + formatDuration(s.breakMs) + ')';
        result.append(duration, detail);
        li.append(date, leader, result);
        frag.append(li);
      });
      historyList.append(frag);
    }
    if (clearBtn) clearBtn.disabled = state.sessions.length === 0;
  }

  function render() {
    var now = Date.now();
    var active = activeMs(now);
    var count = breakCount();
    var breakWord = count === 1 ? 'break' : 'breaks';

    display.textContent = formatDuration(active);
    toggleBtn.textContent = state.running ? 'Pause' : (state.accumulatedMs > 0 ? 'Resume' : 'Start');

    if (state.running) {
      status.textContent = count ? 'Running · ' + count + ' ' + breakWord : 'Running.';
    } else if (state.breakStartedAt) {
      status.textContent = 'On break ' + formatDuration(currentBreakMs(now)) + ' · ' + count + ' ' + breakWord;
    } else if (state.accumulatedMs > 0) {
      status.textContent = 'Paused · ' + count + ' ' + breakWord;
    } else {
      status.textContent = 'Ready.';
    }

    var totals = todayTotals(now);
    if (todayTotal) todayTotal.textContent = formatDuration(totals.activeMs);
    if (todayMeta) {
      todayMeta.textContent = totals.count + (totals.count === 1 ? ' recorded session' : ' recorded sessions') + ' today';
    }

    finishBtn.disabled = !hasCurrentRun() || active === 0;
    resetBtn.disabled = !hasCurrentRun();
  }

  toggleBtn.addEventListener('click', startOrPause);
  finishBtn.addEventListener('click', finish);
  resetBtn.addEventListener('click', resetCurrent);
  if (clearBtn) clearBtn.addEventListener('click', clearHistory);

  load();
  render();
  renderHistory();
  setInterval(render, 250);

  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') save();
  });
})();
