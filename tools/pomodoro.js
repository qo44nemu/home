(function () {
  'use strict';

  var STORAGE_KEY = 'pomodoro-state-v1';
  var DEFAULTS = { focus: 25, short: 5, long: 15, autoStart: false, sound: true };
  var MODE_LABELS = { focus: 'Focus', short: 'Short break', long: 'Long break' };

  var display = document.getElementById('timer-display');
  var statusEl = document.getElementById('timer-status');
  var modeLabel = document.getElementById('mode-label');
  var actionLabel = document.getElementById('timer-action');
  var progressText = document.getElementById('progress-text');
  var progressRing = document.getElementById('timer-progress-ring');
  var dots = Array.prototype.slice.call(document.querySelectorAll('.progress-dot'));
  var modeButtons = Array.prototype.slice.call(document.querySelectorAll('.mode-tab[data-mode]'));
  var toggleBtn = document.getElementById('timer-toggle');
  var resetBtn = document.getElementById('reset');
  var skipBtn = document.getElementById('skip');

  var ringCircumference = 0;

  var inputFocus = document.getElementById('setting-focus');
  var inputShort = document.getElementById('setting-short');
  var inputLong = document.getElementById('setting-long');
  var inputAutoStart = document.getElementById('setting-autostart');
  var inputSound = document.getElementById('setting-sound');

  if (!display || !toggleBtn) return;

  var settings = loadSettings();
  var state = loadState();
  var tickId = null;
  var baseTitle = document.title;

  function clamp(n, min, max) {
    n = Math.round(Number(n));
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function loadSettings() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      var data = JSON.parse(raw);
      return {
        focus: clamp(data.focus, 1, 120),
        short: clamp(data.short, 1, 60),
        long: clamp(data.long, 1, 90),
        autoStart: !!data.autoStart,
        sound: data.sound !== false
      };
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function loadState() {
    var s = {
      mode: 'focus',
      remainingSeconds: settings.focus * 60,
      running: false,
      endTime: null,
      completedFocus: 0
    };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return s;
      var data = JSON.parse(raw);
      if (data.mode === 'focus' || data.mode === 'short' || data.mode === 'long') s.mode = data.mode;
      s.completedFocus = clamp(data.completedFocus || 0, 0, 4);
      if (s.completedFocus === 4 && s.mode !== 'long') s.completedFocus = 0;
      var dur = durationFor(s.mode);
      if (typeof data.remainingSeconds === 'number' && isFinite(data.remainingSeconds)) {
        s.remainingSeconds = clamp(data.remainingSeconds, 0, dur);
      } else {
        s.remainingSeconds = dur;
      }
      if (data.running && typeof data.endTime === 'number') {
        var left = Math.ceil((data.endTime - Date.now()) / 1000);
        if (left > 0) {
          s.running = true;
          s.endTime = data.endTime;
          s.remainingSeconds = left;
        } else {
          // Expired while away: move to next phase in a paused state.
          s.remainingSeconds = 0;
          advancePhase(false, true);
          return s;
        }
      }
    } catch (e) { /* ignore */ }
    return s;
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        focus: settings.focus,
        short: settings.short,
        long: settings.long,
        autoStart: settings.autoStart,
        sound: settings.sound,
        mode: state.mode,
        remainingSeconds: state.remainingSeconds,
        running: state.running,
        endTime: state.endTime,
        completedFocus: state.completedFocus
      }));
    } catch (e) { /* ignore */ }
  }

  function durationFor(mode) {
    return (settings[mode] || DEFAULTS[mode]) * 60;
  }

  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.ceil(totalSeconds));
    var m = Math.floor(s / 60);
    var sec = s % 60;
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  function updateTitle() {
    if (state.running) {
      document.title = formatTime(state.remainingSeconds) + ' - ' + MODE_LABELS[state.mode];
    } else {
      document.title = baseTitle;
    }
  }

  function actionLabelText() {
    if (state.running) return 'Pause';
    if (state.remainingSeconds < durationFor(state.mode)) return 'Resume';
    return 'Start';
  }

  function render() {
    display.textContent = formatTime(state.remainingSeconds);
    modeLabel.textContent = MODE_LABELS[state.mode];
    if (actionLabel) actionLabel.textContent = actionLabelText();
    if (toggleBtn) {
      toggleBtn.classList.toggle('is-running', state.running);
      toggleBtn.setAttribute('aria-label', actionLabelText() + ' ' + MODE_LABELS[state.mode].toLowerCase() + ' timer');
    }

    if (progressRing && ringCircumference) {
      var total = durationFor(state.mode);
      var ratio = total > 0 ? Math.max(0, Math.min(1, state.remainingSeconds / total)) : 0;
      progressRing.style.strokeDashoffset = String(ringCircumference * (1 - ratio));
    }

    modeButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.setAttribute('tabindex', active ? '0' : '-1');
    });

    dots.forEach(function (dot, i) {
      dot.classList.toggle('is-done', i < state.completedFocus);
      dot.classList.toggle('is-current', i === state.completedFocus % 4 && state.mode === 'focus');
    });
    var sessionNum = state.mode === 'focus' ? (state.completedFocus % 4) + 1 : (state.completedFocus === 0 ? 4 : state.completedFocus);
    if (state.mode === 'long') {
      progressText.textContent = 'Long break after 4 sessions';
    } else {
      progressText.textContent = 'Session ' + sessionNum + ' of 4';
    }

    updateTitle();
  }

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function stopTick() {
    if (tickId) {
      clearInterval(tickId);
      tickId = null;
    }
  }

  function startTick() {
    stopTick();
    tickId = setInterval(tick, 250);
  }

  function computeRemaining() {
    if (!state.running || !state.endTime) return state.remainingSeconds;
    return Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
  }

  function tick() {
    if (!state.running) return;
    var left = computeRemaining();
    state.remainingSeconds = left;
    if (left <= 0) {
      completePhase();
      return;
    }
    render();
  }

  function playSound() {
    if (!settings.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var now = ctx.currentTime;
      [0, 0.18].forEach(function (offset) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.18);
      });
      setTimeout(function () { ctx.close(); }, 800);
    } catch (e) { /* ignore */ }
  }

  function nextModeAfter(mode) {
    if (mode === 'focus') {
      return (state.completedFocus >= 4) ? 'long' : 'short';
    }
    return 'focus';
  }

  function advancePhase(autoStartNext, silent) {
    var finished = state.mode;
    if (finished === 'focus') {
      state.completedFocus = Math.min(4, state.completedFocus + 1);
    } else if (finished === 'long') {
      state.completedFocus = 0;
    }
    state.mode = nextModeAfter(finished);
    state.remainingSeconds = durationFor(state.mode);
    state.running = false;
    state.endTime = null;
    if (autoStartNext) {
      startTimer();
      if (!silent) setStatus(MODE_LABELS[state.mode] + ' started.');
    } else {
      if (!silent) {
        if (finished === 'focus') {
          setStatus(state.mode === 'long' ? 'Focus complete. Time for a long break.' : 'Focus complete. Time for a short break.');
        } else {
          setStatus('Break over. Ready to focus.');
        }
      }
      persist();
      render();
    }
  }

  function completePhase() {
    stopTick();
    playSound();
    var finished = state.mode;
    if (finished === 'focus') {
      state.completedFocus = Math.min(4, state.completedFocus + 1);
    } else if (finished === 'long') {
      state.completedFocus = 0;
    }
    var next = nextModeAfter(finished);
    state.mode = next;
    state.remainingSeconds = durationFor(next);
    state.running = false;
    state.endTime = null;

    if (settings.autoStart) {
      setStatus((finished === 'focus' ? 'Focus complete.' : 'Break complete.') + ' Starting ' + MODE_LABELS[next].toLowerCase() + '.');
      startTimer();
    } else {
      if (finished === 'focus') {
        setStatus(next === 'long' ? 'Focus complete. Time for a long break.' : 'Focus complete. Time for a short break.');
      } else {
        setStatus('Break over. Ready to focus.');
      }
      persist();
      render();
    }
  }

  function startTimer() {
    state.running = true;
    state.endTime = Date.now() + state.remainingSeconds * 1000;
    setStatus(MODE_LABELS[state.mode] + ' running.');
    persist();
    render();
    startTick();
  }

  function pauseTimer() {
    state.remainingSeconds = computeRemaining();
    state.running = false;
    state.endTime = null;
    stopTick();
    setStatus('Paused.');
    persist();
    render();
  }

  function resetTimer() {
    state.running = false;
    state.endTime = null;
    state.remainingSeconds = durationFor(state.mode);
    stopTick();
    setStatus('Reset to ' + MODE_LABELS[state.mode].toLowerCase() + '.');
    persist();
    render();
  }

  function switchMode(mode) {
    if (mode === state.mode) return;
    state.mode = mode;
    state.running = false;
    state.endTime = null;
    state.remainingSeconds = durationFor(mode);
    stopTick();
    setStatus(MODE_LABELS[mode] + ' ready.');
    persist();
    render();
  }

  function skipPhase() {
    stopTick();
    state.running = false;
    state.endTime = null;
    advancePhase(false, false);
  }

  function syncSettingsInputs() {
    inputFocus.value = settings.focus;
    inputShort.value = settings.short;
    inputLong.value = settings.long;
    inputAutoStart.checked = settings.autoStart;
    inputSound.checked = settings.sound;
  }

  function applyDurationChange(mode, value, min, max) {
    var v = clamp(value, min, max);
    settings[mode] = v;
    syncSettingsInputs();
    if (!state.running && state.mode === mode) {
      state.remainingSeconds = durationFor(mode);
      setStatus('Duration updated.');
      render();
    } else {
      persist();
    }
    persist();
  }

  // Wire controls
  toggleBtn.addEventListener('click', function () {
    if (state.running) pauseTimer();
    else startTimer();
  });
  resetBtn.addEventListener('click', resetTimer);
  skipBtn.addEventListener('click', skipPhase);

  modeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchMode(btn.getAttribute('data-mode'));
    });
  });

  inputFocus.addEventListener('change', function () { applyDurationChange('focus', inputFocus.value, 1, 120); });
  inputShort.addEventListener('change', function () { applyDurationChange('short', inputShort.value, 1, 60); });
  inputLong.addEventListener('change', function () { applyDurationChange('long', inputLong.value, 1, 90); });
  inputAutoStart.addEventListener('change', function () { settings.autoStart = !!inputAutoStart.checked; persist(); });
  inputSound.addEventListener('change', function () { settings.sound = !!inputSound.checked; persist(); });

  // Keep time accurate when returning to the tab
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && state.running) {
      tick();
    }
  });

  // Init
  if (progressRing) {
    var r = Number(progressRing.getAttribute('r')) || 54;
    ringCircumference = 2 * Math.PI * r;
    progressRing.style.strokeDasharray = String(ringCircumference);
    progressRing.style.strokeDashoffset = '0';
  }
  syncSettingsInputs();
  if (state.running) {
    setStatus(MODE_LABELS[state.mode] + ' running.');
    startTick();
  } else {
    setStatus(MODE_LABELS[state.mode] + ' ready.');
  }
  render();
})();
