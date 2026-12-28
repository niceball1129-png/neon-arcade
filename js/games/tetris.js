(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 520;
  const H = 520;
  const COLS = 10;
  const ROWS = 20;
  const CELL = 24;
  const BOARD_X = 140;
  const BOARD_Y = 20;
  const MAX_PARTICLES = 100;

  const SHAPES = {
    I: { color: '#38bdf8', matrix: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
    O: { color: '#fbbf24', matrix: [[1,1],[1,1]] },
    T: { color: '#a855f7', matrix: [[0,1,0],[1,1,1],[0,0,0]] },
    S: { color: '#10f5a0', matrix: [[0,1,1],[1,1,0],[0,0,0]] },
    Z: { color: '#fb7185', matrix: [[1,1,0],[0,1,1],[0,0,0]] },
    J: { color: '#60a5fa', matrix: [[1,0,0],[1,1,1],[0,0,0]] },
    L: { color: '#fb923c', matrix: [[0,0,1],[1,1,1],[0,0,0]] }
  };
  const PIECE_KEYS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  function cloneMatrix(m) {
    return m.map(function (r) { return r.slice(); });
  }

  function rotateMatrix(m, dir) {
    const n = m.length;
    const out = Array.from({ length: n }, function () { return Array(n).fill(0); });
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (dir > 0) out[c][n - 1 - r] = m[r][c];
        else out[n - 1 - c][r] = m[r][c];
      }
    }
    return out;
  }

  window.Arcade.Games.tetris = {
    meta: {
      id: 'tetris',
      title: '네온 테트리스',
      subtitle: 'NEON TETRIS',
      tag: '퍼즐',
      accent: '#06b6d4',
      accentRgb: '6, 182, 212',
      description: '7-백 랜덤, 고스트 프리뷰, 홀드(C), 하드 드롭(Space)과 콤보 보너스까지 완비한 클래식 블록 퍼즐.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="4" y="14" width="6" height="6" rx="1.2" fill="currentColor"/>' +
        '<rect x="11" y="14" width="6" height="6" rx="1.2" fill="currentColor"/>' +
        '<rect x="18" y="14" width="6" height="6" rx="1.2" fill="currentColor"/>' +
        '<rect x="11" y="7" width="6" height="6" rx="1.2" fill="#a855f7"/>' +
        '<rect x="4" y="21" width="6" height="4" rx="1" fill="#fbbf24"/>' +
        '<rect x="11" y="21" width="6" height="4" rx="1" fill="#fb7185"/>' +
        '<rect x="18" y="21" width="6" height="4" rx="1" fill="#10f5a0"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('tetris', config) : { difficulty: 'normal', ghost: 'on', hold: 'on' };
      const startLevel = cfg.difficulty === 'hard' ? 6 : cfg.difficulty === 'normal' ? 3 : 1;
      const scoreMult = cfg.difficulty === 'hard' ? 1.4 : cfg.difficulty === 'normal' ? 1.15 : 1.0;
      const showGhost = cfg.ghost !== 'off';
      const allowHold = cfg.hold !== 'off';
      const diffLbl = cfg.difficulty === 'hard' ? '어려움 (LV.6 · 1.4x)' : cfg.difficulty === 'normal' ? '보통 (LV.3)' : '쉬움 (LV.1)';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLbl + '</b> · 고스트 ' + (showGhost ? 'ON' : 'OFF') + ' · 홀드 ' + (allowHold ? 'ON' : 'OFF') + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="520" height="520"></canvas>' +
        '<div class="tetris-touch-bar" aria-label="테트리스 터치 조작">' +
          '<button class="tetris-touch-btn" data-tact="left" type="button">◀</button>' +
          '<button class="tetris-touch-btn" data-tact="rot" type="button">↻ 회전</button>' +
          '<button class="tetris-touch-btn" data-tact="right" type="button">▶</button>' +
          '<button class="tetris-touch-btn" data-tact="down" type="button">▼ 내림</button>' +
          '<button class="tetris-touch-btn is-accent" data-tact="drop" type="button">⏬ 드롭</button>' +
          (allowHold ? '<button class="tetris-touch-btn" data-tact="hold" type="button">HOLD</button>' : '<button class="tetris-touch-btn" data-tact="rotccw" type="button">↺ 역회전</button>') +
        '</div>';
      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 500px)');

      // Pre-bake block sprites per color & size (1 blit instead of 4 fillRects per cell!)
      const blockSprites = Object.create(null);
      const miniSprites = Object.create(null);
      function bakeBlockSprite(color, size) {
        return GFX.createSprite(size, size, function (c) {
          c.fillStyle = color;
          c.fillRect(1, 1, size - 2, size - 2);
          c.fillStyle = 'rgba(255,255,255,0.3)';
          c.fillRect(1, 1, size - 2, 3);
          c.fillRect(1, 1, 3, size - 2);
          c.fillStyle = 'rgba(0,0,0,0.32)';
          c.fillRect(1, size - 4, size - 2, 3);
        });
      }
      PIECE_KEYS.forEach(function (k) {
        const col = SHAPES[k].color;
        blockSprites[col] = bakeBlockSprite(col, CELL);
        miniSprites[col] = bakeBlockSprite(col, 18);
      });
      blockSprites['#ffffff'] = bakeBlockSprite('#ffffff', CELL);

      // Pre-bake static cabinet panels & 10x20 grid onto offscreen layer!
      const bgLayer = GFX.createLayer(W, H, function (c) {
        c.fillStyle = '#060914';
        c.fillRect(0, 0, W, H);

        function panel(x, y, w, h, title) {
          c.fillStyle = 'rgba(15, 22, 42, 0.88)';
          c.strokeStyle = 'rgba(148, 163, 184, 0.2)';
          c.lineWidth = 1.2;
          c.fillRect(x, y, w, h);
          c.strokeRect(x, y, w, h);
          c.fillStyle = '#94a3b8';
          c.font = '800 11px "JetBrains Mono", monospace';
          c.textAlign = 'center';
          c.fillText(title, x + w / 2, y + 18);
        }

        panel(14, 20, 112, 108, allowHold ? 'HOLD (C)' : 'HOLD OFF');
        panel(14, 144, 112, 124, 'STATUS');
        panel(394, 20, 112, 290, 'NEXT');

        c.textAlign = 'center';
        c.fillStyle = '#64748b';
        c.font = '700 10px "JetBrains Mono", monospace';
        c.fillText('SPEED', 70, 184);
        c.fillText('TETRIS', 70, 232);

        const bw = COLS * CELL;
        const bh = ROWS * CELL;
        c.fillStyle = '#090e1f';
        c.fillRect(BOARD_X, BOARD_Y, bw, bh);

        c.strokeStyle = 'rgba(148, 163, 184, 0.075)';
        c.lineWidth = 1;
        c.beginPath();
        for (let col = 1; col < COLS; col++) {
          c.moveTo(BOARD_X + col * CELL, BOARD_Y);
          c.lineTo(BOARD_X + col * CELL, BOARD_Y + bh);
        }
        for (let row = 1; row < ROWS; row++) {
          c.moveTo(BOARD_X, BOARD_Y + row * CELL);
          c.lineTo(BOARD_X + bw, BOARD_Y + row * CELL);
        }
        c.stroke();

        c.strokeStyle = 'rgba(6, 182, 212, 0.55)';
        c.lineWidth = 2;
        c.strokeRect(BOARD_X - 1, BOARD_Y - 1, bw + 2, bh + 2);
      });

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>하단 <b>터치 컨트롤러</b>로 이동·회전·드롭·홀드 조작</span><span>화면 탭(회전) · 좌우/아래 스와이프도 지원!</span>'
          : '<span><kbd>←</kbd><kbd>→</kbd> 이동 · <kbd>↓</kbd> 소프트 드롭</span>' +
            '<span><kbd>↑</kbd>/<kbd>X</kbd> 회전 · <kbd>Z</kbd> 역회전</span>' +
            '<span><kbd>Space</kbd> 하드 드롭 · <kbd>C</kbd>/<kbd>Shift</kbd> 홀드</span>'
      );

      let board = [];
      let bag = [];
      let nextQueue = [];
      let current = null;
      let holdType = null;
      let holdUsed = false;
      let cachedGhostY = 0;
      let ghostDirty = true;

      let score = 0;
      let lines = 0;
      let level = 1;
      let combo = -1;
      let tetrises = 0;
      let dropAcc = 0;
      let lockTimer = 0;
      let clearingRows = [];
      let clearFlash = 0;
      let particles = [];
      let popups = [];
      let shakeTime = 0;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function emptyBoard() {
        return Array.from({ length: ROWS }, function () {
          return Array(COLS).fill(null);
        });
      }

      function refillBag() {
        const next = PIECE_KEYS.slice();
        for (let i = next.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
        }
        bag = bag.concat(next);
      }

      function pullFromQueue() {
        while (nextQueue.length < 4) {
          if (bag.length === 0) refillBag();
          nextQueue.push(bag.shift());
        }
        const type = nextQueue.shift();
        while (nextQueue.length < 4) {
          if (bag.length === 0) refillBag();
          nextQueue.push(bag.shift());
        }
        return type;
      }

      function makePiece(type) {
        const def = SHAPES[type];
        const m = cloneMatrix(def.matrix);
        return {
          type: type,
          color: def.color,
          matrix: m,
          x: Math.floor((COLS - m[0].length) / 2),
          y: type === 'I' ? -1 : 0
        };
      }

      function collides(piece, ox, oy, testMatrix) {
        const m = testMatrix || piece.matrix;
        for (let r = 0; r < m.length; r++) {
          for (let c = 0; c < m[r].length; c++) {
            if (!m[r][c]) continue;
            const nx = piece.x + c + ox;
            const ny = piece.y + r + oy;
            if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
            if (ny >= 0 && board[ny][nx]) return true;
          }
        }
        return false;
      }

      function getDropInterval() {
        return Math.max(0.08, 0.78 * Math.pow(0.86, level - 1));
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('LEVEL', level);
        hud.setExtra2('LINES', lines);
      }

      function addPopup(text, color, y) {
        popups.push({
          x: BOARD_X + (COLS * CELL) / 2,
          y: y || BOARD_Y + 180,
          text: text,
          color: color,
          life: 0.9,
          maxLife: 0.9
        });
      }

      function spawnRowParticles(rowIdx) {
        const y = BOARD_Y + (rowIdx + 0.5) * CELL;
        for (let c = 0; c < COLS; c++) {
          if (particles.length >= MAX_PARTICLES) break;
          const col = board[rowIdx][c] || '#38bdf8';
          const x = BOARD_X + (c + 0.5) * CELL;
          for (let k = 0; k < 2; k++) {
            particles.push({
              x: x, y: y,
              vx: (Math.random() - 0.5) * 210,
              vy: -60 - Math.random() * 140,
              life: 0.38 + Math.random() * 0.28,
              maxLife: 0.66,
              size: 3 + Math.random() * 3,
              color: col
            });
          }
        }
      }

      function spawnNextPiece(typeOverride) {
        const type = typeOverride || pullFromQueue();
        current = makePiece(type);
        ghostDirty = true;
        lockTimer = 0;
        dropAcc = 0;
        if (collides(current, 0, 0)) {
          over = true;
          Arcade.Audio.playGameOver();
          hud.onGameOver({
            score: score,
            title: 'TOP OUT!',
            subtitle: '레벨 ' + level + ' · 총 ' + lines + '줄을 클리어했습니다.',
            meta: { lines: lines, level: level, tetrises: tetrises },
            stats: [
              { label: '클리어 줄', value: lines },
              { label: '도달 레벨', value: level },
              { label: 'TETRIS(4줄)', value: tetrises }
            ]
          });
        }
      }

      function lockPiece() {
        const m = current.matrix;
        for (let r = 0; r < m.length; r++) {
          for (let c = 0; c < m[r].length; c++) {
            if (!m[r][c]) continue;
            const bx = current.x + c;
            const by = current.y + r;
            if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
              board[by][bx] = current.color;
            }
          }
        }
        holdUsed = false;

        const full = [];
        for (let r = 0; r < ROWS; r++) {
          if (board[r].every(Boolean)) full.push(r);
        }

        if (full.length > 0) {
          clearingRows = full;
          clearFlash = 0.14;
          full.forEach(spawnRowParticles);

          combo++;
          const baseTable = [0, 100, 300, 500, 800];
          const clearedCount = full.length;
          const pts = Math.round(((baseTable[clearedCount] || 800) * level + (combo > 0 ? combo * 50 * level : 0)) * scoreMult);
          score += pts;
          lines += clearedCount;
          level = startLevel + Math.floor(lines / 10);

          if (clearedCount === 4) {
            tetrises++;
            shakeTime = 0.22;
            Arcade.Audio.playBonus();
            addPopup('TETRIS! +' + pts, '#fbbf24', BOARD_Y + full[0] * CELL);
          } else {
            Arcade.Audio.playBrick(0, combo + clearedCount);
            const names = ['', 'SINGLE', 'DOUBLE!', 'TRIPLE!'];
            const lbl = names[clearedCount] + (combo > 0 ? ' · ' + combo + ' COMBO' : '') + ' +' + pts;
            addPopup(lbl, '#38bdf8', BOARD_Y + full[0] * CELL);
          }
          updateHud();
        } else {
          combo = -1;
          Arcade.Audio.playSlide();
          spawnNextPiece();
        }
      }

      function finalizeClearRows() {
        const set = new Set(clearingRows);
        const kept = board.filter(function (_, idx) { return !set.has(idx); });
        while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));
        board = kept;
        clearingRows = [];
        spawnNextPiece();
      }

      function beginIfNeeded() {
        if (!started && !over) {
          started = true;
          Arcade.Audio.playStart();
          hud.notifyStart();
        }
      }

      function moveX(dx) {
        if (over || paused || clearingRows.length) return;
        beginIfNeeded();
        if (!collides(current, dx, 0)) {
          current.x += dx;
          ghostDirty = true;
          lockTimer = 0;
          Arcade.Audio.playClick();
        }
      }

      function rotate(dir) {
        if (over || paused || clearingRows.length) return;
        beginIfNeeded();
        if (current.type === 'O') return;
        const rotated = rotateMatrix(current.matrix, dir);
        const kicks = [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1]];
        for (let i = 0; i < kicks.length; i++) {
          const ox = kicks[i][0];
          const oy = kicks[i][1];
          if (!collides(current, ox, oy, rotated)) {
            current.matrix = rotated;
            current.x += ox;
            current.y += oy;
            ghostDirty = true;
            lockTimer = 0;
            Arcade.Audio.playClick();
            return;
          }
        }
      }

      function softDrop() {
        if (over || paused || clearingRows.length) return;
        beginIfNeeded();
        if (!collides(current, 0, 1)) {
          current.y++;
          score += 1;
          dropAcc = 0;
          updateHud();
        } else {
          lockPiece();
        }
      }

      function hardDrop() {
        if (over || paused || clearingRows.length) return;
        beginIfNeeded();
        let dist = 0;
        while (!collides(current, 0, 1)) {
          current.y++;
          dist++;
        }
        score += dist * 2;
        shakeTime = 0.08;
        Arcade.Audio.playBounce(1.1);
        updateHud();
        lockPiece();
      }

      function doHold() {
        if (!allowHold || over || paused || clearingRows.length || holdUsed) return;
        beginIfNeeded();
        holdUsed = true;
        Arcade.Audio.playClick();
        const curType = current.type;
        if (holdType) {
          const prev = holdType;
          holdType = curType;
          spawnNextPiece(prev);
        } else {
          holdType = curType;
          spawnNextPiece();
        }
      }

      function getGhostY() {
        if (ghostDirty) {
          let gy = current.y;
          while (!collides(current, 0, gy - current.y + 1)) gy++;
          cachedGhostY = gy;
          ghostDirty = false;
        }
        return cachedGhostY;
      }

      function resetGame() {
        board = emptyBoard();
        bag = [];
        nextQueue = [];
        holdType = null;
        holdUsed = false;
        score = 0;
        lines = 0;
        level = startLevel;
        combo = -1;
        tetrises = 0;
        dropAcc = 0;
        lockTimer = 0;
        clearingRows = [];
        clearFlash = 0;
        particles = [];
        popups = [];
        shakeTime = 0;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        spawnNextPiece();
        updateHud();
      }

      // Single pre-baked sprite blit per block!
      function drawBlock(px, py, size, color, alpha) {
        const sp = size === CELL ? blockSprites[color] : miniSprites[color];
        if (alpha != null && alpha !== 1) ctx.globalAlpha = alpha;
        if (sp) {
          ctx.drawImage(sp, px, py);
        } else {
          ctx.fillStyle = color;
          ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
        }
        if (alpha != null && alpha !== 1) ctx.globalAlpha = 1;
      }

      function drawMiniPiece(type, boxX, boxY, boxW, boxH, dimmed) {
        if (!type) return;
        const def = SHAPES[type];
        const m = def.matrix;
        let minR = 9, maxR = -1, minC = 9, maxC = -1;
        for (let r = 0; r < m.length; r++) {
          for (let c = 0; c < m[r].length; c++) {
            if (m[r][c]) {
              if (r < minR) minR = r;
              if (r > maxR) maxR = r;
              if (c < minC) minC = c;
              if (c > maxC) maxC = c;
            }
          }
        }
        const sz = 18;
        const ox = boxX + (boxW - (maxC - minC + 1) * sz) * 0.5;
        const oy = boxY + (boxH - (maxR - minR + 1) * sz) * 0.5;
        for (let r = minR; r <= maxR; r++) {
          for (let c = minC; c <= maxC; c++) {
            if (m[r][c]) drawBlock(ox + (c - minC) * sz, oy + (r - minR) * sz, sz, def.color, dimmed ? 0.35 : 1);
          }
        }
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (!started || paused || over) return;

        if (clearingRows.length > 0) {
          clearFlash -= dt;
          if (clearFlash <= 0) finalizeClearRows();
          return;
        }

        if (collides(current, 0, 1)) {
          lockTimer += dt;
          if (lockTimer >= 0.44) lockPiece();
        } else {
          lockTimer = 0;
          dropAcc += dt;
          const interval = getDropInterval();
          while (dropAcc >= interval) {
            dropAcc -= interval;
            if (!collides(current, 0, 1)) current.y++;
            else break;
          }
        }
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const mag = (shakeTime / 0.22) * 5;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Baked static layout & grid in 1 blit!
        ctx.drawImage(bgLayer, 0, 0);

        drawMiniPiece(holdType, 14, 38, 112, 84, holdUsed);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#06b6d4';
        ctx.font = '800 18px "JetBrains Mono", monospace';
        ctx.fillText('LV.' + level, 70, 206);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(String(tetrises), 70, 254);

        for (let i = 0; i < 3; i++) {
          drawMiniPiece(nextQueue[i], 394, 42 + i * 84, 112, 78, false);
        }

        // Settled blocks
        for (let r = 0; r < ROWS; r++) {
          const isFlashing = clearingRows.length > 0 && clearingRows.indexOf(r) !== -1;
          const row = board[r];
          for (let c = 0; c < COLS; c++) {
            const col = row[c];
            if (!col) continue;
            drawBlock(BOARD_X + c * CELL, BOARD_Y + r * CELL, CELL, isFlashing ? '#ffffff' : col, 1);
          }
        }

        // Ghost & Active piece
        if (current && !over && clearingRows.length === 0) {
          const m = current.matrix;
          if (showGhost) {
            const gy = getGhostY();
            ctx.strokeStyle = current.color;
            ctx.globalAlpha = 0.35;
            ctx.lineWidth = 1.6;
            for (let r = 0; r < m.length; r++) {
              for (let c = 0; c < m[r].length; c++) {
                if (!m[r][c]) continue;
                const dr = gy + r;
                if (dr >= 0) ctx.strokeRect(BOARD_X + (current.x + c) * CELL + 2, BOARD_Y + dr * CELL + 2, CELL - 4, CELL - 4);
              }
            }
            ctx.globalAlpha = 1;
          }
          for (let r = 0; r < m.length; r++) {
            for (let c = 0; c < m[r].length; c++) {
              if (!m[r][c]) continue;
              const dr = current.y + r;
              if (dr >= 0) drawBlock(BOARD_X + (current.x + c) * CELL, BOARD_Y + dr * CELL, CELL, current.color, 1);
            }
          }
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          if (p.life <= 0) { GFX.swapRemove(particles, i); continue; }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 380 * dt;
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Popups
        ctx.font = '800 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = popups.length - 1; i >= 0; i--) {
          const pop = popups[i];
          pop.life -= dt;
          if (pop.life <= 0) { GFX.swapRemove(popups, i); continue; }
          pop.y -= 34 * dt;
          ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        if (!started && !over) {
          const bw = COLS * CELL;
          ctx.fillStyle = 'rgba(6, 9, 20, 0.78)';
          ctx.fillRect(BOARD_X + 14, BOARD_Y + 190, bw - 28, 92);
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(BOARD_X + 14, BOARD_Y + 190, bw - 28, 92);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 16px sans-serif';
          ctx.fillText('방향키 또는 SPACE로 시작!', BOARD_X + bw / 2, BOARD_Y + 228);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('C 키로 블록 홀드 가능', BOARD_X + bw / 2, BOARD_Y + 256);
        }

        if (hasShake) ctx.restore();
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        if (!paused) {
          update(dt);
          draw(dt);
        }
        rafId = requestAnimationFrame(loop);
      }

      function onKeyDown(e) {
        if (over || paused) return;
        const c = e.code;
        if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); moveX(-1); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); moveX(1); }
        else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); softDrop(); }
        else if (c === 'ArrowUp' || c === 'KeyW' || c === 'KeyX') { e.preventDefault(); if (!e.repeat) rotate(1); }
        else if (c === 'KeyZ') { e.preventDefault(); if (!e.repeat) rotate(-1); }
        else if (c === 'Space') { e.preventDefault(); if (!e.repeat) hardDrop(); }
        else if (c === 'KeyC' || c === 'ShiftLeft' || c === 'ShiftRight') { e.preventDefault(); if (!e.repeat) doHold(); }
      }

      function onStagePointerDown(e) {
        const btn = e.target.closest('[data-tact]');
        if (!btn) return;
        e.preventDefault();
        const act = btn.dataset.tact;
        if (act === 'left') moveX(-1);
        else if (act === 'right') moveX(1);
        else if (act === 'down') softDrop();
        else if (act === 'rot') rotate(1);
        else if (act === 'rotccw') rotate(-1);
        else if (act === 'drop') hardDrop();
        else if (act === 'hold') doHold();
      }

      let swipeStart = null;
      function onCanvasDown(e) {
        if (e.pointerType === 'touch') {
          swipeStart = { x: e.clientX, y: e.clientY };
        }
      }
      function onCanvasUp(e) {
        if (!swipeStart) return;
        const dx = e.clientX - swipeStart.x;
        const dy = e.clientY - swipeStart.y;
        swipeStart = null;
        if (dx * dx + dy * dy < 320) {
          rotate(1);
        } else if (Math.abs(dx) > Math.abs(dy)) {
          moveX(dx > 0 ? 1 : -1);
        } else if (dy > 36) {
          hardDrop();
        } else if (dy < -36) {
          doHold();
        }
      }

      window.addEventListener('keydown', onKeyDown);
      stageEl.addEventListener('pointerdown', onStagePointerDown);
      canvas.addEventListener('pointerdown', onCanvasDown);
      canvas.addEventListener('pointerup', onCanvasUp);
      resetGame();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over || !started) return;
          paused = !paused;
          hud.onPauseChange(paused);
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          cancelAnimationFrame(rafId);
          window.removeEventListener('keydown', onKeyDown);
          stageEl.removeEventListener('pointerdown', onStagePointerDown);
          canvas.removeEventListener('pointerdown', onCanvasDown);
          canvas.removeEventListener('pointerup', onCanvasUp);
        }
      };
    }
  };
})();
