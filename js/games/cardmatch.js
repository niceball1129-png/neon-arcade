(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const SYMBOLS = [
    { icon: '⚡', color: '#fbbf24' },
    { icon: '💎', color: '#38bdf8' },
    { icon: '🔥', color: '#f97316' },
    { icon: '🌙', color: '#a855f7' },
    { icon: '🚀', color: '#fb7185' },
    { icon: '🍀', color: '#34d399' },
    { icon: '⭐', color: '#facc15' },
    { icon: '🎵', color: '#e879f9' },
    { icon: '👑', color: '#fb923c' },
    { icon: '❄️', color: '#22d3ee' }
  ];

  window.Arcade.Games.cardmatch = {
    meta: {
      id: 'cardmatch',
      title: '네온 카드 매치',
      subtitle: 'NEON CARD MATCH',
      tag: '기억력 퍼즐',
      accent: '#2dd4bf',
      accentRgb: '45, 212, 191',
      description: '뒤집힌 네온 카드의 짝을 최소 횟수와 최단 시간으로 모두 찾아내세요! 연속 매치 시 콤보 보너스 폭발.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="4" y="5" width="9" height="14" rx="2.2" fill="rgba(45,212,191,0.28)" stroke="currentColor" stroke-width="1.8"/>' +
        '<rect x="14" y="9" width="10" height="14" rx="2.2" fill="currentColor"/>' +
        '<path d="M19 13l1.5 3-1.5 3-1.5-3 1.5-3Z" fill="#050814"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('cardmatch', config)
        : { difficulty: 'normal', preview: 'on' };

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const diff = cfg.difficulty;
      const cols = diff === 'hard' ? 5 : 4;
      const rows = diff === 'easy' ? 3 : 4;
      const pairCount = (cols * rows) / 2;
      const usePreview = cfg.preview !== 'off';
      const scoreMult = (diff === 'hard' ? 1.6 : diff === 'easy' ? 0.85 : 1.0) * (usePreview ? 1.0 : 1.3);

      const diffLbl = diff === 'easy' ? '쉬움 4×3' : diff === 'hard' ? '어려움 5×4 (1.6x)' : '보통 4×4';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">' + diffLbl + ' (' + pairCount + '쌍) · ' + (usePreview ? '초반 2초 공개' : '미리보기 없음 (1.3x)') + '</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span id="cm-status" class="mem-status-pill">카드를 눌러 짝을 맞추세요!</span>' +
          '</div>' +
        '</div>' +
        '<div class="cm-wrap">' +
          '<div id="cm-grid" class="cm-grid" style="grid-template-columns:repeat(' + cols + ', 1fr)"></div>' +
        '</div>';

      const gridEl = stageEl.querySelector('#cm-grid');
      const statusEl = stageEl.querySelector('#cm-status');

      hud.setControlsHint(
        isMob
          ? '<span>카드 두 장을 터치해 같은 네온 심볼을 찾으세요!</span><span>연속 매치 시 콤보 보너스!</span>'
          : '<span>카드를 클릭해 같은 네온 심볼 2장을 찾으세요 · 연속 성공 시 <b>콤보 배율</b> 증가!</span>'
      );

      let deck = [];
      let cardEls = [];
      let firstIdx = -1;
      let secondIdx = -1;
      let mismatchTimer = 0;
      let previewTimer = 0;
      let matchedPairs = 0;
      let flips = 0;
      let combo = 0;
      let maxCombo = 0;
      let score = 0;
      let elapsed = 0;
      let lastHudSec = -1;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function ensureLoop() {
        if (!rafId && !destroyed) {
          lastTs = 0;
          rafId = requestAnimationFrame(loop);
        }
      }

      function stopLoop() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }

      function updateHud(force) {
        const sec = Math.floor(elapsed);
        if (force) {
          hud.setScore(score);
          hud.setExtra('PAIRS', matchedPairs + '/' + pairCount);
          lastHudSec = sec;
          hud.setExtra2('TIME', sec + 's');
        } else if (sec !== lastHudSec) {
          lastHudSec = sec;
          hud.setExtra2('TIME', sec + 's');
        }
      }

      function syncCardClass(i) {
        const c = deck[i];
        const el = cardEls[i];
        if (!el) return;
        const show = c.matched || c.open || previewTimer > 0;
        el.classList.toggle('is-flipped', show);
        el.classList.toggle('is-matched', c.matched);
      }

      function buildDeck() {
        deck = [];
        for (let i = 0; i < pairCount; i++) {
          const sym = SYMBOLS[i % SYMBOLS.length];
          deck.push({ pairId: i, icon: sym.icon, color: sym.color, open: false, matched: false });
          deck.push({ pairId: i, icon: sym.icon, color: sym.color, open: false, matched: false });
        }
        // Fisher-Yates shuffle
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
        }

        gridEl.innerHTML = '';
        cardEls = [];
        const frag = document.createDocumentFragment();
        for (let i = 0; i < deck.length; i++) {
          const c = deck[i];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cm-card';
          btn.dataset.idx = String(i);
          btn.style.setProperty('--cm-color', c.color);
          btn.innerHTML =
            '<span class="cm-inner">' +
              '<span class="cm-back">✦</span>' +
              '<span class="cm-front">' + c.icon + '</span>' +
            '</span>';
          frag.appendChild(btn);
          cardEls.push(btn);
        }
        gridEl.appendChild(frag);
      }

      function resetGame() {
        firstIdx = -1;
        secondIdx = -1;
        mismatchTimer = 0;
        previewTimer = usePreview ? 2.0 : 0;
        matchedPairs = 0;
        flips = 0;
        combo = 0;
        maxCombo = 0;
        score = 0;
        elapsed = 0;
        lastHudSec = -1;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        buildDeck();
        for (let i = 0; i < deck.length; i++) syncCardClass(i);
        statusEl.textContent = usePreview ? '👀 2초 동안 카드 위치를 기억하세요!' : '카드를 눌러 짝을 맞추세요!';
        statusEl.className = 'mem-status-pill' + (usePreview ? ' is-watch' : '');
        updateHud(true);
        if (previewTimer > 0) ensureLoop();
        else stopLoop();
      }

      function handleCardPick(idx) {
        if (over || paused || previewTimer > 0 || mismatchTimer > 0) return;
        const card = deck[idx];
        if (!card || card.open || card.matched) return;

        if (!started) {
          started = true;
          hud.notifyStart();
          ensureLoop();
        }

        card.open = true;
        syncCardClass(idx);
        Arcade.Audio.playClick();

        if (firstIdx === -1) {
          firstIdx = idx;
          return;
        }

        secondIdx = idx;
        flips++;
        const firstCard = deck[firstIdx];

        if (firstCard.pairId === card.pairId) {
          firstCard.matched = true;
          card.matched = true;
          syncCardClass(firstIdx);
          syncCardClass(secondIdx);
          firstIdx = -1;
          secondIdx = -1;

          matchedPairs++;
          combo++;
          if (combo > maxCombo) maxCombo = combo;
          const pts = Math.round((100 + combo * 40) * scoreMult);
          score += pts;
          Arcade.Audio.playEat(combo + 2);
          statusEl.textContent = combo >= 2 ? '🔥 ' + combo + '연속 매치! (+' + pts + ')' : '✨ 매치 성공! (+' + pts + ')';
          statusEl.className = 'mem-status-pill is-clear';
          updateHud(true);

          if (matchedPairs >= pairCount) {
            over = true;
            stopLoop();
            const timeBonus = Math.max(50, Math.round((140 - elapsed * 2.5) * scoreMult));
            const effBonus = Math.max(0, Math.round((pairCount * 2 - flips) * 35 * scoreMult));
            score += timeBonus + effBonus;
            updateHud(true);
            Arcade.Audio.playWin();
            hud.onGameOver({
              score: score,
              won: true,
              title: 'ALL MATCHED!',
              subtitle: elapsed.toFixed(1) + '초 · ' + flips + '번 시도 만에 완벽 클리어!',
              meta: { won: true, flips: flips, pairs: pairCount, maxCombo: maxCombo, time: elapsed },
              stats: [
                { label: '소요 시간', value: elapsed.toFixed(1) + '초' },
                { label: '시도 횟수', value: flips + '회' },
                { label: '최대 콤보', value: maxCombo + '연속' }
              ]
            });
          }
        } else {
          combo = 0;
          mismatchTimer = 0.62;
          Arcade.Audio.playSlide();
          statusEl.textContent = '다시 찾아보세요!';
          statusEl.className = 'mem-status-pill';
        }
      }

      function loop(ts) {
        rafId = 0;
        if (destroyed || paused || over) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;

        const guideOpen = Boolean(Arcade.isQuickGuideOpen && Arcade.isQuickGuideOpen());
        if (previewTimer > 0) {
          if (!guideOpen) {
            previewTimer -= dt;
            if (previewTimer <= 0) {
              previewTimer = 0;
              for (let i = 0; i < deck.length; i++) syncCardClass(i);
              statusEl.textContent = '👆 이제 짝을 찾아보세요!';
              statusEl.className = 'mem-status-pill is-go';
            }
          }
        } else if (started) {
          elapsed += dt;
          updateHud(false);
        }

        if (mismatchTimer > 0) {
          mismatchTimer -= dt;
          if (mismatchTimer <= 0) {
            mismatchTimer = 0;
            if (firstIdx >= 0) { deck[firstIdx].open = false; syncCardClass(firstIdx); }
            if (secondIdx >= 0) { deck[secondIdx].open = false; syncCardClass(secondIdx); }
            firstIdx = -1;
            secondIdx = -1;
          }
        }

        // Sleep rAF when preview finished and waiting for first card pick!
        if (previewTimer > 0 || started || mismatchTimer > 0) {
          rafId = requestAnimationFrame(loop);
        }
      }

      function onGridClick(e) {
        const btn = e.target.closest('.cm-card');
        if (!btn) return;
        handleCardPick(Number(btn.dataset.idx));
      }

      gridEl.addEventListener('click', onGridClick);
      resetGame();

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over || !started) return;
          paused = !paused;
          hud.onPauseChange(paused);
          if (paused) stopLoop();
          else ensureLoop();
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          stopLoop();
          gridEl.removeEventListener('click', onGridClick);
        }
      };
    }
  };
})();
