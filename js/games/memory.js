(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const PAD_PALETTE = [
    { color: '#38bdf8', freq: 261.63, label: '1' },
    { color: '#10f5a0', freq: 293.66, label: '2' },
    { color: '#fbbf24', freq: 329.63, label: '3' },
    { color: '#ff3b9a', freq: 392.00, label: '4' },
    { color: '#a855f7', freq: 440.00, label: '5' },
    { color: '#f97316', freq: 523.25, label: '6' },
    { color: '#06b6d4', freq: 587.33, label: '7' },
    { color: '#84cc16', freq: 659.25, label: '8' },
    { color: '#f43f5e', freq: 783.99, label: '9' }
  ];

  window.Arcade.Games.memory = {
    meta: {
      id: 'memory',
      title: '메모리 펄스',
      subtitle: 'MEMORY PULSE',
      tag: '기억력 퍼즐',
      accent: '#6366f1',
      accentRgb: '99, 102, 241',
      description: '빛나며 울리는 네온 패드의 음과 순서를 기억해 그대로(또는 역순으로!) 연주하는 두뇌 챌린지.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="4" y="4" width="9" height="9" rx="2.5" fill="#38bdf8"/>' +
        '<rect x="15" y="4" width="9" height="9" rx="2.5" fill="#10f5a0" opacity="0.45"/>' +
        '<rect x="4" y="15" width="9" height="9" rx="2.5" fill="#fbbf24" opacity="0.45"/>' +
        '<rect x="15" y="15" width="9" height="9" rx="2.5" fill="#ff3b9a"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('memory', config)
        : { pads: '4', speed: 'normal', direction: 'normal' };

      const padCount = Number(cfg.pads) === 9 ? 9 : Number(cfg.pads) === 6 ? 6 : 4;
      const cols = padCount === 4 ? 2 : 3;
      const stepSec = cfg.speed === 'slow' ? 0.62 : cfg.speed === 'fast' ? 0.30 : 0.45;
      const litSec = stepSec * 0.62;
      const isReverse = cfg.direction === 'reverse';
      const padMult = padCount === 9 ? 2.0 : padCount === 6 ? 1.4 : 1.0;
      const speedMult = cfg.speed === 'fast' ? 1.3 : cfg.speed === 'slow' ? 0.85 : 1.0;
      const dirMult = isReverse ? 1.6 : 1.0;
      const totalMult = padMult * speedMult * dirMult;

      const modeInfo =
        padCount + '패드 · ' +
        (cfg.speed === 'fast' ? '빠름' : cfg.speed === 'slow' ? '느림' : '보통') + ' · ' +
        (isReverse ? '🔄 역순 입력 (1.6x)' : '표준 순서');

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">' + modeInfo + '</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span id="mem-status" class="mem-status-pill">시작 버튼 또는 SPACE를 누르세요</span>' +
          '</div>' +
        '</div>' +
        '<div class="mem-arena">' +
          '<div id="mem-progress" class="mem-progress"></div>' +
          '<div id="mem-grid" class="mem-grid" style="grid-template-columns:repeat(' + cols + ', 1fr)"></div>' +
          '<button id="mem-start-btn" class="btn btn-primary" type="button">▶ 라운드 1 시작 (Space)</button>' +
        '</div>';

      const gridEl = stageEl.querySelector('#mem-grid');
      const statusEl = stageEl.querySelector('#mem-status');
      const progressEl = stageEl.querySelector('#mem-progress');
      const startBtn = stageEl.querySelector('#mem-start-btn');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>빛난 네온 패드를 <b>터치</b>해 ' + (isReverse ? '<b>거꾸로</b>' : '순서대로') + ' 입력하세요!</span>'
          : '<span>패드 클릭 또는 숫자 키 <kbd>1</kbd>~<kbd>' + padCount + '</kbd>로 입력</span>' +
            '<span>' + (isReverse ? '<b>리버스 모드:</b> 빛난 순서의 <b>거꾸로</b> 입력하세요!' : '빛난 순서 그대로 정확히 입력하세요!') + '</span>'
      );

      // Persistent pad buttons + reusable progress dots (zero innerHTML rebuilding!)
      const padBtns = [];
      const padLitRemaining = new Float32Array(padCount);
      for (let i = 0; i < padCount; i++) {
        const p = PAD_PALETTE[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mem-pad';
        btn.dataset.pad = String(i);
        btn.style.setProperty('--pad-color', p.color);
        btn.innerHTML = '<span class="mem-pad-key">' + p.label + '</span>';
        gridEl.appendChild(btn);
        padBtns.push(btn);
      }

      const dotEls = [];

      let sequence = [];
      let inputIdx = 0;
      let round = 0;
      let score = 0;
      let phase = 'idle'; // 'idle' | 'showing' | 'input' | 'clear_wait' | 'fail_wait' | 'over'
      let showIdx = 0;
      let phaseTimer = 0;
      let paused = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('ROUND', round);
        hud.setExtra2('SEQ', sequence.length);
      }

      function syncProgressDots() {
        while (dotEls.length < sequence.length) {
          const d = document.createElement('span');
          d.className = 'mem-dot';
          progressEl.appendChild(d);
          dotEls.push(d);
        }
        for (let i = 0; i < dotEls.length; i++) {
          if (i >= sequence.length) {
            dotEls[i].className = 'mem-dot hidden';
          } else {
            const cls = i < inputIdx ? 'mem-dot done' : (phase === 'input' && i === inputIdx ? 'mem-dot cur' : 'mem-dot');
            if (dotEls[i].className !== cls) dotEls[i].className = cls;
          }
        }
      }

      function flashPad(padIdx, durSec) {
        const btn = padBtns[padIdx];
        if (!btn) return;
        const p = PAD_PALETTE[padIdx];
        btn.classList.add('lit');
        padLitRemaining[padIdx] = durSec;
        const ac = Arcade.Audio.getContext();
        if (ac) {
          Arcade.Audio.playNoteAt(p.freq, Math.max(0.14, durSec), 'triangle', 0.55, ac.currentTime);
        }
      }

      function startNextRound() {
        round++;
        sequence.push(Math.floor(Math.random() * padCount));
        inputIdx = 0;
        showIdx = 0;
        phase = 'showing';
        phaseTimer = 0.4;
        startBtn.classList.add('hidden');
        statusEl.textContent = '👀 패턴을 기억하세요... (Round ' + round + ')';
        statusEl.className = 'mem-status-pill is-watch';
        updateHud();
        syncProgressDots();
      }

      function handlePadInput(padIdx) {
        if (phase !== 'input' || paused) return;

        const expected = isReverse
          ? sequence[sequence.length - 1 - inputIdx]
          : sequence[inputIdx];

        if (padIdx === expected) {
          flashPad(padIdx, 0.19);
          inputIdx++;
          score += Math.round((20 + round * 6) * totalMult);
          updateHud();
          syncProgressDots();

          if (inputIdx >= sequence.length) {
            phase = 'clear_wait';
            phaseTimer = 0.78;
            const clearBonus = Math.round(60 * round * totalMult);
            score += clearBonus;
            updateHud();
            statusEl.textContent = '✨ 라운드 ' + round + ' 클리어! (+' + clearBonus + ')';
            statusEl.className = 'mem-status-pill is-clear';
            Arcade.Audio.playBonus();
          }
        } else {
          phase = 'fail_wait';
          phaseTimer = 0.65;
          padBtns[padIdx].classList.add('wrong');
          padBtns[expected].classList.add('lit');
          padLitRemaining[expected] = 0.65;
          statusEl.textContent = '❌ 틀렸습니다! 정답은 ' + PAD_PALETTE[expected].label + '번 패드';
          statusEl.className = 'mem-status-pill is-err';
          Arcade.Audio.playGameOver();
        }
      }

      // Pause-safe single rAF state machine (zero setTimeout drift or pause desync!)
      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;

        if (!paused) {
          for (let i = 0; i < padCount; i++) {
            if (padLitRemaining[i] > 0) {
              padLitRemaining[i] -= dt;
              if (padLitRemaining[i] <= 0) {
                padLitRemaining[i] = 0;
                padBtns[i].classList.remove('lit');
              }
            }
          }

          if (phase === 'showing') {
            phaseTimer -= dt;
            if (phaseTimer <= 0) {
              if (showIdx < sequence.length) {
                flashPad(sequence[showIdx], litSec);
                showIdx++;
                phaseTimer = stepSec;
              } else {
                phase = 'input';
                statusEl.textContent = isReverse
                  ? '🔄 방금 본 순서를 거꾸로 누르세요!'
                  : '👆 순서대로 입력하세요!';
                statusEl.className = 'mem-status-pill is-go';
                syncProgressDots();
              }
            }
          } else if (phase === 'clear_wait') {
            phaseTimer -= dt;
            if (phaseTimer <= 0) startNextRound();
          } else if (phase === 'fail_wait') {
            phaseTimer -= dt;
            if (phaseTimer <= 0) {
              phase = 'over';
              hud.onGameOver({
                score: score,
                won: round >= 8,
                title: round >= 10 ? '천재 기억력!' : 'PATTERN BROKEN',
                subtitle: '라운드 ' + round + ' (길이 ' + sequence.length + ')까지 기억했습니다.',
                meta: { rounds: Math.max(0, round - 1), padCount: padCount, reverse: isReverse },
                stats: [
                  { label: '클리어 라운드', value: Math.max(0, round - 1) },
                  { label: '최대 패턴 길이', value: sequence.length },
                  { label: '모드', value: padCount + '패드' + (isReverse ? ' 역순' : '') }
                ]
              });
            }
          }
        }

        rafId = requestAnimationFrame(loop);
      }

      function resetGame() {
        sequence = [];
        inputIdx = 0;
        round = 0;
        score = 0;
        showIdx = 0;
        phaseTimer = 0;
        phase = 'idle';
        paused = false;
        padLitRemaining.fill(0);
        for (let i = 0; i < padCount; i++) padBtns[i].classList.remove('lit', 'wrong');
        startBtn.classList.remove('hidden');
        statusEl.textContent = '시작 버튼 또는 SPACE를 누르세요';
        statusEl.className = 'mem-status-pill';
        hud.onPauseChange(false);
        updateHud();
        syncProgressDots();
      }

      function beginGame() {
        if (phase !== 'idle') return;
        Arcade.Audio.unlock();
        Arcade.Audio.playStart();
        hud.notifyStart();
        startNextRound();
      }

      function onGridClick(e) {
        const btn = e.target.closest('.mem-pad');
        if (!btn) return;
        handlePadInput(Number(btn.dataset.pad));
      }

      function onKeyDown(e) {
        if (phase === 'over' || phase === 'fail_wait' || paused) return;
        if (e.code === 'Space' && phase === 'idle') {
          e.preventDefault();
          beginGame();
          return;
        }
        if (phase === 'input' && !e.repeat) {
          const m = /^Digit([1-9])$/.exec(e.code);
          if (m) {
            const idx = Number(m[1]) - 1;
            if (idx >= 0 && idx < padCount) {
              e.preventDefault();
              handlePadInput(idx);
            }
          }
        }
      }

      startBtn.addEventListener('click', beginGame);
      gridEl.addEventListener('click', onGridClick);
      window.addEventListener('keydown', onKeyDown);

      resetGame();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (phase === 'over' || phase === 'idle' || phase === 'fail_wait') return;
          paused = !paused;
          hud.onPauseChange(paused);
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          cancelAnimationFrame(rafId);
          startBtn.removeEventListener('click', beginGame);
          gridEl.removeEventListener('click', onGridClick);
          window.removeEventListener('keydown', onKeyDown);
        }
      };
    }
  };
})();
