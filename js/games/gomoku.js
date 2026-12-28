(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const LOGICAL = 500;
  const DR = [1, 0, 1, 1];
  const DC = [0, 1, 1, -1];
  // Reusable zero-GC AI scratch buffers (max 15x15 = 225)
  const candMask = new Uint8Array(225);
  const candR = new Int8Array(225);
  const candC = new Int8Array(225);

  function checkFive(board, N, r, c, player) {
    for (let d = 0; d < 4; d++) {
      const dr = DR[d];
      const dc = DC[d];
      let sr = r, sc = c;
      while (sr - dr >= 0 && sr - dr < N && sc - dc >= 0 && sc - dc < N && board[(sr - dr) * N + (sc - dc)] === player) {
        sr -= dr; sc -= dc;
      }
      let er = r, ec = c;
      while (er + dr >= 0 && er + dr < N && ec + dc >= 0 && ec + dc < N && board[(er + dr) * N + (ec + dc)] === player) {
        er += dr; ec += dc;
      }
      const len = Math.max(Math.abs(er - sr), Math.abs(ec - sc)) + 1;
      if (len >= 5) {
        return { sr: sr, sc: sc, er: er, ec: ec };
      }
    }
    return null;
  }

  // Score how strong placing `player` at (r, c) is along all 4 axes
  function scoreSpot(board, N, r, c, player) {
    let total = 0;
    let openThrees = 0;
    let fours = 0;

    for (let d = 0; d < 4; d++) {
      const dr = DR[d];
      const dc = DC[d];
      let cnt = 1;
      let openEnds = 0;

      // Forward
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] === player) {
        cnt++; nr += dr; nc += dc;
      }
      if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] === 0) openEnds++;

      // Backward
      nr = r - dr; nc = c - dc;
      while (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] === player) {
        cnt++; nr -= dr; nc -= dc;
      }
      if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] === 0) openEnds++;

      if (cnt >= 5) return 1000000;
      if (cnt === 4 && openEnds === 2) { total += 120000; fours++; }
      else if (cnt === 4 && openEnds === 1) { total += 14000; fours++; }
      else if (cnt === 3 && openEnds === 2) { total += 8500; openThrees++; }
      else if (cnt === 3 && openEnds === 1) total += 750;
      else if (cnt === 2 && openEnds === 2) total += 420;
      else if (cnt === 2 && openEnds === 1) total += 65;
      else if (cnt === 1 && openEnds === 2) total += 18;
    }

    // Double-three / four-three fork bonuses!
    if (fours >= 2) total += 95000;
    else if (fours >= 1 && openThrees >= 1) total += 70000;
    else if (openThrees >= 2) total += 40000;

    return total;
  }

  function pickAiSpot(board, N, aiPlayer, diff) {
    const opp = 3 - aiPlayer;
    const center = Math.floor(N / 2);
    const totalCells = N * N;
    let anyStone = false;
    let candCount = 0;
    candMask.fill(0, 0, totalCells);

    // Mark only empty cells within Chebyshev distance 2 of placed stones (zero heap allocations!)
    for (let r = 0; r < N; r++) {
      const rowOff = r * N;
      for (let c = 0; c < N; c++) {
        if (board[rowOff + c] === 0) continue;
        anyStone = true;
        const rMin = r > 2 ? r - 2 : 0;
        const rMax = r + 2 < N ? r + 2 : N - 1;
        const cMin = c > 2 ? c - 2 : 0;
        const cMax = c + 2 < N ? c + 2 : N - 1;
        for (let nr = rMin; nr <= rMax; nr++) {
          const nRowOff = nr * N;
          for (let nc = cMin; nc <= cMax; nc++) {
            const idx = nRowOff + nc;
            if (board[idx] === 0 && candMask[idx] === 0) {
              candMask[idx] = 1;
              candR[candCount] = nr;
              candC[candCount] = nc;
              candCount++;
            }
          }
        }
      }
    }

    if (!anyStone) return [center, center];
    if (candCount === 0) return null;

    let bestR = candR[0];
    let bestC = candC[0];
    let bestScore = -1;

    for (let i = 0; i < candCount; i++) {
      const r = candR[i];
      const c = candC[i];
      const atk = scoreSpot(board, N, r, c, aiPlayer);
      const def = scoreSpot(board, N, r, c, opp);
      const centerBonus = Math.max(0, 12 - (Math.abs(r - center) + Math.abs(c - center)));

      let s;
      if (diff === 'easy') {
        s = (atk >= 1000000 ? atk : atk * 0.55) + (def >= 1000000 ? def * 0.9 : def * 0.45) + centerBonus + Math.random() * 650;
      } else if (diff === 'normal') {
        s = atk + def * 0.92 + centerBonus + Math.random() * 40;
      } else {
        const defWeight = def >= 1000000 ? 0.98 : def >= 120000 ? 0.95 : 0.92;
        s = atk * 1.05 + def * defWeight + centerBonus * 2 + Math.random() * 6;
      }

      if (s > bestScore) {
        bestScore = s;
        bestR = r;
        bestC = c;
      }
    }
    return [bestR, bestC];
  }

  window.Arcade.Games.gomoku = {
    meta: {
      id: 'gomoku',
      title: '네온 오목',
      subtitle: 'NEON GOMOKU',
      tag: '전략 · 2P',
      accent: '#f472b6',
      accentRgb: '244, 114, 182',
      description: '가로·세로·대각선으로 5개의 네온 스톤을 먼저 연결하세요! 3단계 위협탐지 AI 및 2P 대전 지원.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<path d="M5 14h18M14 5v18" stroke="rgba(244,114,182,0.45)" stroke-width="1.4"/>' +
        '<circle cx="8" cy="8" r="2.8" fill="#38bdf8"/>' +
        '<circle cx="14" cy="14" r="2.8" fill="currentColor"/>' +
        '<circle cx="20" cy="20" r="2.8" fill="currentColor"/>' +
        '<circle cx="20" cy="8" r="2.8" fill="#38bdf8"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('gomoku', config)
        : { mode: 'normal', boardSize: '13', firstTurn: 'player' };

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const is2P = cfg.mode === '2p';
      const aiDiff = is2P ? 'normal' : cfg.mode;
      const N = Number(cfg.boardSize) === 15 ? 15 : 13;
      const aiFirst = !is2P && cfg.firstTurn === 'ai';
      const humanPlayer = aiFirst ? 2 : 1; // 1 = Cyan, 2 = Pink
      const aiPlayer = 3 - humanPlayer;
      const scoreMult = aiDiff === 'hard' ? 1.6 : aiDiff === 'easy' ? 0.85 : 1.0;

      const modeLbl = is2P ? '2P 로컬 대전' : aiDiff === 'easy' ? 'AI 쉬움' : aiDiff === 'hard' ? 'AI 어려움 (1.6x)' : 'AI 보통';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">' + modeLbl + ' · ' + N + '×' + N + ' ·</span>' +
            '<span id="gom-turn" class="rev-turn-pill cyan">시안 차례</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<button id="gom-undo" class="btn btn-ghost btn-sm btn-pill" type="button">↩ 무르기 (Z)</button>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="500" height="500"></canvas>';

      const canvas = stageEl.querySelector('canvas');
      const turnEl = stageEl.querySelector('#gom-turn');
      const undoBtn = stageEl.querySelector('#gom-undo');
      const ctx = GFX.setupCanvas(canvas, LOGICAL, LOGICAL, 'min(100%, 490px)');

      const PAD = 24;
      const STEP = (LOGICAL - PAD * 2) / (N - 1);
      const STONE_R = Math.min(14, STEP * 0.43);

      // Pre-bake cyan & pink stone sprites (glow + specular highlight in 1 blit!)
      const STONE_HALF = Math.ceil(STONE_R * 2.4 + 4);
      const STONE_SZ = STONE_HALF * 2;
      function bakeStoneSprite(color, hiColor) {
        return GFX.createSprite(STONE_SZ, STONE_SZ, function (c) {
          GFX.drawGlowDot(c, STONE_HALF, STONE_HALF, color, STONE_R, false);
          c.fillStyle = hiColor;
          c.beginPath();
          c.arc(STONE_HALF - STONE_R * 0.28, STONE_HALF - STONE_R * 0.28, STONE_R * 0.25, 0, Math.PI * 2);
          c.fill();
        });
      }
      const cyanStone = bakeStoneSprite('#38bdf8', '#e0f2fe');
      const pinkStone = bakeStoneSprite('#f472b6', '#fce7f3');

      // Bake Go grid lines & star points once!
      const bgLayer = GFX.createLayer(LOGICAL, LOGICAL, function (c) {
        c.fillStyle = '#080c1c';
        c.fillRect(0, 0, LOGICAL, LOGICAL);
        c.strokeStyle = 'rgba(244, 114, 182, 0.24)';
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 0; i < N; i++) {
          const p = PAD + i * STEP;
          c.moveTo(PAD, p); c.lineTo(LOGICAL - PAD, p);
          c.moveTo(p, PAD); c.lineTo(p, LOGICAL - PAD);
        }
        c.stroke();

        // Star points (화점)
        const mid = Math.floor(N / 2);
        const stars = [
          [3, 3], [3, N - 4], [N - 4, 3], [N - 4, N - 4], [mid, mid]
        ];
        c.fillStyle = 'rgba(244, 114, 182, 0.55)';
        stars.forEach(function (pt) {
          c.beginPath();
          c.arc(PAD + pt[1] * STEP, PAD + pt[0] * STEP, 3.2, 0, Math.PI * 2);
          c.fill();
        });
      });

      hud.setControlsHint(
        isMob
          ? '<span>교차점을 터치해 네온 스톤을 놓아 5목을 완성하세요!</span>'
          : '<span>바둑판 교차점을 클릭해 5목을 먼저 연결하세요 · <kbd>Z</kbd> 한 수 무르기</span>'
      );

      let board = new Int8Array(N * N);
      let history = [];
      let turn = 1;
      let winLine = null;
      let hoverPos = null;
      let aiTimer = null;
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;

      function clearAiTimer() {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      }

      function updateUi() {
        const turnName = over
          ? '대국 종료'
          : is2P
            ? (turn === 1 ? '1P 시안 차례' : '2P 핑크 차례')
            : (turn === humanPlayer ? '내 차례' : 'AI 생각 중...');
        turnEl.textContent = turnName;
        turnEl.className = 'rev-turn-pill ' + (turn === 1 ? 'cyan' : 'magenta');

        undoBtn.disabled = history.length === 0 || over || (!is2P && turn !== humanPlayer);
        undoBtn.style.opacity = undoBtn.disabled ? '0.45' : '1';

        hud.setScore(Math.round(history.length * 15 * scoreMult));
        hud.setExtra('MOVES', history.length);
        hud.setExtra2('TURN', turn === 1 ? 'CYAN' : 'PINK');
      }

      function draw() {
        ctx.drawImage(bgLayer, 0, 0);

        // Hover preview (PC only)
        if (!isMob && hoverPos && !over && !paused && (is2P || turn === humanPlayer)) {
          const hr = hoverPos[0], hc = hoverPos[1];
          if (board[hr * N + hc] === 0) {
            ctx.globalAlpha = 0.35;
            ctx.fillStyle = turn === 1 ? '#38bdf8' : '#f472b6';
            ctx.beginPath();
            ctx.arc(PAD + hc * STEP, PAD + hr * STEP, STONE_R, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        // Placed stones (1 pre-baked drawImage blit per stone!)
        for (let r = 0; r < N; r++) {
          const rowOff = r * N;
          const y = PAD + r * STEP - STONE_HALF;
          for (let c = 0; c < N; c++) {
            const v = board[rowOff + c];
            if (!v) continue;
            ctx.drawImage(v === 1 ? cyanStone : pinkStone, PAD + c * STEP - STONE_HALF, y);
          }
        }

        // Highlight latest move
        if (history.length > 0) {
          const last = history[history.length - 1];
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(PAD + last.c * STEP, PAD + last.r * STEP, STONE_R + 3, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Winning 5-in-a-row beam
        if (winLine) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(PAD + winLine.sc * STEP, PAD + winLine.sr * STEP);
          ctx.lineTo(PAD + winLine.ec * STEP, PAD + winLine.er * STEP);
          ctx.stroke();
        }
      }

      function placeStone(r, c) {
        if (over || paused || r < 0 || r >= N || c < 0 || c >= N) return false;
        if (board[r * N + c] !== 0) return false;

        if (!started) {
          started = true;
          hud.notifyStart();
        }

        board[r * N + c] = turn;
        history.push({ r: r, c: c, p: turn });
        Arcade.Audio.playClick();

        const five = checkFive(board, N, r, c, turn);
        if (five) {
          winLine = five;
          over = true;
          const winner = turn;
          const humanWon = is2P || winner === humanPlayer;
          const finalScore = humanWon
            ? Math.round((Math.max(250, 950 - history.length * 10)) * scoreMult)
            : Math.round(history.length * 12);

          updateUi();
          draw();
          if (humanWon) Arcade.Audio.playWin();
          else Arcade.Audio.playGameOver();

          hud.onGameOver({
            score: finalScore,
            won: humanWon,
            title: is2P
              ? (winner === 1 ? '1P 시안 오목 승리!' : '2P 핑크 오목 승리!')
              : (humanWon ? '오목 완성! 승리!' : 'AI 오목 승리'),
            subtitle: history.length + '수 만에 승부가 결정되었습니다! (' + modeLbl + ')',
            meta: { won: !is2P && humanWon, moves: history.length, diff: aiDiff },
            stats: [
              { label: '총 착수', value: history.length + '수' },
              { label: '보드', value: N + '×' + N },
              { label: '모드', value: modeLbl }
            ]
          });
          return true;
        }

        if (history.length >= N * N) {
          over = true;
          updateUi();
          draw();
          Arcade.Audio.playWin();
          hud.onGameOver({
            score: 200,
            won: true,
            title: '무승부!',
            subtitle: '바둑판이 모두 채워졌습니다.',
            meta: { won: false, moves: history.length, diff: aiDiff }
          });
          return true;
        }

        turn = 3 - turn;
        updateUi();
        draw();

        if (!is2P && turn === aiPlayer) {
          scheduleAi();
        }
        return true;
      }

      function scheduleAi() {
        clearAiTimer();
        aiTimer = setTimeout(function () {
          aiTimer = null;
          if (destroyed || over || paused || turn !== aiPlayer) return;
          const spot = pickAiSpot(board, N, aiPlayer, aiDiff);
          if (spot) placeStone(spot[0], spot[1]);
        }, 300);
      }

      function undo() {
        if (history.length === 0 || over || paused) return;
        if (!is2P && turn !== humanPlayer) return;
        clearAiTimer();
        const steps = is2P ? 1 : (history.length >= 2 ? 2 : 1);
        for (let i = 0; i < steps && history.length > 0; i++) {
          const last = history.pop();
          board[last.r * N + last.c] = 0;
          turn = last.p;
        }
        Arcade.Audio.playClick();
        updateUi();
        draw();
      }

      function resetGame() {
        clearAiTimer();
        board.fill(0);
        history = [];
        turn = 1;
        winLine = null;
        hoverPos = null;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        updateUi();
        draw();
        if (!is2P && turn === aiPlayer) scheduleAi();
      }

      function clientToGrid(e) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width) return null;
        const x = ((e.clientX - rect.left) / rect.width) * LOGICAL;
        const y = ((e.clientY - rect.top) / rect.height) * LOGICAL;
        const c = Math.round((x - PAD) / STEP);
        const r = Math.round((y - PAD) / STEP);
        if (r < 0 || r >= N || c < 0 || c >= N) return null;
        return [r, c];
      }

      function onPointerMove(e) {
        if (isMob || e.pointerType === 'touch' || over || paused) return;
        const pos = clientToGrid(e);
        if (!pos && !hoverPos) return;
        if (pos && hoverPos && pos[0] === hoverPos[0] && pos[1] === hoverPos[1]) return;
        hoverPos = pos;
        draw();
      }

      function onPointerLeave() {
        if (hoverPos) { hoverPos = null; draw(); }
      }

      function onPointerDown(e) {
        if (over || paused) return;
        if (!is2P && turn !== humanPlayer) return;
        const pos = clientToGrid(e);
        if (pos) placeStone(pos[0], pos[1]);
      }

      function onKeyDown(e) {
        if (e.code === 'KeyZ' && !over && !paused) {
          e.preventDefault();
          undo();
        }
      }

      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerleave', onPointerLeave);
      canvas.addEventListener('pointerdown', onPointerDown);
      undoBtn.addEventListener('click', undo);
      window.addEventListener('keydown', onKeyDown);

      resetGame();

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over) return;
          paused = !paused;
          hud.onPauseChange(paused);
          if (!paused && !is2P && turn === aiPlayer) scheduleAi();
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          clearAiTimer();
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          canvas.removeEventListener('pointerdown', onPointerDown);
          undoBtn.removeEventListener('click', undo);
          window.removeEventListener('keydown', onKeyDown);
        }
      };
    }
  };
})();
