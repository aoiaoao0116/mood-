(() => {
  'use strict';

  const STORAGE_KEY = 'bipolar_mood_records_v1';
  const THEME_KEY = 'bipolar_mood_theme_v1';

  const PRESET_TAGS = [
    'イライラ',
    '散財',
    'お風呂に入れない',
    '寝なくても平気',
    '早朝覚醒',
    '過眠',
    '人に会えない',
    '連絡したくなる'
  ];

  const MED_LABELS = {
    morning: '朝',
    evening: '夕',
    bedtime: '就寝前',
    prn: '頓服'
  };

  // --- 日付ユーティリティ ---
  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateKey, delta) {
    const dt = parseDateKey(dateKey);
    dt.setDate(dt.getDate() + delta);
    return formatDateKey(dt);
  }

  function formatDisplayDate(dateKey) {
    const dt = parseDateKey(dateKey);
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    return `${dt.getFullYear()}年${dt.getMonth() + 1}月${dt.getDate()}日（${weekdays[dt.getDay()]}）`;
  }

  function getTodayKey() {
    return formatDateKey(new Date());
  }

  function isMixedState(mood, action, thought) {
    const max = Math.max(mood, action, thought);
    const min = Math.min(mood, action, thought);
    return max - min >= 4;
  }

  // --- データ永続化 ---
  function loadAllRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveAllRecords(records) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }

  function createEmptyRecord() {
    return {
      mood: 5,
      action: 5,
      thought: 5,
      sleep: null,
      steps: null,
      meds: {
        morning: false,
        evening: false,
        bedtime: false,
        prn: false
      },
      tags: [],
      memo: ''
    };
  }

  // --- アプリ状態 ---
  const state = {
    records: loadAllRecords(),
    activeView: 'record',
    selectedDate: getTodayKey(),
    form: createEmptyRecord(),
    trendRange: 7,
    trendBarMetric: 'sleep',
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(), // 0-indexed
    modalDate: null
  };

  // --- DOM参照 ---
  const el = {
    themeColorMeta: document.getElementById('themeColorMeta'),
    headerDateControls: document.getElementById('headerDateControls'),
    selectedDateBar: document.getElementById('selectedDateBar'),
    selectedDateLabel: document.getElementById('selectedDateLabel'),
    savedStatusBadge: document.getElementById('savedStatusBadge'),
    mixedLiveBadge: document.getElementById('mixedLiveBadge'),
    btnPrevDay: document.getElementById('btnPrevDay'),
    btnNextDay: document.getElementById('btnNextDay'),
    btnYesterday: document.getElementById('btnYesterday'),
    btnToday: document.getElementById('btnToday'),

    shortcutBanner: document.getElementById('shortcutBanner'),
    btnDismissShortcut: document.getElementById('btnDismissShortcut'),

    radarChart: document.getElementById('radarChart'),
    sliderMood: document.getElementById('sliderMood'),
    sliderAction: document.getElementById('sliderAction'),
    sliderThought: document.getElementById('sliderThought'),
    valMood: document.getElementById('valMood'),
    valAction: document.getElementById('valAction'),
    valThought: document.getElementById('valThought'),

    inputSleep: document.getElementById('inputSleep'),
    inputSteps: document.getElementById('inputSteps'),
    medToggles: Array.from(document.querySelectorAll('.med-toggle')),
    tagContainer: document.getElementById('tagContainer'),
    inputMemo: document.getElementById('inputMemo'),
    btnSaveRecord: document.getElementById('btnSaveRecord'),
    saveBtnLabel: document.getElementById('saveBtnLabel'),

    trendChart: document.getElementById('trendChart'),
    trendTooltip: document.getElementById('trendTooltip'),
    rangeButtons: Array.from(document.querySelectorAll('[data-range]')),
    barButtons: Array.from(document.querySelectorAll('[data-bar]')),

    btnPrevMonth: document.getElementById('btnPrevMonth'),
    btnNextMonth: document.getElementById('btnNextMonth'),
    calendarMonthLabel: document.getElementById('calendarMonthLabel'),
    calendarGrid: document.getElementById('calendarGrid'),
    historyList: document.getElementById('historyList'),

    themeButtons: Array.from(document.querySelectorAll('[data-theme]')),
    shortcutUrlSample: document.getElementById('shortcutUrlSample'),
    btnCopyShortcutUrl: document.getElementById('btnCopyShortcutUrl'),
    dataSummaryText: document.getElementById('dataSummaryText'),
    btnExportJson: document.getElementById('btnExportJson'),
    btnImportJson: document.getElementById('btnImportJson'),
    importFileInput: document.getElementById('importFileInput'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    btnClearAll: document.getElementById('btnClearAll'),

    navItems: Array.from(document.querySelectorAll('.nav-item')),
    views: {
      record: document.getElementById('view-record'),
      review: document.getElementById('view-review'),
      settings: document.getElementById('view-settings')
    },

    dayModal: document.getElementById('dayModal'),
    modalDateTitle: document.getElementById('modalDateTitle'),
    modalMixedBadge: document.getElementById('modalMixedBadge'),
    modalRadarChart: document.getElementById('modalRadarChart'),
    modalDetails: document.getElementById('modalDetails'),
    btnCloseModal: document.getElementById('btnCloseModal'),
    btnEditModalDate: document.getElementById('btnEditModalDate'),

    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove('is-hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('is-hidden');
    }, 2400);
  }

  // --- テーマ管理 ---
  function applyTheme(mode) {
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const effective = mode === 'auto' ? (prefersDark ? 'dark' : 'light') : mode;
    document.documentElement.setAttribute('data-theme', effective);
    el.themeColorMeta.setAttribute('content', effective === 'dark' ? '#101511' : '#f7f9f5');

    el.themeButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === mode);
    });
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'auto';
    applyTheme(saved);

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if ((localStorage.getItem(THEME_KEY) || 'auto') === 'auto') {
          applyTheme('auto');
        }
      });
    }
  }

  // --- 3軸レーダーチャート描画 ---
  function renderRadarChart(svgEl, mood, action, thought) {
    const cx = 160;
    const cy = 148;
    const maxR = 96;
    // 上: 気分 (-90deg), 右下: 行動 (30deg), 左下: 思考 (150deg)
    const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    const labels = [
      { name: '気分', val: mood, x: cx, y: 28, anchor: 'middle' },
      { name: '行動', val: action, x: cx + Math.cos(angles[1]) * maxR + 6, y: cy + Math.sin(angles[1]) * maxR + 24, anchor: 'middle' },
      { name: '思考', val: thought, x: cx + Math.cos(angles[2]) * maxR - 6, y: cy + Math.sin(angles[2]) * maxR + 24, anchor: 'middle' }
    ];

    const pointAt = (angle, value) => {
      const r = (value / 10) * maxR;
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    };

    const polygonPoints = (vals) =>
      vals.map((v, i) => pointAt(angles[i], v).map((n) => n.toFixed(1)).join(',')).join(' ');

    // グリッド（2, 4, 6, 8, 10）
    const gridLevels = [2, 4, 6, 8, 10];
    const gridPolygons = gridLevels
      .map((lvl) => {
        const pts = polygonPoints([lvl, lvl, lvl]);
        return `<polygon points="${pts}" fill="none" stroke="var(--radar-grid)" stroke-width="${lvl === 10 ? 1.4 : 1}" />`;
      })
      .join('');

    // 安定ゾーン（4〜6の帯：外周6から内周4をevenoddでくり抜く）
    const outer6 = angles.map((a) => pointAt(a, 6));
    const inner4 = angles.map((a) => pointAt(a, 4));
    const pathToD = (pts) =>
      pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
    const stableBandPath = `${pathToD(outer6)} ${pathToD(inner4)}`;

    // 軸線
    const axisLines = angles
      .map((a) => {
        const [x, y] = pointAt(a, 10);
        return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--radar-grid)" stroke-width="1" />`;
      })
      .join('');

    // 基準目盛りテキスト（4, 6, 10）
    const scaleMarks = [4, 6, 10]
      .map((v) => {
        const y = cy - (v / 10) * maxR;
        return `<text x="${cx + 5}" y="${(y + 3).toFixed(1)}" font-size="9.5" fill="var(--text-faint)">${v}</text>`;
      })
      .join('');

    // 現在値ポリゴン
    const currentVals = [mood, action, thought];
    const currentPts = polygonPoints(currentVals);
    const currentDots = currentVals
      .map((v, i) => {
        const [x, y] = pointAt(angles[i], v);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="var(--radar-line)" stroke="var(--surface)" stroke-width="2" />`;
      })
      .join('');

    // 軸ラベル
    const labelSvg = labels
      .map(
        (l) => `
        <text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" text-anchor="${l.anchor}" font-size="13" font-weight="700" fill="var(--text)">
          ${l.name} <tspan fill="var(--accent)">${l.val}</tspan>
        </text>`
      )
      .join('');

    svgEl.innerHTML = `
      ${gridPolygons}
      <path d="${stableBandPath}" fill="var(--radar-stable-fill)" fill-rule="evenodd" />
      <polygon points="${polygonPoints([6, 6, 6])}" fill="none" stroke="var(--radar-stable-stroke)" stroke-width="1" stroke-dasharray="3 2" />
      <polygon points="${polygonPoints([4, 4, 4])}" fill="none" stroke="var(--radar-stable-stroke)" stroke-width="1" stroke-dasharray="3 2" />
      ${axisLines}
      ${scaleMarks}
      <polygon points="${currentPts}" fill="var(--radar-fill)" stroke="var(--radar-line)" stroke-width="2.5" stroke-linejoin="round" />
      ${currentDots}
      ${labelSvg}
    `;
  }

  // --- 記録フォームの読み込み・反映 ---
  function renderPresetTags() {
    el.tagContainer.innerHTML = PRESET_TAGS.map(
      (tag) => `<button type="button" class="tag-chip" data-tag="${tag}" aria-pressed="false">${tag}</button>`
    ).join('');

    el.tagContainer.querySelectorAll('.tag-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        const idx = state.form.tags.indexOf(tag);
        if (idx >= 0) {
          state.form.tags.splice(idx, 1);
        } else {
          state.form.tags.push(tag);
        }
        syncTagButtons();
      });
    });
  }

  function syncTagButtons() {
    el.tagContainer.querySelectorAll('.tag-chip').forEach((btn) => {
      const selected = state.form.tags.includes(btn.dataset.tag);
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  function syncMedButtons() {
    el.medToggles.forEach((btn) => {
      const key = btn.dataset.med;
      const checked = Boolean(state.form.meds[key]);
      btn.classList.toggle('is-checked', checked);
      btn.setAttribute('aria-pressed', String(checked));
    });
  }

  function syncHeaderDate() {
    const today = getTodayKey();
    const yesterday = addDays(today, -1);

    el.selectedDateLabel.textContent = formatDisplayDate(state.selectedDate);
    el.btnToday.classList.toggle('is-active', state.selectedDate === today);
    el.btnYesterday.classList.toggle('is-active', state.selectedDate === yesterday);
    el.btnNextDay.disabled = state.selectedDate >= today;

    const hasSaved = Boolean(state.records[state.selectedDate]);
    el.savedStatusBadge.classList.toggle('is-hidden', !hasSaved);
    el.saveBtnLabel.textContent = hasSaved ? 'この日の記録を更新' : 'この日の記録を保存';
  }

  function updateLiveMixedBadge() {
    const mixed = isMixedState(state.form.mood, state.form.action, state.form.thought);
    el.mixedLiveBadge.classList.toggle('is-hidden', !mixed);
  }

  function syncFormToUI() {
    el.sliderMood.value = state.form.mood;
    el.sliderAction.value = state.form.action;
    el.sliderThought.value = state.form.thought;
    el.valMood.textContent = state.form.mood;
    el.valAction.textContent = state.form.action;
    el.valThought.textContent = state.form.thought;

    el.inputSleep.value = state.form.sleep !== null && state.form.sleep !== undefined ? state.form.sleep : '';
    el.inputSteps.value = state.form.steps !== null && state.form.steps !== undefined ? state.form.steps : '';
    el.inputMemo.value = state.form.memo || '';

    syncMedButtons();
    syncTagButtons();
    syncHeaderDate();
    updateLiveMixedBadge();
    renderRadarChart(el.radarChart, state.form.mood, state.form.action, state.form.thought);
  }

  function loadDateIntoForm(dateKey, overrides = null) {
    state.selectedDate = dateKey;
    const saved = state.records[dateKey];
    if (saved) {
      state.form = {
        mood: Number(saved.mood ?? 5),
        action: Number(saved.action ?? 5),
        thought: Number(saved.thought ?? 5),
        sleep: saved.sleep ?? null,
        steps: saved.steps ?? null,
        meds: {
          morning: Boolean(saved.meds?.morning),
          evening: Boolean(saved.meds?.evening),
          bedtime: Boolean(saved.meds?.bedtime),
          prn: Boolean(saved.meds?.prn)
        },
        tags: Array.isArray(saved.tags) ? [...saved.tags] : [],
        memo: saved.memo || ''
      };
    } else {
      state.form = createEmptyRecord();
    }

    if (overrides) {
      if (overrides.sleep !== null) state.form.sleep = overrides.sleep;
      if (overrides.steps !== null) state.form.steps = overrides.steps;
    }

    syncFormToUI();
  }

  function saveCurrentRecord() {
    const sleepRaw = el.inputSleep.value.trim();
    const stepsRaw = el.inputSteps.value.trim();

    const record = {
      mood: Number(state.form.mood),
      action: Number(state.form.action),
      thought: Number(state.form.thought),
      sleep: sleepRaw === '' ? null : Number(sleepRaw),
      steps: stepsRaw === '' ? null : Math.round(Number(stepsRaw)),
      meds: { ...state.form.meds },
      tags: [...state.form.tags],
      memo: el.inputMemo.value.trim()
    };

    state.records[state.selectedDate] = record;
    saveAllRecords(state.records);
    syncHeaderDate();
    updateDataSummary();

    const mixedNote = isMixedState(record.mood, record.action, record.thought)
      ? '（混合サインあり）'
      : '';
    showToast(`記録を保存しました${mixedNote}`);
  }

  // --- URLパラメータ連携（iOSショートカット） ---
  function applyUrlParamsOnBoot() {
    const params = new URLSearchParams(window.location.search);
    const sleepParam = params.get('sleep');
    const stepsParam = params.get('steps');
    const dateParam = params.get('date');

    let targetDate = getTodayKey();
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      targetDate = dateParam;
    }

    const parsedSleep =
      sleepParam !== null && sleepParam !== '' && !Number.isNaN(Number(sleepParam))
        ? Math.max(0, Math.min(24, Number(sleepParam)))
        : null;
    const parsedSteps =
      stepsParam !== null && stepsParam !== '' && !Number.isNaN(Number(stepsParam))
        ? Math.max(0, Math.round(Number(stepsParam)))
        : null;

    if (parsedSleep !== null || parsedSteps !== null) {
      loadDateIntoForm(targetDate, { sleep: parsedSleep, steps: parsedSteps });
      el.shortcutBanner.classList.remove('is-hidden');
    } else {
      loadDateIntoForm(targetDate);
    }
  }

  // --- 振り返り画面：推移グラフ ---
  function renderTrendChart() {
    const svg = el.trendChart;
    const days = state.trendRange;
    const metric = state.trendBarMetric;
    const today = getTodayKey();

    const dateList = [];
    for (let i = days - 1; i >= 0; i--) {
      dateList.push(addDays(today, -i));
    }

    const w = 340;
    const h = 200;
    const padL = 26;
    const padR = 32;
    const padT = 14;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const barW = Math.max(4, Math.min(18, (plotW / days) * 0.56));
    const innerPad = barW / 2 + 4;
    const innerW = Math.max(1, plotW - innerPad * 2);

    const xAt = (idx) =>
      days === 1 ? padL + plotW / 2 : padL + innerPad + (idx / (days - 1)) * innerW;
    const yMoodAt = (val) => padT + plotH - (val / 10) * plotH;

    // 棒グラフの最大値
    const maxBar =
      metric === 'sleep'
        ? Math.max(
            12,
            ...dateList.map((d) => Number(state.records[d]?.sleep || 0))
          )
        : Math.max(
            10000,
            ...dateList.map((d) => Number(state.records[d]?.steps || 0))
          );

    const yBarAt = (val) => padT + plotH - (Math.min(val, maxBar) / maxBar) * plotH;

    // 安定ゾーン（4〜6）
    const stableTop = yMoodAt(6);
    const stableBottom = yMoodAt(4);

    // 水平グリッド（0, 5, 10）
    const hGrid = [0, 5, 10]
      .map((v) => {
        const y = yMoodAt(v);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--radar-grid)" stroke-width="1" />
          <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-faint)">${v}</text>
        `;
      })
      .join('');

    // 右軸ラベル（睡眠 or 歩数）
    const rightTopLabel = metric === 'sleep' ? `${maxBar}h` : `${Math.round(maxBar / 1000)}k`;
    const rightMidLabel = metric === 'sleep' ? `${Math.round(maxBar / 2)}h` : `${Math.round(maxBar / 2000)}k`;
    const rightAxis = `
      <text x="${w - padR + 5}" y="${(padT + 4).toFixed(1)}" font-size="9" fill="var(--text-faint)">${rightTopLabel}</text>
      <text x="${w - padR + 5}" y="${(padT + plotH / 2 + 3).toFixed(1)}" font-size="9" fill="var(--text-faint)">${rightMidLabel}</text>
      <text x="${w - padR + 5}" y="${(padT + plotH + 3).toFixed(1)}" font-size="9" fill="var(--text-faint)">0</text>
    `;

    // 棒グラフ
    const bars = dateList
      .map((d, idx) => {
        const rec = state.records[d];
        const val = rec ? rec[metric] : null;
        if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
        const x = xAt(idx) - barW / 2;
        const y = yBarAt(Number(val));
        const bh = padT + plotH - y;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, bh).toFixed(1)}" rx="2" fill="var(--bar-fill)" />`;
      })
      .join('');

    // 折れ線パス生成（欠損日は線を切る）
    function buildLinePath(key) {
      let dStr = '';
      let penDown = false;
      dateList.forEach((dateKey, idx) => {
        const rec = state.records[dateKey];
        if (!rec || rec[key] === null || rec[key] === undefined) {
          penDown = false;
          return;
        }
        const x = xAt(idx).toFixed(1);
        const y = yMoodAt(Number(rec[key])).toFixed(1);
        dStr += `${penDown ? 'L' : 'M'}${x},${y} `;
        penDown = true;
      });
      return dStr.trim();
    }

    const lineSpecs = [
      { key: 'mood', color: 'var(--line-mood)' },
      { key: 'action', color: 'var(--line-action)' },
      { key: 'thought', color: 'var(--line-thought)' }
    ];

    const linesSvg = lineSpecs
      .map(({ key, color }) => {
        const dPath = buildLinePath(key);
        if (!dPath) return '';
        return `<path d="${dPath}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`;
      })
      .join('');

    // 7日表示のときはポイントドットも表示
    const dotsSvg =
      days <= 14
        ? lineSpecs
            .map(({ key, color }) =>
              dateList
                .map((dateKey, idx) => {
                  const rec = state.records[dateKey];
                  if (!rec) return '';
                  return `<circle cx="${xAt(idx).toFixed(1)}" cy="${yMoodAt(Number(rec[key])).toFixed(1)}" r="2.8" fill="${color}" />`;
                })
                .join('')
            )
            .join('')
        : '';

    // X軸ラベル
    const step = days === 7 ? 1 : 6;
    const xLabels = dateList
      .map((dateKey, idx) => {
        if (idx % step !== 0 && idx !== days - 1) return '';
        const dt = parseDateKey(dateKey);
        const label = `${dt.getMonth() + 1}/${dt.getDate()}`;
        return `<text x="${xAt(idx).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="var(--text-faint)">${label}</text>`;
      })
      .join('');

    // タップ判定用の透明ヒット領域
    const hitW = plotW / days;
    const hitAreas = dateList
      .map((dateKey, idx) => {
        const x = xAt(idx) - hitW / 2;
        return `<rect class="trend-hit" data-date="${dateKey}" x="${x.toFixed(1)}" y="${padT}" width="${hitW.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer" />`;
      })
      .join('');

    svg.innerHTML = `
      <rect x="${padL}" y="${stableTop.toFixed(1)}" width="${plotW}" height="${(stableBottom - stableTop).toFixed(1)}" fill="var(--radar-stable-fill)" />
      ${hGrid}
      ${rightAxis}
      ${bars}
      ${linesSvg}
      ${dotsSvg}
      ${xLabels}
      ${hitAreas}
    `;

    el.trendTooltip.classList.add('is-hidden');

    svg.querySelectorAll('.trend-hit').forEach((rect) => {
      rect.addEventListener('click', () => {
        const dKey = rect.dataset.date;
        const rec = state.records[dKey];
        if (!rec) {
          el.trendTooltip.textContent = `${formatDisplayDate(dKey)}：記録なし`;
        } else {
          const sleepTxt = rec.sleep !== null && rec.sleep !== undefined ? `睡眠 ${rec.sleep}h` : '睡眠 -';
          const stepsTxt = rec.steps !== null && rec.steps !== undefined ? `歩数 ${rec.steps.toLocaleString()}` : '歩数 -';
          const mixedTxt = isMixedState(rec.mood, rec.action, rec.thought) ? ' / 混合サイン' : '';
          el.trendTooltip.textContent =
            `${formatDisplayDate(dKey)}｜気分 ${rec.mood}・行動 ${rec.action}・思考 ${rec.thought}｜${sleepTxt}・${stepsTxt}${mixedTxt}`;
        }
        el.trendTooltip.classList.remove('is-hidden');
      });
    });
  }

  // --- 振り返り画面：カレンダー ---
  function renderCalendar() {
    const year = state.calendarYear;
    const month = state.calendarMonth;
    const todayKey = getTodayKey();

    el.calendarMonthLabel.textContent = `${year}年${month + 1}月`;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push('<div class="cal-cell is-empty" aria-hidden="true"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rec = state.records[dateKey];
      const isToday = dateKey === todayKey;

      let dotsHtml = '';
      if (rec) {
        const avg = (Number(rec.mood) + Number(rec.action) + Number(rec.thought)) / 3;
        const levelClass = avg < 4 ? 'level-low' : avg > 6 ? 'level-high' : 'level-stable';
        const mixed = isMixedState(rec.mood, rec.action, rec.thought);
        dotsHtml = `
          <span class="cal-dot ${levelClass}"></span>
          ${mixed ? '<span class="mixed-dot" title="混合サイン"></span>' : ''}
        `;
      }

      cells.push(`
        <button type="button" class="cal-cell ${rec ? 'has-record' : ''} ${isToday ? 'is-today' : ''}" data-date="${dateKey}">
          <span class="cal-day-num">${day}</span>
          <span class="cal-dots">${dotsHtml}</span>
        </button>
      `);
    }

    el.calendarGrid.innerHTML = cells.join('');

    el.calendarGrid.querySelectorAll('.cal-cell[data-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dKey = btn.dataset.date;
        if (state.records[dKey]) {
          openDayModal(dKey);
        } else {
          // 未記録の日をタップした場合は直接記録画面へ
          if (dKey <= getTodayKey()) {
            loadDateIntoForm(dKey);
            switchView('record');
            showToast(`${formatDisplayDate(dKey)}の記録を作成します`);
          }
        }
      });
    });
  }

  // --- 振り返り画面：履歴リスト ---
  function renderHistoryList() {
    const keys = Object.keys(state.records).sort((a, b) => b.localeCompare(a)).slice(0, 15);
    if (keys.length === 0) {
      el.historyList.innerHTML = '<div class="empty-state">まだ記録がありません。「記録」タブから今日の状態を保存してみてください。</div>';
      return;
    }

    el.historyList.innerHTML = keys
      .map((dateKey) => {
        const rec = state.records[dateKey];
        const mixed = isMixedState(rec.mood, rec.action, rec.thought);
        const sleepTxt = rec.sleep !== null && rec.sleep !== undefined ? ` / 睡眠${rec.sleep}h` : '';
        const tagsTxt = rec.tags && rec.tags.length > 0 ? rec.tags.map((t) => `#${t}`).join(' ') : '';
        const memoLine = [tagsTxt, rec.memo].filter(Boolean).join('  ');

        return `
          <button type="button" class="history-item" data-date="${dateKey}">
            <div class="history-top">
              <span class="history-date">${formatDisplayDate(dateKey)}</span>
              ${mixed ? '<span class="mixed-badge">混合サイン</span>' : ''}
            </div>
            <div class="history-scores">気分 ${rec.mood} ・ 行動 ${rec.action} ・ 思考 ${rec.thought}${sleepTxt}</div>
            ${memoLine ? `<div class="history-memo">${escapeHtml(memoLine)}</div>` : ''}
          </button>
        `;
      })
      .join('');

    el.historyList.querySelectorAll('.history-item').forEach((btn) => {
      btn.addEventListener('click', () => openDayModal(btn.dataset.date));
    });
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- 日別詳細モーダル ---
  function openDayModal(dateKey) {
    const rec = state.records[dateKey];
    if (!rec) return;

    state.modalDate = dateKey;
    el.modalDateTitle.textContent = formatDisplayDate(dateKey);
    const mixed = isMixedState(rec.mood, rec.action, rec.thought);
    el.modalMixedBadge.classList.toggle('is-hidden', !mixed);

    renderRadarChart(el.modalRadarChart, Number(rec.mood), Number(rec.action), Number(rec.thought));

    const takenMeds = Object.keys(MED_LABELS)
      .filter((k) => rec.meds && rec.meds[k])
      .map((k) => MED_LABELS[k]);

    const rows = [
      { label: '睡眠時間', val: rec.sleep !== null && rec.sleep !== undefined ? `${rec.sleep} 時間` : '未入力' },
      { label: '歩数', val: rec.steps !== null && rec.steps !== undefined ? `${Number(rec.steps).toLocaleString()} 歩` : '未入力' },
      { label: '服薬', val: takenMeds.length > 0 ? takenMeds.join('・') : 'なし' }
    ];

    let html = rows
      .map(
        (r) => `
        <div class="detail-row">
          <span class="detail-label">${r.label}</span>
          <span class="detail-val">${r.val}</span>
        </div>`
      )
      .join('');

    if (rec.tags && rec.tags.length > 0) {
      html += `<div class="detail-tags">${rec.tags
        .map((t) => `<span class="tag-chip is-selected">${escapeHtml(t)}</span>`)
        .join('')}</div>`;
    }

    if (rec.memo) {
      html += `<div class="detail-memo">${escapeHtml(rec.memo)}</div>`;
    }

    el.modalDetails.innerHTML = html;
    el.dayModal.classList.remove('is-hidden');
  }

  function closeDayModal() {
    el.dayModal.classList.add('is-hidden');
    state.modalDate = null;
  }

  // --- 設定画面 ---
  function renderShortcutGuide() {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    el.shortcutUrlSample.textContent = `${baseUrl}?sleep=6.5&steps=4200`;
  }

  function updateDataSummary() {
    const count = Object.keys(state.records).length;
    el.dataSummaryText.textContent = `現在の保存件数：${count} 日分`;
  }

  function exportJson() {
    const dataStr = JSON.stringify(state.records, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `namilog-backup-${getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('JSONファイルを書き出しました');
  }

  function importJsonFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('invalid');
        }
        const validKeys = Object.keys(parsed).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
        if (validKeys.length === 0) {
          showToast('有効な記録データが見つかりませんでした');
          return;
        }
        const merged = { ...state.records };
        validKeys.forEach((k) => {
          const item = parsed[k];
          if (item && typeof item === 'object') {
            merged[k] = {
              mood: Number(item.mood ?? 5),
              action: Number(item.action ?? 5),
              thought: Number(item.thought ?? 5),
              sleep: item.sleep ?? null,
              steps: item.steps ?? null,
              meds: {
                morning: Boolean(item.meds?.morning),
                evening: Boolean(item.meds?.evening),
                bedtime: Boolean(item.meds?.bedtime),
                prn: Boolean(item.meds?.prn)
              },
              tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
              memo: typeof item.memo === 'string' ? item.memo : ''
            };
          }
        });
        state.records = merged;
        saveAllRecords(state.records);
        loadDateIntoForm(state.selectedDate);
        updateDataSummary();
        renderReviewView();
        showToast(`${validKeys.length}日分のデータを復元しました`);
      } catch {
        showToast('JSONファイルの読み込みに失敗しました');
      }
    };
    reader.readAsText(file);
  }

  function loadSampleData() {
    const today = getTodayKey();
    const samples = [
      { offset: -13, mood: 5, action: 5, thought: 5, sleep: 7.0, steps: 5400, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '落ち着いた一日' },
      { offset: -12, mood: 5, action: 6, thought: 5, sleep: 6.5, steps: 6200, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '' },
      { offset: -11, mood: 4, action: 4, thought: 4, sleep: 8.0, steps: 3100, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '少しだるい' },
      { offset: -10, mood: 3, action: 2, thought: 3, sleep: 9.5, steps: 1200, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: ['お風呂に入れない', '過眠'], memo: '午前中は起き上がれず' },
      { offset: -9, mood: 2, action: 2, thought: 3, sleep: 10.0, steps: 900, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: ['人に会えない'], memo: '静かに休んだ' },
      { offset: -8, mood: 3, action: 3, thought: 4, sleep: 8.5, steps: 2400, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '夕方少し散歩できた' },
      { offset: -7, mood: 4, action: 5, thought: 5, sleep: 7.5, steps: 4800, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '少しずつ回復' },
      { offset: -6, mood: 5, action: 5, thought: 6, sleep: 7.0, steps: 5900, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '' },
      { offset: -5, mood: 6, action: 7, thought: 7, sleep: 5.5, steps: 8400, meds: { morning: true, evening: true, bedtime: false, prn: false }, tags: ['早朝覚醒'], memo: '朝から予定を詰め込んだ' },
      { offset: -4, mood: 7, action: 8, thought: 8, sleep: 4.5, steps: 11200, meds: { morning: true, evening: true, bedtime: false, prn: false }, tags: ['散財', '寝なくても平気'], memo: 'ネットショッピングしてしまった' },
      { offset: -3, mood: 3, action: 8, thought: 8, sleep: 4.0, steps: 9500, meds: { morning: true, evening: true, bedtime: true, prn: true }, tags: ['イライラ', '寝なくても平気'], memo: '頭が冴えて落ち着かないのに気分がつらい' },
      { offset: -2, mood: 4, action: 6, thought: 7, sleep: 6.0, steps: 6100, meds: { morning: true, evening: true, bedtime: true, prn: true }, tags: ['イライラ'], memo: '頓服で少し落ち着いた' },
      { offset: -1, mood: 5, action: 5, thought: 6, sleep: 7.0, steps: 4900, meds: { morning: true, evening: true, bedtime: true, prn: false }, tags: [], memo: '深呼吸して早めに就寝' }
    ];

    samples.forEach((s) => {
      const key = addDays(today, s.offset);
      if (!state.records[key]) {
        const { offset, ...record } = s;
        state.records[key] = record;
      }
    });

    saveAllRecords(state.records);
    loadDateIntoForm(state.selectedDate);
    updateDataSummary();
    renderReviewView();
    showToast('デモ用データを追加しました');
  }

  // --- 画面切り替え ---
  function renderReviewView() {
    renderTrendChart();
    renderCalendar();
    renderHistoryList();
  }

  function switchView(viewName) {
    state.activeView = viewName;
    Object.entries(el.views).forEach(([key, section]) => {
      section.classList.toggle('is-active', key === viewName);
    });
    el.navItems.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });

    const isRecord = viewName === 'record';
    el.headerDateControls.classList.toggle('is-hidden', !isRecord);
    el.selectedDateBar.classList.toggle('is-hidden', !isRecord);

    if (viewName === 'review') {
      renderReviewView();
    } else if (viewName === 'settings') {
      renderShortcutGuide();
      updateDataSummary();
    }
  }

  // --- イベント登録 ---
  function bindEvents() {
    // 日付切り替え
    el.btnToday.addEventListener('click', () => loadDateIntoForm(getTodayKey()));
    el.btnYesterday.addEventListener('click', () => loadDateIntoForm(addDays(getTodayKey(), -1)));
    el.btnPrevDay.addEventListener('click', () => loadDateIntoForm(addDays(state.selectedDate, -1)));
    el.btnNextDay.addEventListener('click', () => {
      const next = addDays(state.selectedDate, 1);
      if (next <= getTodayKey()) {
        loadDateIntoForm(next);
      }
    });

    el.btnDismissShortcut.addEventListener('click', () => {
      el.shortcutBanner.classList.add('is-hidden');
    });

    // 3軸スライダー
    const bindSlider = (sliderEl, valEl, key) => {
      sliderEl.addEventListener('input', () => {
        const num = Number(sliderEl.value);
        state.form[key] = num;
        valEl.textContent = num;
        updateLiveMixedBadge();
        renderRadarChart(el.radarChart, state.form.mood, state.form.action, state.form.thought);
      });
    };
    bindSlider(el.sliderMood, el.valMood, 'mood');
    bindSlider(el.sliderAction, el.valAction, 'action');
    bindSlider(el.sliderThought, el.valThought, 'thought');

    // 服薬トグル
    el.medToggles.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.med;
        state.form.meds[key] = !state.form.meds[key];
        syncMedButtons();
      });
    });

    // 保存
    el.btnSaveRecord.addEventListener('click', saveCurrentRecord);

    // 推移グラフ切替
    el.rangeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.trendRange = Number(btn.dataset.range);
        el.rangeButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        renderTrendChart();
      });
    });

    el.barButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.trendBarMetric = btn.dataset.bar;
        el.barButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        renderTrendChart();
      });
    });

    // カレンダー月移動
    el.btnPrevMonth.addEventListener('click', () => {
      state.calendarMonth -= 1;
      if (state.calendarMonth < 0) {
        state.calendarMonth = 11;
        state.calendarYear -= 1;
      }
      renderCalendar();
    });

    el.btnNextMonth.addEventListener('click', () => {
      state.calendarMonth += 1;
      if (state.calendarMonth > 11) {
        state.calendarMonth = 0;
        state.calendarYear += 1;
      }
      renderCalendar();
    });

    // ナビゲーション
    el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // モーダル
    el.btnCloseModal.addEventListener('click', closeDayModal);
    el.dayModal.addEventListener('click', (e) => {
      if (e.target === el.dayModal) closeDayModal();
    });
    el.btnEditModalDate.addEventListener('click', () => {
      if (!state.modalDate) return;
      const dKey = state.modalDate;
      closeDayModal();
      loadDateIntoForm(dKey);
      switchView('record');
    });

    // テーマ
    el.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.theme;
        localStorage.setItem(THEME_KEY, mode);
        applyTheme(mode);
      });
    });

    // URLコピー
    el.btnCopyShortcutUrl.addEventListener('click', async () => {
      const text = el.shortcutUrlSample.textContent;
      try {
        await navigator.clipboard.writeText(text);
        showToast('URLテンプレートをコピーしました');
      } catch {
        showToast('コピーに失敗しました。手動で選択してください');
      }
    });

    // エクスポート・インポート
    el.btnExportJson.addEventListener('click', exportJson);
    el.btnImportJson.addEventListener('click', () => {
      el.importFileInput.value = '';
      el.importFileInput.click();
    });
    el.importFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) importJsonFile(file);
    });

    // デモデータ・全削除
    el.btnLoadSample.addEventListener('click', loadSampleData);
    el.btnClearAll.addEventListener('click', () => {
      if (Object.keys(state.records).length === 0) {
        showToast('削除するデータがありません');
        return;
      }
      if (window.confirm('保存されているすべての記録を削除しますか？この操作は元に戻せません。')) {
        state.records = {};
        saveAllRecords(state.records);
        loadDateIntoForm(state.selectedDate);
        updateDataSummary();
        renderReviewView();
        showToast('すべての記録を削除しました');
      }
    });
  }

  // --- Service Worker 登録 ---
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // ローカルfile://起動時などは静かにスキップ
      });
    }
  }

  // --- 初期化 ---
  function init() {
    initTheme();
    renderPresetTags();
    bindEvents();
    applyUrlParamsOnBoot();
    renderShortcutGuide();
    updateDataSummary();
    registerServiceWorker();
  }

  init();
})();
