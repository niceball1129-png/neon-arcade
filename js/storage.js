(function () {
  window.Arcade = window.Arcade || {};

  const STORAGE_KEY = 'neon_arcade_v1';

  const ALL_GAME_IDS = [
    'snake', 'breakout', 'game2048', 'rhythm', 'dodge',
    'tetris', 'minesweeper', 'survivor', 'flappy', 'aimrush',
    'pong', 'invaders', 'memory', 'reversi', 'clicker',
    'stack', 'runner', 'gomoku', 'cardmatch', 'whack'
  ];

  const BADGE_DEFS = [
    { id: 'first_play', icon: '🕹️', name: '아케이드 입문', desc: '첫 게임을 완료했습니다.' },
    { id: 'all_rounder', icon: '🌟', name: '올라운더', desc: '5종 이상의 게임을 플레이했습니다.' },
    { id: 'arcade_10', icon: '👑', name: '그랜드마스터', desc: '10종 이상의 게임을 플레이했습니다!' },
    { id: 'arcade_15', icon: '🏅', name: '아케이드 황제', desc: '15종 이상의 게임을 플레이했습니다!' },
    { id: 'arcade_20', icon: '🌌', name: '아케이드의 신', desc: '20종 게임을 모두 1회 이상 플레이했습니다!' },
    { id: 'snake_master', icon: '🐍', name: '네온 코브라', desc: '네온 스네이크에서 300점 이상 달성.' },
    { id: 'breakout_clear', icon: '🧱', name: '브릭 브레이커', desc: '브레이크아웃 스테이지 1 클리어.' },
    { id: 'tile_512', icon: '🔶', name: '512 연금술사', desc: '2048에서 512 타일 이상을 만들었습니다.' },
    { id: 'tile_2048', icon: '🏆', name: '2048 정복자', desc: '2048 타일을 완성했습니다!' },
    { id: 'rhythm_combo', icon: '🎵', name: '리듬 마에스트로', desc: '비트 드롭에서 25 콤보 이상 달성.' },
    { id: 'rhythm_s', icon: '⚡', name: '퍼펙트 비트', desc: '비트 드롭에서 정확도 90% 이상으로 완주.' },
    { id: 'dodge_60', icon: '🚀', name: '탄막 생존자', desc: '보이드 닷지에서 45초 이상 생존.' },
    { id: 'tetris_lines', icon: '🟦', name: '블록 아키텍트', desc: '네온 테트리스에서 20줄 이상 클리어.' },
    { id: 'mines_clear', icon: '💣', name: '폭탄 해체반', desc: '사이버 지뢰찾기를 클리어했습니다.' },
    { id: 'survivor_lv5', icon: '🔥', name: '네온 헌터', desc: '네온 서바이버에서 레벨 5 이상 달성.' },
    { id: 'flappy_10', icon: '🪽', name: '스카이 파일럿', desc: '네온 윙에서 게이트 10개 이상 통과.' },
    { id: 'aim_sniper', icon: '🎯', name: '사이버 스나이퍼', desc: '에임 러시 15명중 & 명중률 80% 이상.' },
    { id: 'pong_win', icon: '🏓', name: '핑퐁 챔피언', desc: '네온 핑퐁 AI 대결에서 승리했습니다.' },
    { id: 'invaders_wave', icon: '👾', name: '갤럭시 가디언', desc: '갤럭틱 인베이더 웨이브 3 이상 도달.' },
    { id: 'memory_7', icon: '🧠', name: '포토 메모리', desc: '메모리 펄스 7라운드 이상 클리어.' },
    { id: 'reversi_win', icon: '♟️', name: '오셀로 전략가', desc: '네온 오셀로 AI 대결에서 승리했습니다.' },
    { id: 'clicker_5k', icon: '🔋', name: '코어 마스터', desc: '사이버 코어 타이쿤 누적 에너지 5,000 달성.' },
    { id: 'stack_20', icon: '🏗️', name: '타워 마스터', desc: '네온 스택 타워 20층 이상 돌파.' },
    { id: 'runner_200', icon: '🏃', name: '스피드 러너', desc: '사이버 러너 200m 이상 질주.' },
    { id: 'gomoku_win', icon: '⚫', name: '오목 고수', desc: '네온 오목 AI 대결에서 승리했습니다.' },
    { id: 'cardmatch_clear', icon: '🃏', name: '기억의 달인', desc: '네온 카드 매치를 클리어했습니다.' },
    { id: 'whack_25', icon: '🔨', name: '번개 손놀림', desc: '사이버 두더지 잡기 25마리 이상 격파.' },
    { id: 'coin_collector', icon: '💎', name: '코인 부자', desc: '누적 아케이드 코인 500★ 달성.' }
  ];

  function defaultState() {
    const bestScores = {};
    const plays = {};
    ALL_GAME_IDS.forEach(function (id) {
      bestScores[id] = 0;
      plays[id] = 0;
    });
    return {
      bestScores: bestScores,
      plays: plays,
      totalCoins: 0,
      muted: false,
      platform: null,
      skipGuides: [],
      badges: []
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        bestScores: Object.assign(base.bestScores, parsed.bestScores || {}),
        plays: Object.assign(base.plays, parsed.plays || {}),
        totalCoins: Number(parsed.totalCoins) || 0,
        muted: Boolean(parsed.muted),
        platform: parsed.platform === 'mobile' || parsed.platform === 'pc' ? parsed.platform : null,
        skipGuides: Array.isArray(parsed.skipGuides) ? parsed.skipGuides : [],
        badges: Array.isArray(parsed.badges) ? parsed.badges : []
      };
    } catch (e) {
      return defaultState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota or private mode issues
    }
  }

  function unlockBadge(id, newlyUnlocked) {
    if (state.badges.indexOf(id) === -1) {
      state.badges.push(id);
      const def = BADGE_DEFS.find(function (b) { return b.id === id; });
      if (def) newlyUnlocked.push(def);
    }
  }

  function computeRank(coins) {
    if (coins >= 2000) return 'CYBER LEGEND';
    if (coins >= 1000) return 'NEON MASTER';
    if (coins >= 500) return 'ARCADE ACE';
    if (coins >= 200) return 'PIXEL PRO';
    if (coins >= 60) return 'CHALLENGER';
    return 'ROOKIE';
  }

  window.Arcade.Storage = {
    getBadgeDefs: function () {
      return BADGE_DEFS.slice();
    },
    getState: function () {
      return state;
    },
    getBest: function (gameId) {
      return state.bestScores[gameId] || 0;
    },
    getMuted: function () {
      return state.muted;
    },
    setMuted: function (val) {
      state.muted = Boolean(val);
      save();
    },
    getPlatform: function () {
      return state.platform;
    },
    setPlatform: function (mode) {
      state.platform = mode === 'mobile' ? 'mobile' : 'pc';
      save();
    },
    isGuideSkipped: function (gameId) {
      return state.skipGuides.indexOf(gameId) !== -1;
    },
    setGuideSkipped: function (gameId, skip) {
      const idx = state.skipGuides.indexOf(gameId);
      if (skip && idx === -1) state.skipGuides.push(gameId);
      else if (!skip && idx !== -1) state.skipGuides.splice(idx, 1);
      save();
    },
    getTotalPlays: function () {
      return Object.keys(state.plays).reduce(function (sum, k) {
        return sum + (state.plays[k] || 0);
      }, 0);
    },
    getRank: function () {
      return computeRank(state.totalCoins);
    },
    incrementPlay: function (gameId) {
      state.plays[gameId] = (state.plays[gameId] || 0) + 1;
      save();
    },
    recordResult: function (gameId, score, meta) {
      const cleanScore = Math.max(0, Math.floor(score || 0));
      const prevBest = state.bestScores[gameId] || 0;
      const isNewBest = cleanScore > prevBest && cleanScore > 0;
      if (isNewBest) {
        state.bestScores[gameId] = cleanScore;
      }

      // Coin reward scaled sensibly per game
      const divisors = {
        snake: 8,
        breakout: 25,
        game2048: 45,
        rhythm: 140,
        dodge: 18,
        tetris: 30,
        minesweeper: 20,
        survivor: 22,
        flappy: 4,
        aimrush: 65,
        pong: 15,
        invaders: 25,
        memory: 28,
        reversi: 18,
        clicker: 120,
        stack: 18,
        runner: 20,
        gomoku: 16,
        cardmatch: 25,
        whack: 45
      };
      const div = divisors[gameId] || 20;
      const baseCoins = cleanScore > 0 ? Math.max(5, Math.min(180, Math.floor(cleanScore / div))) : 2;
      const bonusCoins = isNewBest ? 15 : 0;
      const coinsEarned = baseCoins + bonusCoins;
      state.totalCoins += coinsEarned;

      const newlyUnlocked = [];
      const m = meta || {};

      unlockBadge('first_play', newlyUnlocked);

      const playedDistinct = ALL_GAME_IDS.filter(function (k) {
        return (state.plays[k] || 0) > 0;
      }).length;
      if (playedDistinct >= 5) unlockBadge('all_rounder', newlyUnlocked);
      if (playedDistinct >= 10) unlockBadge('arcade_10', newlyUnlocked);
      if (playedDistinct >= 15) unlockBadge('arcade_15', newlyUnlocked);
      if (playedDistinct >= ALL_GAME_IDS.length) unlockBadge('arcade_20', newlyUnlocked);

      if (gameId === 'snake' && cleanScore >= 300) unlockBadge('snake_master', newlyUnlocked);
      if (gameId === 'breakout' && (m.stage || 1) >= 2) unlockBadge('breakout_clear', newlyUnlocked);
      if (gameId === 'game2048' && (m.maxTile || 0) >= 512) unlockBadge('tile_512', newlyUnlocked);
      if (gameId === 'game2048' && (m.maxTile || 0) >= 2048) unlockBadge('tile_2048', newlyUnlocked);
      if (gameId === 'rhythm' && (m.maxCombo || 0) >= 25) unlockBadge('rhythm_combo', newlyUnlocked);
      if (gameId === 'rhythm' && m.completed && (m.accuracy || 0) >= 90) unlockBadge('rhythm_s', newlyUnlocked);
      if (gameId === 'dodge' && (m.survived || 0) >= 45) unlockBadge('dodge_60', newlyUnlocked);
      if (gameId === 'tetris' && (m.lines || 0) >= 20) unlockBadge('tetris_lines', newlyUnlocked);
      if (gameId === 'minesweeper' && m.won) unlockBadge('mines_clear', newlyUnlocked);
      if (gameId === 'survivor' && (m.level || 1) >= 5) unlockBadge('survivor_lv5', newlyUnlocked);
      if (gameId === 'flappy' && (m.gates || 0) >= 10) unlockBadge('flappy_10', newlyUnlocked);
      if (gameId === 'aimrush' && (m.hits || 0) >= 15 && (m.accuracy || 0) >= 80) unlockBadge('aim_sniper', newlyUnlocked);
      if (gameId === 'pong' && m.won) unlockBadge('pong_win', newlyUnlocked);
      if (gameId === 'invaders' && (m.wave || 1) >= 3) unlockBadge('invaders_wave', newlyUnlocked);
      if (gameId === 'memory' && (m.rounds || 0) >= 7) unlockBadge('memory_7', newlyUnlocked);
      if (gameId === 'reversi' && m.won) unlockBadge('reversi_win', newlyUnlocked);
      if (gameId === 'clicker' && (m.totalEnergy || cleanScore) >= 5000) unlockBadge('clicker_5k', newlyUnlocked);
      if (gameId === 'stack' && (m.floors || 0) >= 20) unlockBadge('stack_20', newlyUnlocked);
      if (gameId === 'runner' && (m.dist || 0) >= 200) unlockBadge('runner_200', newlyUnlocked);
      if (gameId === 'gomoku' && m.won) unlockBadge('gomoku_win', newlyUnlocked);
      if (gameId === 'cardmatch' && m.won) unlockBadge('cardmatch_clear', newlyUnlocked);
      if (gameId === 'whack' && (m.hits || 0) >= 25) unlockBadge('whack_25', newlyUnlocked);
      if (state.totalCoins >= 500) unlockBadge('coin_collector', newlyUnlocked);

      save();

      return {
        isNewBest: isNewBest,
        best: state.bestScores[gameId],
        coinsEarned: coinsEarned,
        newBadges: newlyUnlocked
      };
    },
    resetAll: function () {
      const keepMuted = state.muted;
      const keepPlatform = state.platform;
      state = defaultState();
      state.muted = keepMuted;
      state.platform = keepPlatform;
      save();
    }
  };
})();
