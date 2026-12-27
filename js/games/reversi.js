(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const N = 8;
  const DR = [-1, -1, -1, 0, 0, 1, 1, 1];
  const DC = [-1, 0, 1, -1, 1, -1, 0, 1];

  // Flat 64-element positional weight table
  const WEIGHTS = new Int16Array([
    100, -25, 14,  8,  8, 14, -25, 100,
    -25, -45, -4, -2, -2, -4, -45, -25,
     14,  -4,  8,  3,  3,  8,  -4,  14,
      8,  -2,  3,  1,  1,  3,  -2,   8,
      8,  -2,  3,  1,  1,  3,  -2,   8,
     14,  -4,  8,  3,  3,  8,  -4,  14,
    -25, -45, -4, -2, -2, -4, -45, -25,
    100, -25, 14,  8,  8, 14, -25, 100
  ]);

  // Flat Int8Array(64) flip collector (reusable scratch buffer for zero-GC AI!)
  function collectFlips(board, pos, player, out) {
    out.length = 0;
    if (board[pos] !== 0) return 0;
    const r0 = pos >> 3;
    const c0 = pos & 7;
    const opp = 3 - player;
    for (let d = 0; d < 8; d++) {
      const dr = DR[d];
      const dc = DC[d];
      let r = r0 + dr;
      let c = c0 + dc;
      let count = 0;
      while (r >= 0 && r < N && c >= 0 && c < N && board[(r << 3) | c] === opp) {
        count++;
        r += dr;
        c += dc;
      }
      if (count > 0 && r >= 0 && r < N && c >= 0 && c < N && board[(r << 3) | c] === player) {
        let rr = r0 + dr;
        let cc = c0 + dc;
        for (let k = 0; k < count; k++) {
          out.push((rr << 3) | cc);
          rr += dr;
          cc += dc;
        }
      }
    }
    return out.length;
  }

  // Zero-allocation legality check for fast mobility counting
  function isLegalMove(board, pos, player) {
    if (board[pos] !== 0) return false;
    const r0 = pos >> 3;
    const c0 = pos & 7;
    const opp = 3 - player;
    for (let d = 0; d < 8; d++) {
      const dr = DR[d];
      const dc = DC[d];
      let r = r0 + dr;
      let c = c0 + dc;
      if (r < 0 || r >= N || c < 0 || c >= N || board[(r << 3) | c] !== opp) continue;
      r += dr;
      c += dc;
      while (r >= 0 && r < N && c >= 0 && c < N) {
        const v = board[(r << 3) | c];
        if (v === player) return true;
        if (v === 0) break;
        r += dr;
        c += dc;
      }
    }
    return false;
  }

  function getValidMovePositions(board, player) {
    const moves = [];
    for (let i = 0; i < 64; i++) {
      if (isLegalMove(board, i, player)) moves.push(i);
    }
    return moves;
  }

  function applyMoveInPlace(board, pos, player, flipList) {
    collectFlips(board, pos, player, flipList);
    board[pos] = player;
    for (let i = 0; i < flipList.length; i++) {
      board[flipList[i]] = player;
    }
  }

  function undoMoveInPlace(board, pos, player, flipList) {
    const opp = 3 - player;
    board[pos] = 0;
    for (let i = 0; i < flipList.length; i++) {
      board[flipList[i]] = opp;
    }
  }

  // Fast zero-allocation evaluation using Int8Array(64)
  function evaluate(board, aiPlayer) {
    const opp = 3 - aiPlayer;
    let score = 0;
    let aiCnt = 0;
    let oppCnt = 0;
    let empties = 0;
    let aiMob = 0;
    let oppMob = 0;

    for (let i = 0; i < 64; i++) {
      const v = board[i];
      if (v === aiPlayer) { score += WEIGHTS[i]; aiCnt++; }
      else if (v === opp) { score -= WEIGHTS[i]; oppCnt++; }
      else {
        empties++;
        if (isLegalMove(board, i, aiPlayer)) aiMob++;
        if (isLegalMove(board, i, opp)) oppMob++;
      }
    }

    if (empties === 0) return (aiCnt - oppCnt) * 1000;
    score += (aiMob - oppMob) * 12;
    if (empties < 14) score += (aiCnt - oppCnt) * 18;
    return score;
  }

  // In-place make/unmake Alpha-Beta search with corner-first move ordering
  function alphabeta(board, depth, alpha, beta, curPlayer, aiPlayer) {
    if (depth === 0) return evaluate(board, aiPlayer);

    const moves = getValidMovePositions(board, curPlayer);
    if (moves.length === 0) {
      let oppHasMove = false;
      const opp = 3 - curPlayer;
      for (let i = 0; i < 64; i++) {
        if (isLegalMove(board, i, opp)) { oppHasMove = true; break; }
      }
      if (!oppHasMove) return evaluate(board, aiPlayer);
      return alphabeta(board, depth - 1, alpha, beta, opp, aiPlayer);
    }

    // Order high-weight squares (corners/edges) first for superior alpha-beta pruning
    moves.sort(function (a, b) { return WEIGHTS[b] - WEIGHTS[a]; });

    const flips = [];
    const maximizing = curPlayer === aiPlayer;
    if (maximizing) {
      let best = -1e9;
      for (let i = 0; i < moves.length; i++) {
        const pos = moves[i];
        applyMoveInPlace(board, pos, curPlayer, flips);
        const val = alphabeta(board, depth - 1, alpha, beta, 3 - curPlayer, aiPlayer);
        undoMoveInPlace(board, pos, curPlayer, flips);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = 1e9;
      for (let i = 0; i < moves.length; i++) {
        const pos = moves[i];
        applyMoveInPlace(board, pos, curPlayer, flips);
        const val = alphabeta(board, depth - 1, alpha, beta, 3 - curPlayer, aiPlayer);
        undoMoveInPlace(board, pos, curPlayer, flips);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function pickAiMove(board, aiPlayer, diff) {
    const moves = getValidMovePositions(board, aiPlayer);
    if (moves.length === 0) return -1;

    if (diff === 'easy') {
      for (let i = 0; i < moves.length; i++) {
        const p = moves[i];
        if ((p === 0 || p === 7 || p === 56 || p === 63) && Math.random() < 0.7) return p;
      }
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const flips = [];
    if (diff === 'normal') {
      let best = moves[0];
      let bestScore = -1e9;
      for (let i = 0; i < moves.length; i++) {
        const p = moves[i];
        const fc = collectFlips(board, p, aiPlayer, flips);
        const s = WEIGHTS[p] + fc * 3 + (Math.random() - 0.5) * 6;
        if (s > bestScore) { bestScore = s; best = p; }
      }
      return best;
    }

    // Hard: 4-ply in-place Alpha-Beta (fast & zero board clones!)
    moves.sort(function (a, b) { return WEIGHTS[b] - WEIGHTS[a]; });
    let best = moves[0];
    let bestScore = -1e9;
    const work = new Int8Array(board);
    for (let i = 0; i < moves.length; i++) {
      const p = moves[i];
      applyMoveInPlace(work, p, aiPlayer, flips);
      const val = alphabeta(work, 3, -1e9, 1e9, 3 - aiPlayer, aiPlayer);
      undoMoveInPlace(work, p, aiPlayer, flips);
      if (val > bestScore) { bestScore = val; best = p; }
    }
    return best;
  }

  window.Arcade.Games.reversi = {
    meta: {
      id: 'reversi',
      title: '네온 오셀로',
      subtitle: 'NEON REVERSI',
      tag: '전략 · 2P',
      accent: '#d946ef',
      accentRgb: '217, 70, 239',
      description: '상대 디스크를 사이에 두고 뒤집어 보드를 장악하세요! 3단계 전략 AI 및 2인 로컬 대전 지원.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="3" y="3" width="22" height="22" rx="4" stroke="rgba(217,70,239,0.5)" stroke-width="1.6"/>' +
        '<circle cx="10.5" cy="10.5" r="3.6" fill="#38bdf8"/>' +
        '<circle cx="17.5" cy="10.5" r="3.6" fill="currentColor"/>' +
        '<circle cx="10.5" cy="17.5" r="3.6" fill="currentColor"/>' +
        '<circle cx="17.5" cy="17.5" r="3.6" fill="#38bdf8"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('reversi', config)
        : { mode: 'normal', hints: 'on', firstTurn: 'player' };

      const is2P = cfg.mode === '2p';
      const aiDiff = is2P ? 'normal' : cfg.mode;
      const showHints = cfg.hints !== 'off';
      const aiPlaysFirst = !is2P && cfg.firstTurn === 'ai';
      const humanPlayer = aiPlaysFirst ? 2 : 1;
      const aiPlayer = 3 - humanPlayer;
      const scoreMult = aiDiff === 'hard' ? 1.6 : aiDiff === 'easy' ? 0.85 : 1.0;

      const modeLabel = is2P ? '2P 로컬 대전' : aiDiff === 'easy' ? 'AI 쉬움' : aiDiff === 'hard' ? 'AI 어려움 (1.6x)' : 'AI 보통';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">' + modeLabel + ' ·</span>' +
            '<span id="rev-turn" class="rev-turn-pill">시안 차례</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<button id="rev-undo" class="btn btn-ghost btn-sm btn-pill" type="button">↩ 되돌리기 (Z)</button>' +
          '</div>' +
        '</div>' +
        '<div class="rev-wrap">' +
          '<div class="rev-scorebar">' +
            '<div class="rev-side rev-p1"><span class="rev-dot cyan"></span><span>' + (is2P ? '1P 시안' : humanPlayer === 1 ? '나 (시안)' : 'AI (시안)') + '</span><strong id="rev-c1" class="tabular">2</strong></div>' +
            '<div class="rev-meter"><div id="rev-meter-fill" class="rev-meter-fill" style="width:50%"></div></div>' +
            '<div class="rev-side rev-p2"><strong id="rev-c2" class="tabular">2</strong><span>' + (is2P ? '2P 마젠타' : humanPlayer === 2 ? '나 (마젠타)' : 'AI (마젠타)') + '</span><span class="rev-dot magenta"></span></div>' +
          '</div>' +
          '<div id="rev-board" class="rev-board"></div>' +
        '</div>';

      const boardEl = stageEl.querySelector('#rev-board');
      const turnEl = stageEl.querySelector('#rev-turn');
      const c1El = stageEl.querySelector('#rev-c1');
      const c2El = stageEl.querySelector('#rev-c2');
      const meterEl = stageEl.querySelector('#rev-meter-fill');
      const undoBtn = stageEl.querySelector('#rev-undo');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>반짝이는 칸을 터치해 상대 디스크를 뒤집으세요!</span><span>모서리 4칸을 먼저 차지하면 유리합니다</span>'
          : '<span>반짝이는 점(착수 가능 칸)을 클릭해 상대 디스크를 뒤집으세요</span>' +
            '<span>모서리 4칸은 절대 뒤집히지 않는 핵심 요충지입니다! · <kbd>Z</kbd> 되돌리기</span>'
      );

      // Build 64 persistent cells + persistent inner piece spans (ZERO innerHTML reparsing during play!)
      const cellEls = [];
      const pieceEls = [];
      const prevCellClass = new Array(64).fill('');
      const prevPieceClass = new Array(64).fill('');
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 64; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rev-cell';
        btn.dataset.pos = String(i);
        const piece = document.createElement('span');
        piece.className = 'hidden';
        btn.appendChild(piece);
        frag.appendChild(btn);
        cellEls.push(btn);
        pieceEls.push(piece);
      }
      boardEl.appendChild(frag);

      let board = new Int8Array(64);
      let turn = 1;
      let undoStack = [];
      let lastMovePos = -1;
      const flippedMask = new Uint8Array(64);
      const validMask = new Uint8Array(64);
      const flipScratch = [];
      let aiTimer = null;
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;

      function clearAiTimer() {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      }

      function countDiscs() {
        let p1 = 0, p2 = 0;
        for (let i = 0; i < 64; i++) {
          if (board[i] === 1) p1++;
          else if (board[i] === 2) p2++;
        }
        return { p1: p1, p2: p2 };
      }

      function computeScore(counts) {
        if (is2P) return Math.max(counts.p1, counts.p2) * 20;
        const my = humanPlayer === 1 ? counts.p1 : counts.p2;
        const opp = humanPlayer === 1 ? counts.p2 : counts.p1;
        return Math.max(0, Math.round((my * 18 + Math.max(0, my - opp) * 12) * scoreMult));
      }

      function renderBoard() {
        const counts = countDiscs();
        const total = Math.max(1, counts.p1 + counts.p2);
        c1El.textContent = String(counts.p1);
        c2El.textContent = String(counts.p2);
        meterEl.style.width = ((counts.p1 / total) * 100).toFixed(1) + '%';

        validMask.fill(0);
        const isHumanTurn = is2P || turn === humanPlayer;
        if (!over && showHints && isHumanTurn) {
          for (let i = 0; i < 64; i++) {
            if (isLegalMove(board, i, turn)) validMask[i] = 1;
          }
        }

        const turnCol = turn === 1 ? 'cyan' : 'magenta';
        for (let i = 0; i < 64; i++) {
          const v = board[i];
          const cCls = 'rev-cell' + (i === lastMovePos ? ' is-last' : '') + (validMask[i] ? ' is-valid' : '');
          if (prevCellClass[i] !== cCls) {
            prevCellClass[i] = cCls;
            cellEls[i].className = cCls;
          }

          let pCls = 'hidden';
          if (v === 1 || v === 2) {
            pCls = 'rev-disc ' + (v === 1 ? 'cyan' : 'magenta') + (flippedMask[i] ? ' flipped' : '');
          } else if (validMask[i]) {
            pCls = 'rev-hint-dot ' + turnCol;
          }
          if (prevPieceClass[i] !== pCls) {
            prevPieceClass[i] = pCls;
            pieceEls[i].className = pCls;
          }
        }

        const turnName = is2P
          ? (turn === 1 ? '1P 시안 차례' : '2P 마젠타 차례')
          : (turn === humanPlayer ? '내 차례' : 'AI 생각 중...');
        turnEl.textContent = over ? '경기 종료' : turnName;
        turnEl.className = 'rev-turn-pill ' + turnCol;

        undoBtn.disabled = undoStack.length === 0 || over || (!is2P && turn !== humanPlayer);
        undoBtn.style.opacity = undoBtn.disabled ? '0.45' : '1';

        hud.setScore(computeScore(counts));
        hud.setExtra('CYAN', counts.p1);
        hud.setExtra2('MAGENTA', counts.p2);
      }

      function finishGame() {
        over = true;
        clearAiTimer();
        const counts = countDiscs();
        const my = is2P ? counts.p1 : (humanPlayer === 1 ? counts.p1 : counts.p2);
        const opp = is2P ? counts.p2 : (humanPlayer === 1 ? counts.p2 : counts.p1);
        const won = my > opp;
        const draw = my === opp;
        let finalScore = computeScore(counts);
        if (!is2P && won) finalScore += Math.round(350 * scoreMult);

        renderBoard();
        if (won || draw || is2P) Arcade.Audio.playWin();
        else Arcade.Audio.playGameOver();

        hud.onGameOver({
          score: finalScore,
          won: is2P ? true : won,
          title: is2P
            ? (draw ? '무승부!' : counts.p1 > counts.p2 ? '1P 시안 승리!' : '2P 마젠타 승리!')
            : (draw ? '무승부!' : won ? '승리했습니다!' : 'AI 승리'),
          subtitle: '최종 디스크 시안 ' + counts.p1 + ' : ' + counts.p2 + ' 마젠타',
          meta: { won: !is2P && won, diff: aiDiff, discs: my },
          stats: [
            { label: '시안', value: counts.p1 },
            { label: '마젠타', value: counts.p2 },
            { label: '모드', value: modeLabel }
          ]
        });
      }

      function hasAnyLegal(player) {
        for (let i = 0; i < 64; i++) {
          if (isLegalMove(board, i, player)) return true;
        }
        return false;
      }

      function advanceTurn() {
        if (hasAnyLegal(turn)) {
          renderBoard();
          if (!is2P && turn === aiPlayer && !over && !paused) scheduleAiMove();
          return;
        }

        const other = 3 - turn;
        if (!hasAnyLegal(other)) {
          finishGame();
          return;
        }
        hud.showToast((turn === 1 ? '시안' : '마젠타') + ' 착수 불가 → 턴이 넘어갑니다!', 'info');
        turn = other;
        renderBoard();
        if (!is2P && turn === aiPlayer && !over && !paused) scheduleAiMove();
      }

      function executeMove(pos, isAi) {
        const count = collectFlips(board, pos, turn, flipScratch);
        if (count === 0) return false;

        if (!started) {
          started = true;
          hud.notifyStart();
        }
        if (!isAi) {
          undoStack.push({ board: new Int8Array(board), turn: turn, lastMovePos: lastMovePos });
          if (undoStack.length > 10) undoStack.shift();
        }

        board[pos] = turn;
        flippedMask.fill(0);
        for (let i = 0; i < count; i++) {
          const fp = flipScratch[i];
          board[fp] = turn;
          flippedMask[fp] = 1;
        }
        lastMovePos = pos;

        if (count >= 4) Arcade.Audio.playBonus();
        else Arcade.Audio.playMerge(Math.pow(2, Math.min(8, count + 1)));

        turn = 3 - turn;
        advanceTurn();
        return true;
      }

      function scheduleAiMove() {
        clearAiTimer();
        aiTimer = setTimeout(function () {
          aiTimer = null;
          if (destroyed || over || paused || turn !== aiPlayer) return;
          const pos = pickAiMove(board, aiPlayer, aiDiff);
          if (pos >= 0) executeMove(pos, true);
          else advanceTurn();
        }, 360);
      }

      function undo() {
        if (undoStack.length === 0 || over || paused) return;
        if (!is2P && turn !== humanPlayer) return;
        clearAiTimer();
        const snap = undoStack.pop();
        board = snap.board;
        turn = snap.turn;
        lastMovePos = snap.lastMovePos;
        flippedMask.fill(0);
        Arcade.Audio.playClick();
        renderBoard();
      }

      function resetGame() {
        clearAiTimer();
        board.fill(0);
        board[27] = 2; board[28] = 1;
        board[35] = 1; board[36] = 2;
        turn = 1;
        undoStack = [];
        lastMovePos = -1;
        flippedMask.fill(0);
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        renderBoard();
        if (!is2P && turn === aiPlayer) scheduleAiMove();
      }

      function onBoardClick(e) {
        if (over || paused) return;
        if (!is2P && turn !== humanPlayer) return;
        const btn = e.target.closest('.rev-cell');
        if (!btn) return;
        executeMove(Number(btn.dataset.pos), false);
      }

      function onKeyDown(e) {
        if (e.code === 'KeyZ' && !over && !paused) {
          e.preventDefault();
          undo();
        }
      }

      boardEl.addEventListener('click', onBoardClick);
      undoBtn.addEventListener('click', undo);
      window.addEventListener('keydown', onKeyDown);

      resetGame();

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over) return;
          paused = !paused;
          hud.onPauseChange(paused);
          if (!paused && !is2P && turn === aiPlayer) scheduleAiMove();
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          clearAiTimer();
          boardEl.removeEventListener('click', onBoardClick);
          undoBtn.removeEventListener('click', undo);
          window.removeEventListener('keydown', onKeyDown);
        }
      };
    }
  };
})();
