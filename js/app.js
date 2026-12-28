(function () {
  window.Arcade = window.Arcade || {};

  const GAME_ORDER = [
    'snake', 'breakout', 'game2048', 'rhythm', 'dodge',
    'tetris', 'minesweeper', 'survivor', 'flappy', 'aimrush',
    'pong', 'invaders', 'memory', 'reversi', 'clicker',
    'stack', 'runner', 'gomoku', 'cardmatch', 'whack'
  ];

  const CATEGORIES = [
    { id: 'all', label: '전체', match: function () { return true; } },
    { id: 'arcade', label: '아케이드 · 런', match: function (g) { return ['snake', 'breakout', 'flappy', 'pong', 'stack', 'runner'].indexOf(g.meta.id) !== -1; } },
    { id: 'action', label: '액션 · 슈팅', match: function (g) { return ['dodge', 'survivor', 'invaders', 'whack'].indexOf(g.meta.id) !== -1; } },
    { id: 'puzzle', label: '퍼즐 · 보드', match: function (g) { return ['game2048', 'tetris', 'minesweeper', 'memory', 'reversi', 'gomoku', 'cardmatch'].indexOf(g.meta.id) !== -1; } },
    { id: 'speed', label: '리듬 · 타이쿤', match: function (g) { return ['rhythm', 'aimrush', 'clicker'].indexOf(g.meta.id) !== -1; } }
  ];

  let activeCategory = 'all';

  const el = {
    brandLogo: document.getElementById('brand-logo'),
    btnBackHub: document.getElementById('btn-back-hub'),
    activeGameBadge: document.getElementById('active-game-badge'),
    activeGameTitle: document.getElementById('active-game-title'),
    headerCoins: document.getElementById('header-coins'),
    headerBadgeCount: document.getElementById('header-badge-count'),
    btnPlatform: document.getElementById('btn-platform'),
    platformIcon: document.getElementById('platform-icon'),
    platformLabel: document.getElementById('platform-label'),
    platformModal: document.getElementById('platform-modal'),
    btnChoosePc: document.getElementById('btn-choose-pc'),
    btnChooseMobile: document.getElementById('btn-choose-mobile'),
    recPc: document.getElementById('rec-pc'),
    recMobile: document.getElementById('rec-mobile'),
    btnBadges: document.getElementById('btn-badges'),
    btnSound: document.getElementById('btn-sound'),
    soundIcon: document.getElementById('sound-icon'),

    hubView: document.getElementById('hub-view'),
    heroRank: document.getElementById('hero-rank'),
    heroPlays: document.getElementById('hero-plays'),
    heroBadges: document.getElementById('hero-badges'),
    btnRandomGame: document.getElementById('btn-random-game'),
    categoryFilters: document.getElementById('category-filters'),
    gameGrid: document.getElementById('game-grid'),

    playView: document.getElementById('play-view'),
    hudScore: document.getElementById('hud-score'),
    hudBest: document.getElementById('hud-best'),
    hudExtraWrap: document.getElementById('hud-extra-wrap'),
    hudExtraLabel: document.getElementById('hud-extra-label'),
    hudExtraVal: document.getElementById('hud-extra-val'),
    hudExtra2Wrap: document.getElementById('hud-extra2-wrap'),
    hudExtra2Label: document.getElementById('hud-extra2-label'),
    hudExtra2Val: document.getElementById('hud-extra2-val'),
    btnSetup: document.getElementById('btn-setup'),
    btnGuide: document.getElementById('btn-guide'),
    btnPause: document.getElementById('btn-pause'),
    pauseIcon: document.getElementById('pause-icon'),
    pauseLabel: document.getElementById('pause-label'),
    btnRestart: document.getElementById('btn-restart'),
    gameStage: document.getElementById('game-stage'),
    controlsBar: document.getElementById('controls-bar'),

    quickGuideOverlay: document.getElementById('quick-guide-overlay'),
    qgEmblem: document.getElementById('qg-emblem'),
    qgTitle: document.getElementById('qg-title'),
    qgGoal: document.getElementById('qg-goal'),
    qgControls: document.getElementById('qg-controls'),
    qgTip: document.getElementById('qg-tip'),
    qgSkipCheck: document.getElementById('qg-skip-check'),
    btnQgDetail: document.getElementById('btn-qg-detail'),
    btnQgPlay: document.getElementById('btn-qg-play'),

    pauseOverlay: document.getElementById('pause-overlay'),
    btnResumeOverlay: document.getElementById('btn-resume-overlay'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnHubPause: document.getElementById('btn-hub-pause'),

    gameoverOverlay: document.getElementById('gameover-overlay'),
    goTag: document.getElementById('go-tag'),
    goTitle: document.getElementById('go-title'),
    goSubtitle: document.getElementById('go-subtitle'),
    goNewBest: document.getElementById('go-new-best'),
    goScore: document.getElementById('go-score'),
    goBest: document.getElementById('go-best'),
    goCoins: document.getElementById('go-coins'),
    goExtraStats: document.getElementById('go-extra-stats'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnGoSetup: document.getElementById('btn-go-setup'),
    btnGoHub: document.getElementById('btn-go-hub'),

    badgesModal: document.getElementById('badges-modal'),
    btnCloseBadges: document.getElementById('btn-close-badges'),
    btnCloseBadgesBottom: document.getElementById('btn-close-badges-bottom'),
    btnResetData: document.getElementById('btn-reset-data'),
    badgesSummary: document.getElementById('badges-summary'),
    badgesList: document.getElementById('badges-list'),
    setupModal: document.getElementById('setup-modal'),
    setupModalCard: document.querySelector('.setup-modal-card'),
    setupModalEmblem: document.getElementById('setup-modal-emblem'),
    setupModalTitle: document.getElementById('setup-modal-title'),
    setupModalSub: document.getElementById('setup-modal-sub'),
    setupGoalText: document.getElementById('setup-goal-text'),
    setupBestVal: document.getElementById('setup-best-val'),
    setupOptions: document.getElementById('setup-options'),
    btnCloseSetup: document.getElementById('btn-close-setup'),
    btnSetupGuide: document.getElementById('btn-setup-guide'),
    btnSetupCancel: document.getElementById('btn-setup-cancel'),
    btnSetupStart: document.getElementById('btn-setup-start'),
    guideModal: document.getElementById('guide-modal'),
    guideModalEmblem: document.getElementById('guide-modal-emblem'),
    guideModalTitle: document.getElementById('guide-modal-title'),
    guideModalSub: document.getElementById('guide-modal-sub'),
    guideBody: document.getElementById('guide-body'),
    btnCloseGuide: document.getElementById('btn-close-guide'),
    btnGuideAction: document.getElementById('btn-guide-action'),
    toastContainer: document.getElementById('toast-container')
  };

  let activeGameId = null;
  let activeController = null;
  let activeConfig = null;
  let isGameOverShown = false;
  let isQuickGuideOpen = false;
  let guideModalGameId = null;
  let autoPausedByGuide = false;
  let setupModalGameId = null;
  let setupDraftConfig = null;
  let autoPausedBySetup = false;
  let autoPausedByPlatform = false;
  let currentPlatform = 'pc';
  const savedConfigs = Object.create(null);
  const hubCardCache = new Map();
  let hubCardsBuilt = false;

  function detectRecommendedPlatform() {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const touchCapable = (navigator && navigator.maxTouchPoints > 0) && window.innerWidth <= 920;
    return (coarse || touchCapable) ? 'mobile' : 'pc';
  }

  window.Arcade.getPlatform = function () { return currentPlatform; };
  window.Arcade.isMobileMode = function () { return currentPlatform === 'mobile'; };
  window.Arcade.isQuickGuideOpen = function () { return isQuickGuideOpen; };

  function applyPlatformUI(mode) {
    currentPlatform = mode === 'mobile' ? 'mobile' : 'pc';
    document.body.classList.toggle('mode-mobile', currentPlatform === 'mobile');
    document.body.classList.toggle('mode-pc', currentPlatform === 'pc');
    el.platformIcon.textContent = currentPlatform === 'mobile' ? '📱' : '💻';
    el.platformLabel.textContent = currentPlatform === 'mobile' ? '모바일' : 'PC';
    el.btnChoosePc.classList.toggle('selected', currentPlatform === 'pc');
    el.btnChooseMobile.classList.toggle('selected', currentPlatform === 'mobile');
  }

  function openPlatformModal(isFirstVisit) {
    const rec = detectRecommendedPlatform();
    el.recPc.classList.toggle('hidden', rec !== 'pc');
    el.recMobile.classList.toggle('hidden', rec !== 'mobile');
    el.btnChoosePc.classList.toggle('is-recommended', rec === 'pc');
    el.btnChooseMobile.classList.toggle('is-recommended', rec === 'mobile');

    autoPausedByPlatform = false;
    if (!isFirstVisit && activeGameId && activeController && !isGameOverShown && !activeController.isPaused()) {
      activeController.togglePause();
      if (activeController.isPaused()) autoPausedByPlatform = true;
    }
    el.platformModal.dataset.firstVisit = isFirstVisit ? '1' : '0';
    el.platformModal.classList.remove('hidden');
  }

  function closePlatformModal(resumeIfAutoPaused) {
    el.platformModal.classList.add('hidden');
    blurActive();
    const shouldResume = resumeIfAutoPaused !== false && autoPausedByPlatform;
    autoPausedByPlatform = false;
    if (shouldResume && activeController && activeController.isPaused() && !isGameOverShown) {
      activeController.togglePause();
    }
  }

  function selectPlatform(mode) {
    const changed = mode !== currentPlatform;
    const wasAutoPaused = autoPausedByPlatform;
    Arcade.Storage.setPlatform(mode);
    applyPlatformUI(mode);
    closePlatformModal(false);
    Arcade.Audio.unlock();
    Arcade.Audio.playClick();
    showToast(mode === 'mobile' ? '📱 모바일 터치 모드로 전환되었습니다!' : '💻 PC 키보드·마우스 모드로 전환되었습니다!', 'info');

    // If switched while playing a game, remount cleanly with new platform controls!
    if (activeGameId && changed) {
      delete savedConfigs[activeGameId];
      launchGame(activeGameId);
    } else if (activeGameId && wasAutoPaused) {
      if (activeController && activeController.isPaused() && !isGameOverShown) {
        activeController.togglePause();
      }
    }
  }

  const numFormatter = typeof Intl !== 'undefined' && Intl.NumberFormat
    ? new Intl.NumberFormat('ko-KR')
    : null;

  function formatNum(n) {
    const val = Math.floor(Number(n || 0));
    return numFormatter ? numFormatter.format(val) : String(val);
  }

  function setThemeAccent(accent, rgb) {
    document.documentElement.style.setProperty('--accent', accent || '#38bdf8');
    document.documentElement.style.setProperty('--accent-rgb', rgb || '56, 189, 248');
  }

  function showToast(message, tone) {
    const t = document.createElement('div');
    t.className = 'toast' + (tone === 'info' ? ' toast-info' : '');
    t.textContent = message;
    el.toastContainer.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      t.style.opacity = '0';
      t.style.transform = 'translateY(8px)';
      setTimeout(function () {
        t.remove();
      }, 320);
    }, 3200);
  }

  function syncSoundUI() {
    const muted = Arcade.Storage.getMuted();
    Arcade.Audio.setMuted(muted);
    el.soundIcon.textContent = muted ? '🔇' : '🔊';
    el.btnSound.title = muted ? '사운드 켜기 (M)' : '사운드 끄기 (M)';
  }

  function toggleSound() {
    const next = !Arcade.Storage.getMuted();
    Arcade.Storage.setMuted(next);
    syncSoundUI();
    if (!next) {
      Arcade.Audio.unlock();
      Arcade.Audio.playClick();
    }
    showToast(next ? '🔇 사운드 음소거' : '🔊 사운드 켜짐', 'info');
  }

  function updateGlobalStatsUI() {
    const st = Arcade.Storage.getState();
    const totalBadges = Arcade.Storage.getBadgeDefs().length;
    el.headerCoins.textContent = formatNum(st.totalCoins);
    el.headerBadgeCount.textContent = st.badges.length + '/' + totalBadges;
    el.heroRank.textContent = Arcade.Storage.getRank();
    el.heroPlays.textContent = formatNum(Arcade.Storage.getTotalPlays()) + '회';
    el.heroBadges.textContent = st.badges.length + ' / ' + totalBadges;
  }

  function renderCategoryFilters() {
    el.categoryFilters.innerHTML = '';
    CATEGORIES.forEach(function (cat) {
      const count = GAME_ORDER.filter(function (id) {
        const g = Arcade.Games[id];
        return g && cat.match(g);
      }).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-pill' + (activeCategory === cat.id ? ' active' : '');
      btn.textContent = cat.label + ' (' + count + ')';
      btn.addEventListener('click', function () {
        activeCategory = cat.id;
        Arcade.Audio.playClick();
        renderCategoryFilters();
        renderHubCards();
      });
      el.categoryFilters.appendChild(btn);
    });
  }

  function ensureHubCardsBuilt() {
    if (hubCardsBuilt) return;
    hubCardsBuilt = true;
    const frag = document.createDocumentFragment();

    GAME_ORDER.forEach(function (id, index) {
      const game = Arcade.Games[id];
      if (!game) return;
      const m = game.meta;
      const best = Arcade.Storage.getBest(id);
      const keyLabel = index < 9 ? String(index + 1) : index === 9 ? '0' : '#' + (index + 1);

      const card = document.createElement('div');
      card.className = 'game-card';
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.style.setProperty('--card-accent', m.accent);
      card.style.setProperty('--card-accent-rgb', m.accentRgb);
      card.innerHTML =
        '<div class="card-top">' +
          '<div class="card-emblem">' + m.iconSvg + '</div>' +
          '<div class="card-tags">' +
            '<span class="card-key">' + keyLabel + '</span>' +
            '<span class="card-tag">' + m.tag + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="card-body">' +
          '<h3 class="card-title">' + m.title + '</h3>' +
          '<div class="card-subtitle">' + m.subtitle + '</div>' +
          '<p class="card-desc">' + m.description + '</p>' +
        '</div>' +
        '<div class="card-footer">' +
          '<div class="card-best">' +
            '<span class="card-best-label">BEST SCORE</span>' +
            '<span class="card-best-val tabular">' + formatNum(best) + '</span>' +
          '</div>' +
          '<div class="card-footer-actions">' +
            '<button class="card-help-btn" type="button" title="' + m.title + ' 게임 방법 보기" aria-label="' + m.title + ' 게임 방법">?</button>' +
            '<span class="card-play-pill">▶ PLAY</span>' +
          '</div>' +
        '</div>';

      const helpBtn = card.querySelector('.card-help-btn');
      helpBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        Arcade.Audio.unlock();
        openGuideModal(id);
      });

      card.addEventListener('click', function () {
        Arcade.Audio.unlock();
        openSetupModal(id);
      });

      card.addEventListener('keydown', function (ev) {
        if (ev.code === 'Enter' || ev.code === 'Space') {
          ev.preventDefault();
          Arcade.Audio.unlock();
          openSetupModal(id);
        }
      });

      hubCardCache.set(id, {
        card: card,
        bestEl: card.querySelector('.card-best-val'),
        lastBest: best
      });
      frag.appendChild(card);
    });

    el.gameGrid.innerHTML = '';
    el.gameGrid.appendChild(frag);
  }

  function renderHubCards() {
    ensureHubCardsBuilt();
    const catDef = CATEGORIES.find(function (c) { return c.id === activeCategory; }) || CATEGORIES[0];
    GAME_ORDER.forEach(function (id) {
      const game = Arcade.Games[id];
      const entry = hubCardCache.get(id);
      if (!game || !entry) return;
      const visible = catDef.match(game);
      entry.card.classList.toggle('hidden', !visible);
      const best = Arcade.Storage.getBest(id);
      if (best !== entry.lastBest) {
        entry.lastBest = best;
        entry.bestEl.textContent = formatNum(best);
      }
    });
  }

  function renderSetupOptions() {
    const schema = Arcade.Configs.getSchema(setupModalGameId);
    el.setupOptions.innerHTML = schema.options
      .map(function (opt) {
        const currentVal = setupDraftConfig[opt.key];
        const choicesHtml = opt.choices
          .map(function (ch) {
            const selected = String(currentVal) === String(ch.value);
            return (
              '<button type="button" class="setup-choice' + (selected ? ' selected' : '') +
              '" data-opt-key="' + opt.key + '" data-opt-val="' + ch.value + '">' +
                '<span class="setup-choice-label">' + ch.label + '</span>' +
                (ch.sub ? '<span class="setup-choice-sub">' + ch.sub + '</span>' : '') +
              '</button>'
            );
          })
          .join('');
        return (
          '<div class="setup-group">' +
            '<div class="setup-group-label">' + opt.label + '</div>' +
            '<div class="setup-choices">' + choicesHtml + '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function openSetupModal(gameId) {
    const game = Arcade.Games[gameId];
    if (!game) return;
    Arcade.Audio.playClick();
    setupModalGameId = gameId;
    setupDraftConfig = Arcade.Configs.merge(gameId, savedConfigs[gameId]);

    autoPausedBySetup = false;
    if (activeGameId === gameId && activeController && !isGameOverShown && !activeController.isPaused()) {
      activeController.togglePause();
      if (activeController.isPaused()) autoPausedBySetup = true;
    }

    const m = game.meta;
    const guide = Arcade.Guides && Arcade.Guides[gameId];
    el.setupModalCard.style.setProperty('--setup-accent', m.accent);
    el.setupModalCard.style.setProperty('--setup-accent-rgb', m.accentRgb);
    el.setupModalEmblem.innerHTML = m.iconSvg;
    el.setupModalEmblem.style.setProperty('--card-accent', m.accent);
    el.setupModalEmblem.style.setProperty('--card-accent-rgb', m.accentRgb);
    el.setupModalTitle.textContent = m.title + ' — 게임 설정';
    el.setupModalSub.textContent = m.subtitle + ' · ' + m.tag;
    el.setupGoalText.textContent = guide ? guide.goal : m.description;
    el.setupBestVal.textContent = formatNum(Arcade.Storage.getBest(gameId));
    el.btnSetupStart.textContent = activeGameId === gameId ? '▶ 설정 적용 후 시작 (Enter)' : '▶ 게임 시작 (Enter)';

    renderSetupOptions();
    el.setupModal.classList.remove('hidden');
  }

  function closeSetupModal(resumeIfAutoPaused) {
    el.setupModal.classList.add('hidden');
    blurActive();
    const shouldResume = resumeIfAutoPaused !== false && autoPausedBySetup;
    autoPausedBySetup = false;
    setupModalGameId = null;
    if (shouldResume && activeController && activeController.isPaused() && !isGameOverShown) {
      activeController.togglePause();
    }
  }

  function confirmSetupAndLaunch() {
    if (!setupModalGameId) return;
    const targetId = setupModalGameId;
    const chosen = Object.assign({}, setupDraftConfig);
    savedConfigs[targetId] = chosen;
    closeSetupModal(false);
    Arcade.Audio.unlock();
    Arcade.Audio.playStart();
    launchGame(targetId, chosen);
  }

  function showQuickGuide(gameId) {
    const game = Arcade.Games[gameId];
    const guide = Arcade.Guides && Arcade.Guides[gameId];
    if (!game || !guide) return;

    const m = game.meta;
    el.qgEmblem.innerHTML = m.iconSvg;
    el.qgEmblem.style.setProperty('--card-accent', m.accent);
    el.qgEmblem.style.setProperty('--card-accent-rgb', m.accentRgb);
    el.qgTitle.textContent = m.title;
    el.qgGoal.textContent = guide.goal;

    const isMob = currentPlatform === 'mobile';
    const mobControls = {
      snake: [{ keys: '방향 패드 / 스와이프', desc: '스네이크 이동 방향 전환' }],
      breakout: [{ keys: '하단 터치 패드 드래그', desc: '패들 이동 · 탭하여 공 발사' }],
      game2048: [{ keys: '상하좌우 스와이프', desc: '타일 밀기 · 상단 되돌리기 버튼' }],
      rhythm: [{ keys: '하단 4색 패드 터치', desc: '판정선에 맞춰 동시 터치 입력' }],
      dodge: [{ keys: '화면 드래그 · NOVA 버튼', desc: '기체 회피 · 100% 충전 시 충격파 발동' }],
      tetris: [{ keys: '하단 6버튼 / 탭·스와이프', desc: '이동 · 회전 · 하드 드롭 · 홀드' }],
      minesweeper: [{ keys: '⛏️ 열기 / 🚩 깃발 토글', desc: '모드 전환 후 칸 터치 · 숫자 터치 자동 열기' }],
      survivor: [{ keys: '화면 드래그 (가상 조이스틱)', desc: '360° 이동 · 공격은 자동! 레벨업 카드 터치' }],
      flappy: [{ keys: '화면 / 하단 버튼 탭', desc: '날갯짓 상승으로 게이트 통과' }],
      aimrush: [{ keys: '타겟 직접 터치', desc: '정중앙 불스아이 조준 · 폭탄(✕) 회피' }],
      pong: [{ keys: '화면 드래그 (2P 분할)', desc: '패들 상하 이동 · 움직이며 치면 스핀' }],
      invaders: [{ keys: '하단 슬라이드 패드', desc: '전투기 이동 · 빨간 UFO 격추 시 트리플 샷' }],
      memory: [{ keys: '네온 패드 터치', desc: '빛난 순서대로(또는 역순) 패드 입력' }],
      reversi: [{ keys: '반짝이는 칸 터치', desc: '상대 디스크를 감싸 뒤집기' }],
      clicker: [{ keys: '코어 연타 · 업그레이드 터치', desc: 'FEVER x3 발동 & 황금 SURGE 획득' }],
      stack: [{ keys: '화면 / 하단 버튼 탭', desc: '왕복하는 블록을 정확히 쌓아 올리기' }],
      runner: [{ keys: '우측 점프 · 좌측 슬라이드', desc: '2단 점프 & 드론 아래 슬라이드 회피' }],
      gomoku: [{ keys: '교차점 터치', desc: '가로·세로·대각선 5목 먼저 완성하기' }],
      cardmatch: [{ keys: '카드 두 장 터치', desc: '같은 네온 심볼 짝 찾아 연속 매치' }],
      whack: [{ keys: '튀어나오는 봇 터치', desc: '황금 봇(+1.5초) 우선 · 폭탄(💣) 회피' }]
    };

    const ctrlList = isMob && mobControls[gameId] ? mobControls[gameId] : guide.controls.slice(0, 2);
    el.qgControls.innerHTML = ctrlList
      .map(function (c) {
        return (
          '<div class="qg-ctrl-item">' +
            '<span class="qg-ctrl-key">' + c.keys + '</span>' +
            '<span class="qg-ctrl-desc">' + c.desc + '</span>' +
          '</div>'
        );
      })
      .join('');

    el.qgTip.innerHTML = '<strong>💡 TIP</strong>' + guide.tip;
    el.qgSkipCheck.checked = Arcade.Storage.isGuideSkipped(gameId);
    el.btnQgPlay.textContent = isMob ? '▶ 확인 · 바로 플레이' : '▶ 확인 · 바로 플레이 (Space)';
    el.quickGuideOverlay.classList.remove('hidden');
    isQuickGuideOpen = true;
  }

  function dismissQuickGuide() {
    if (!isQuickGuideOpen) return;
    if (activeGameId) {
      Arcade.Storage.setGuideSkipped(activeGameId, Boolean(el.qgSkipCheck.checked));
    }
    el.quickGuideOverlay.classList.add('hidden');
    isQuickGuideOpen = false;
    blurActive();
    Arcade.Audio.playClick();
  }

  function openGuideModal(gameId) {
    const game = Arcade.Games[gameId];
    const guide = Arcade.Guides && Arcade.Guides[gameId];
    if (!game || !guide) return;

    Arcade.Audio.playClick();
    guideModalGameId = gameId;

    // Auto-pause if opened during active gameplay
    autoPausedByGuide = false;
    if (activeGameId === gameId && activeController && !isGameOverShown && !activeController.isPaused()) {
      activeController.togglePause();
      if (activeController.isPaused()) autoPausedByGuide = true;
    }

    const m = game.meta;
    el.guideModalEmblem.innerHTML = m.iconSvg;
    el.guideModalEmblem.style.setProperty('--card-accent', m.accent);
    el.guideModalEmblem.style.setProperty('--card-accent-rgb', m.accentRgb);
    el.guideModalTitle.textContent = m.title + ' — 게임 방법';
    el.guideModalSub.textContent = m.subtitle + ' · ' + m.tag;

    const controlsHtml = guide.controls
      .map(function (c) {
        return (
          '<div class="guide-ctrl-row">' +
            '<span class="guide-ctrl-keys">' + c.keys + '</span>' +
            '<span class="guide-ctrl-desc">' + c.desc + '</span>' +
          '</div>'
        );
      })
      .join('');

    const rulesHtml = guide.rules
      .map(function (r) { return '<li>' + r + '</li>'; })
      .join('');

    el.guideBody.innerHTML =
      '<div class="guide-section">' +
        '<div class="guide-section-title">🎯 게임 목표</div>' +
        '<div class="guide-goal-box">' + guide.goal + '</div>' +
      '</div>' +
      '<div class="guide-section">' +
        '<div class="guide-section-title">⌨️ 조작 방법</div>' +
        '<div class="guide-controls-list">' + controlsHtml + '</div>' +
      '</div>' +
      '<div class="guide-section">' +
        '<div class="guide-section-title">📋 진행 규칙</div>' +
        '<ul class="guide-rules-list">' + rulesHtml + '</ul>' +
      '</div>' +
      '<div class="play-guide-tip"><strong>💡 고득점 팁</strong>' + guide.tip + '</div>';

    const setupOpen = !el.setupModal.classList.contains('hidden');
    el.btnGuideAction.textContent = setupOpen
      ? '설정으로 돌아가기'
      : activeGameId === gameId
        ? '계속 플레이하기'
        : '▶ 설정하고 시작하기';
    el.guideModal.classList.remove('hidden');
  }

  function closeGuideModal(resumeIfAutoPaused) {
    el.guideModal.classList.add('hidden');
    blurActive();
    const shouldResume = resumeIfAutoPaused !== false && autoPausedByGuide;
    autoPausedByGuide = false;
    guideModalGameId = null;
    if (shouldResume && activeController && activeController.isPaused() && !isGameOverShown) {
      activeController.togglePause();
    }
  }

  function openHub() {
    closeGuideModal(false);
    closeSetupModal(false);
    closePlatformModal(false);
    el.quickGuideOverlay.classList.add('hidden');
    isQuickGuideOpen = false;
    document.documentElement.classList.remove('in-play');
    document.body.classList.remove('in-play');
    if (activeController) {
      activeController.destroy();
      activeController = null;
    }
    activeGameId = null;
    isGameOverShown = false;
    el.gameStage.innerHTML = '';
    el.pauseOverlay.classList.add('hidden');
    el.gameoverOverlay.classList.add('hidden');
    el.playView.classList.add('hidden');
    el.hubView.classList.remove('hidden');
    el.btnBackHub.classList.add('hidden');
    el.activeGameBadge.classList.add('hidden');
    el.brandLogo.classList.remove('hidden');
    setThemeAccent('#38bdf8', '56, 189, 248');
    updateGlobalStatsUI();
    renderCategoryFilters();
    renderHubCards();
  }

  function blurActive() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  function launchGame(gameId, configOverride) {
    const game = Arcade.Games[gameId];
    if (!game) return;
    blurActive();

    if (activeController) {
      activeController.destroy();
      activeController = null;
    }

    activeGameId = gameId;
    activeConfig = Arcade.Configs.merge(gameId, configOverride || savedConfigs[gameId]);
    savedConfigs[gameId] = Object.assign({}, activeConfig);
    isGameOverShown = false;

    setThemeAccent(game.meta.accent, game.meta.accentRgb);
    document.documentElement.classList.add('in-play');
    document.body.classList.add('in-play');
    window.scrollTo(0, 0);
    el.hubView.classList.add('hidden');
    el.playView.classList.remove('hidden');
    el.btnBackHub.classList.remove('hidden');
    el.brandLogo.classList.add('hidden');
    el.activeGameBadge.classList.remove('hidden');
    el.activeGameTitle.textContent = game.meta.title;

    el.quickGuideOverlay.classList.add('hidden');
    isQuickGuideOpen = false;
    el.pauseOverlay.classList.add('hidden');
    el.gameoverOverlay.classList.add('hidden');
    el.hudScore.textContent = '0';
    el.hudBest.textContent = formatNum(Arcade.Storage.getBest(gameId));
    el.hudExtraWrap.classList.add('hidden');
    el.hudExtra2Wrap.classList.add('hidden');
    el.gameStage.innerHTML = '';
    el.controlsBar.innerHTML = '';

    let lastScore = -1;
    let lastBest = Arcade.Storage.getBest(gameId);
    let lastExtraLabel = null;
    let lastExtraVal = null;
    let lastExtra2Label = null;
    let lastExtra2Val = null;

    const hudApi = {
      setScore: function (val) {
        const num = Math.floor(val || 0);
        if (num === lastScore) return;
        lastScore = num;
        el.hudScore.textContent = formatNum(num);
        if (num > lastBest) {
          lastBest = num;
          el.hudBest.textContent = formatNum(num);
        }
      },
      setBest: function (val) {
        const num = Math.floor(val || 0);
        if (num === lastBest) return;
        lastBest = num;
        el.hudBest.textContent = formatNum(num);
      },
      setExtra: function (label, value) {
        const strVal = String(value);
        if (label === lastExtraLabel && strVal === lastExtraVal) return;
        if (lastExtraLabel === null) el.hudExtraWrap.classList.remove('hidden');
        if (label !== lastExtraLabel) {
          lastExtraLabel = label;
          el.hudExtraLabel.textContent = label;
        }
        if (strVal !== lastExtraVal) {
          lastExtraVal = strVal;
          el.hudExtraVal.textContent = strVal;
        }
      },
      setExtra2: function (label, value) {
        const strVal = String(value);
        if (label === lastExtra2Label && strVal === lastExtra2Val) return;
        if (lastExtra2Label === null) el.hudExtra2Wrap.classList.remove('hidden');
        if (label !== lastExtra2Label) {
          lastExtra2Label = label;
          el.hudExtra2Label.textContent = label;
        }
        if (strVal !== lastExtra2Val) {
          lastExtra2Val = strVal;
          el.hudExtra2Val.textContent = strVal;
        }
      },
      setControlsHint: function (html) {
        el.controlsBar.innerHTML = html;
      },
      notifyStart: function () {
        Arcade.Storage.incrementPlay(gameId);
        updateGlobalStatsUI();
      },
      onPauseChange: function (paused) {
        el.pauseOverlay.classList.toggle('hidden', !paused);
        el.pauseIcon.textContent = paused ? '▶' : '⏸';
        el.pauseLabel.textContent = paused ? '계속하기' : '일시정지';
      },
      showToast: function (msg, tone) {
        showToast(msg, tone);
      },
      onGameOver: function (payload) {
        isGameOverShown = true;
        el.pauseOverlay.classList.add('hidden');
        const res = Arcade.Storage.recordResult(gameId, payload.score, payload.meta);
        updateGlobalStatsUI();
        el.hudBest.textContent = formatNum(res.best);

        el.goTag.textContent = payload.won ? 'VICTORY' : 'GAME OVER';
        el.goTitle.textContent = payload.title || '게임 종료';
        el.goSubtitle.textContent = payload.subtitle || '';
        el.goScore.textContent = formatNum(payload.score);
        el.goBest.textContent = formatNum(res.best);
        el.goCoins.textContent = '+' + formatNum(res.coinsEarned) + ' ★';
        el.goNewBest.classList.toggle('hidden', !res.isNewBest);

        if (Array.isArray(payload.stats) && payload.stats.length > 0) {
          el.goExtraStats.classList.remove('hidden');
          el.goExtraStats.innerHTML = payload.stats
            .map(function (s) {
              return '<span class="go-stat-pill">' + s.label + '<b>' + s.value + '</b></span>';
            })
            .join('');
        } else {
          el.goExtraStats.classList.add('hidden');
          el.goExtraStats.innerHTML = '';
        }

        el.gameoverOverlay.classList.remove('hidden');

        res.newBadges.forEach(function (badge, i) {
          setTimeout(function () {
            showToast('🏆 업적 달성: ' + badge.icon + ' ' + badge.name);
          }, 260 + i * 500);
        });
      }
    };

    activeController = game.mount(el.gameStage, hudApi, Object.assign({}, activeConfig));

    // Show quick How-To-Play start panel unless user opted to skip for this game
    if (!Arcade.Storage.isGuideSkipped(gameId)) {
      showQuickGuide(gameId);
    }
  }

  function restartCurrentGame() {
    if (!activeController) return;
    blurActive();
    isGameOverShown = false;
    isQuickGuideOpen = false;
    el.quickGuideOverlay.classList.add('hidden');
    el.gameoverOverlay.classList.add('hidden');
    el.pauseOverlay.classList.add('hidden');
    Arcade.Audio.playClick();
    activeController.restart();
  }

  function renderBadgesModal() {
    const st = Arcade.Storage.getState();
    const defs = Arcade.Storage.getBadgeDefs();

    el.badgesSummary.innerHTML =
      '<div class="metric-card"><span class="metric-label">아케이드 등급</span><strong class="metric-value rank-text">' +
        Arcade.Storage.getRank() + '</strong></div>' +
      '<div class="metric-card"><span class="metric-label">보유 코인</span><strong class="metric-value tabular coin-text">' +
        formatNum(st.totalCoins) + ' ★</strong></div>' +
      '<div class="metric-card"><span class="metric-label">총 플레이</span><strong class="metric-value tabular">' +
        formatNum(Arcade.Storage.getTotalPlays()) + '회</strong></div>';

    el.badgesList.innerHTML = defs
      .map(function (b) {
        const unlocked = st.badges.indexOf(b.id) !== -1;
        return (
          '<div class="badge-item' + (unlocked ? ' unlocked' : '') + '">' +
            '<div class="badge-icon">' + (unlocked ? b.icon : '🔒') + '</div>' +
            '<div class="badge-info">' +
              '<div class="badge-name">' + b.name + '</div>' +
              '<div class="badge-desc">' + b.desc + '</div>' +
            '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function openBadgesModal() {
    Arcade.Audio.playClick();
    renderBadgesModal();
    el.badgesModal.classList.remove('hidden');
  }

  function closeBadgesModal() {
    el.badgesModal.classList.add('hidden');
  }

  // Event bindings
  el.brandLogo.addEventListener('click', function () {
    if (activeGameId) openHub();
  });
  el.btnBackHub.addEventListener('click', function () {
    Arcade.Audio.playClick();
    openHub();
  });
  el.btnSound.addEventListener('click', toggleSound);
  el.btnPlatform.addEventListener('click', function () {
    Arcade.Audio.playClick();
    openPlatformModal(false);
  });
  el.btnChoosePc.addEventListener('click', function () { selectPlatform('pc'); });
  el.btnChooseMobile.addEventListener('click', function () { selectPlatform('mobile'); });
  el.platformModal.addEventListener('click', function (e) {
    if (e.target === el.platformModal && el.platformModal.dataset.firstVisit !== '1') {
      closePlatformModal(true);
    }
  });
  el.btnBadges.addEventListener('click', openBadgesModal);
  el.btnCloseBadges.addEventListener('click', closeBadgesModal);
  el.btnCloseBadgesBottom.addEventListener('click', closeBadgesModal);
  el.badgesModal.addEventListener('click', function (e) {
    if (e.target === el.badgesModal) closeBadgesModal();
  });

  el.btnSetup.addEventListener('click', function () {
    if (activeGameId) openSetupModal(activeGameId);
  });
  el.btnGoSetup.addEventListener('click', function () {
    if (activeGameId) openSetupModal(activeGameId);
  });
  el.setupOptions.addEventListener('click', function (e) {
    const btn = e.target.closest('.setup-choice');
    if (!btn || !setupDraftConfig) return;
    const key = btn.dataset.optKey;
    const val = btn.dataset.optVal;
    if (key) {
      setupDraftConfig[key] = val;
      Arcade.Audio.playClick();
      renderSetupOptions();
    }
  });
  el.btnCloseSetup.addEventListener('click', function () { closeSetupModal(true); });
  el.btnSetupCancel.addEventListener('click', function () { closeSetupModal(true); });
  el.setupModal.addEventListener('click', function (e) {
    if (e.target === el.setupModal) closeSetupModal(true);
  });
  el.btnSetupStart.addEventListener('click', confirmSetupAndLaunch);
  el.btnSetupGuide.addEventListener('click', function () {
    if (setupModalGameId) openGuideModal(setupModalGameId);
  });

  el.btnGuide.addEventListener('click', function () {
    if (activeGameId) openGuideModal(activeGameId);
  });
  el.btnQgPlay.addEventListener('click', dismissQuickGuide);
  el.btnQgDetail.addEventListener('click', function () {
    if (activeGameId) openGuideModal(activeGameId);
  });
  el.quickGuideOverlay.addEventListener('click', function (e) {
    if (e.target === el.quickGuideOverlay) dismissQuickGuide();
  });
  el.btnCloseGuide.addEventListener('click', function () { closeGuideModal(true); });
  el.guideModal.addEventListener('click', function (e) {
    if (e.target === el.guideModal) closeGuideModal(true);
  });
  el.btnGuideAction.addEventListener('click', function () {
    const targetId = guideModalGameId;
    const setupOpen = !el.setupModal.classList.contains('hidden');
    if (setupOpen) {
      closeGuideModal(false);
    } else if (targetId && activeGameId !== targetId) {
      closeGuideModal(false);
      openSetupModal(targetId);
    } else {
      closeGuideModal(true);
    }
  });

  el.btnResetData.addEventListener('click', function () {
    if (window.confirm('모든 최고 기록, 코인, 업적을 초기화할까요?')) {
      Arcade.Storage.resetAll();
      updateGlobalStatsUI();
      renderHubCards();
      renderBadgesModal();
      if (activeGameId) el.hudBest.textContent = '0';
      showToast('기록이 초기화되었습니다.', 'info');
    }
  });

  el.btnRandomGame.addEventListener('click', function () {
    Arcade.Audio.unlock();
    const pick = GAME_ORDER[Math.floor(Math.random() * GAME_ORDER.length)];
    openSetupModal(pick);
  });

  el.btnPause.addEventListener('click', function () {
    if (activeController && !isGameOverShown) {
      Arcade.Audio.playClick();
      activeController.togglePause();
    }
  });
  el.btnResumeOverlay.addEventListener('click', function () {
    if (activeController) {
      Arcade.Audio.playClick();
      activeController.togglePause();
    }
  });
  el.btnRestart.addEventListener('click', restartCurrentGame);
  el.btnRestartPause.addEventListener('click', restartCurrentGame);
  el.btnPlayAgain.addEventListener('click', restartCurrentGame);
  el.btnHubPause.addEventListener('click', function () {
    Arcade.Audio.playClick();
    openHub();
  });
  el.btnGoHub.addEventListener('click', function () {
    Arcade.Audio.playClick();
    openHub();
  });

  // Global keyboard shortcuts (uses e.code so Korean IME mode works seamlessly)
  window.addEventListener('keydown', function (e) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!el.platformModal.classList.contains('hidden')) {
      if (e.code === 'Escape' || e.key === 'Escape') {
        if (el.platformModal.dataset.firstVisit !== '1') {
          e.preventDefault();
          e.stopImmediatePropagation();
          closePlatformModal(true);
        }
      } else if (e.code === 'Digit1') {
        e.preventDefault();
        selectPlatform('pc');
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        selectPlatform('mobile');
      }
      return;
    }

    if (!el.guideModal.classList.contains('hidden')) {
      if (e.code === 'Escape' || e.key === 'Escape' || e.code === 'KeyH') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeGuideModal(true);
      }
      return;
    }

    if (!el.setupModal.classList.contains('hidden')) {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeSetupModal(true);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        confirmSetupAndLaunch();
      }
      return;
    }

    if (!el.badgesModal.classList.contains('hidden')) {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeBadgesModal();
      }
      return;
    }

    if (e.code === 'KeyM') {
      e.preventDefault();
      toggleSound();
      return;
    }

    // Hub shortcuts: 1-9, 0 to quick-launch
    if (!activeGameId) {
      const digitMap = {
        Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4,
        Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8, Digit0: 9
      };
      const idx = digitMap[e.code];
      if (idx !== undefined && idx < GAME_ORDER.length) {
        Arcade.Audio.unlock();
        openSetupModal(GAME_ORDER[idx]);
      }
      return;
    }

    // Quick Start How-To-Play overlay intercepts all game keys until dismissed
    if (isQuickGuideOpen) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        dismissQuickGuide();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeGameId) openGuideModal(activeGameId);
      } else {
        // Prevent arrow/WASD/DFJK from secretly starting the game behind the quick guide
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }

    // In-game global shortcuts
    if (e.code === 'KeyO') {
      e.preventDefault();
      e.stopImmediatePropagation();
      openSetupModal(activeGameId);
    } else if (e.code === 'KeyH') {
      e.preventDefault();
      e.stopImmediatePropagation();
      openGuideModal(activeGameId);
    } else if (e.code === 'KeyR') {
      e.preventDefault();
      e.stopImmediatePropagation();
      restartCurrentGame();
    } else if (e.code === 'KeyP') {
      if (!isGameOverShown && activeController) {
        e.preventDefault();
        e.stopImmediatePropagation();
        activeController.togglePause();
      }
    } else if (e.code === 'Escape' || e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (isGameOverShown || (activeController && activeController.isPaused())) {
        openHub();
      } else if (activeController) {
        activeController.togglePause();
      }
    } else if ((e.code === 'Space' || e.code === 'Enter') && isGameOverShown) {
      e.preventDefault();
      e.stopImmediatePropagation();
      restartCurrentGame();
    }
  });

  // Auto-pause active game when user switches tabs or minimizes window
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && activeController && !isGameOverShown && !activeController.isPaused()) {
      activeController.togglePause();
    }
  });

  // Initialize platform mode (show selector modal on very first visit!)
  syncSoundUI();
  const savedPlatform = Arcade.Storage.getPlatform();
  if (savedPlatform) {
    applyPlatformUI(savedPlatform);
  } else {
    applyPlatformUI(detectRecommendedPlatform());
  }
  openHub();
  if (!savedPlatform) {
    openPlatformModal(true);
  }
})();
