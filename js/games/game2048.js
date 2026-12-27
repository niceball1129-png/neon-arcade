(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const SIZE = 4;

  const TILE_STYLES = {
    2: { bg: '#1e293b', fg: '#e2e8f0', glow: 'none' },
    4: { bg: '#263654', fg: '#f8fafc', glow: 'none' },
    8: { bg: '#0e7490', fg: '#ffffff', glow: '0 0 14px rgba(14,116,144,0.45)' },
    16: { bg: '#0284c7', fg: '#ffffff', glow: '0 0 16px rgba(2,132,199,0.5)' },
    32: { bg: '#4f46e5', fg: '#ffffff', glow: '0 0 16px rgba(79,70,229,0.55)' },
    64: { bg: '#7c3aed', fg: '#ffffff', glow: '0 0 18px rgba(124,58,237,0.6)' },
    128: { bg: '#c026d3', fg: '#ffffff', glow: '0 0 20px rgba(192,38,211,0.6)' },
    256: { bg: '#e11d48', fg: '#ffffff', glow: '0 0 22px rgba(225,29,72,0.65)' },
    512: { bg: '#ea580c', fg: '#ffffff', glow: '0 0 24px rgba(234,88,12,0.7)' },
    1024: { bg: '#d97706', fg: '#ffffff', glow: '0 0 26px rgba(217,119,6,0.75)' },
    2048: { bg: 'linear-gradient(135deg, #fbbf24, #f59e0b)', fg: '#070914', glow: '0 0 30px rgba(251,191,36,0.85)' }
  };

  window.Arcade.Games.game2048 = {
    meta: {
      id: 'game2048',
      title: '2048 네온',
      subtitle: '2048 NEON',
      tag: '퍼즐',
      accent: '#ffb020',
      accentRgb: '255, 176, 32',
      description: '같은 숫자 타일을 합쳐 2048을 완성하세요. 부드러운 슬라이드 애니메이션과 되돌리기(Undo) 지원!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="3" y="3" width="10" height="10" rx="2.5" fill="rgba(255,176,32,0.35)" stroke="currentColor" stroke-width="1.6"/>' +
        '<rect x="15" y="3" width="10" height="10" rx="2.5" fill="currentColor"/>' +
        '<rect x="3" y="15" width="10" height="10" rx="2.5" fill="#c026d3"/>' +
        '<rect x="15" y="15" width="10" height="10" rx="2.5" fill="#38bdf8"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs ? Arcade.Configs.merge('game2048', config) : { mode: 'classic', startBoost: 'standard' };
      const boardSize = cfg.mode === '5x5' ? 5 : 4;
      const allowUndo = cfg.mode !== 'hardcore';
      const scoreMult = cfg.mode === 'hardcore' ? 1.25 : cfg.mode === '5x5' ? 0.85 : 1.0;
      const modeTitle = cfg.mode === '5x5' ? '여유 5×5 보드' : cfg.mode === 'hardcore' ? '챌린지 4×4 (Undo 금지 · 1.25x)' : '클래식 4×4 보드';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">' + modeTitle + '</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            (allowUndo
              ? '<button id="g2048-undo" class="btn btn-ghost btn-sm btn-pill" type="button">↩ 되돌리기 (Z)</button>'
              : '<span class="toolbar-label">챌린지: 되돌리기 불가</span>') +
          '</div>' +
        '</div>' +
        '<div class="g2048-wrap">' +
          '<div id="g2048-win-banner" class="g2048-win-banner hidden">' +
            '<span>🎉 2048 달성! 계속해서 최고 기록에 도전해 보세요!</span>' +
          '</div>' +
          '<div id="g2048-board" class="g2048-board">' +
            '<div id="g2048-grid-bg" class="g2048-grid-bg" style="grid-template-columns:repeat(' + boardSize + ',1fr);grid-template-rows:repeat(' + boardSize + ',1fr);">' +
              '<div class="g2048-cell-bg"></div>'.repeat(boardSize * boardSize) +
            '</div>' +
            '<div id="g2048-tile-layer" class="g2048-tile-layer"></div>' +
          '</div>' +
        '</div>';

      const boardEl = stageEl.querySelector('#g2048-board');
      const tileLayer = stageEl.querySelector('#g2048-tile-layer');
      const undoBtn = stageEl.querySelector('#g2048-undo');
      const winBanner = stageEl.querySelector('#g2048-win-banner');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>보드 위를 <b>상하좌우로 스와이프</b>해 같은 숫자를 합치세요!</span>' +
            (allowUndo ? '<span>실수했다면 상단 <b>↩ 되돌리기</b> 버튼 터치</span>' : '')
          : '<span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> 또는 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 타일 밀기</span>' +
            '<span>마우스 드래그 / 스와이프 지원</span>' +
            (allowUndo ? '<span><kbd>Z</kbd> 한 수 되돌리기</span>' : '')
      );

      let grid = [];
      let nextId = 1;
      let score = 0;
      let moves = 0;
      let maxTile = 2;
      let wonReached = false;
      let over = false;
      let paused = false;
      let started = false;
      let undoStack = [];
      let resizeObserver = null;
      let renderRafId = 0;
      // O(1) tile DOM node cache (eliminates per-tile querySelector & layout thrashing)
      const tileNodes = new Map();

      function emptyGrid() {
        return Array.from({ length: boardSize }, function () {
          return Array(boardSize).fill(null);
        });
      }

      function cloneGrid(g) {
        return g.map(function (row) {
          return row.map(function (cell) {
            return cell ? { id: cell.id, val: cell.val } : null;
          });
        });
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('MAX TILE', maxTile);
        hud.setExtra2('MOVES', moves);
        if (undoBtn) {
          undoBtn.disabled = undoStack.length === 0 || over;
          undoBtn.style.opacity = undoBtn.disabled ? '0.45' : '1';
        }
      }

      function spawnTile(isNewFlag, forcedVal) {
        const empty = [];
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            if (!grid[r][c]) empty.push({ r: r, c: c });
          }
        }
        if (!empty.length) return null;
        const pick = empty[Math.floor(Math.random() * empty.length)];
        const tile = {
          id: nextId++,
          val: forcedVal || (Math.random() < 0.9 ? 2 : 4),
          isNew: Boolean(isNewFlag),
          isMerged: false
        };
        grid[pick.r][pick.c] = tile;
        return tile;
      }

      function getStyleForVal(val) {
        if (TILE_STYLES[val]) return TILE_STYLES[val];
        return {
          bg: 'linear-gradient(135deg, #38bdf8, #a855f7)',
          fg: '#ffffff',
          glow: '0 0 32px rgba(168,85,247,0.85)'
        };
      }

      function getFontSize(val, cellPx) {
        const digits = String(val).length;
        if (digits <= 2) return Math.round(cellPx * 0.44);
        if (digits === 3) return Math.round(cellPx * 0.36);
        if (digits === 4) return Math.round(cellPx * 0.29);
        return Math.round(cellPx * 0.24);
      }

      function renderTiles() {
        const layerW = tileLayer.clientWidth;
        if (!layerW) return;
        const gap = 10;
        const cell = (layerW - gap * (boardSize - 1)) / boardSize;

        const activeIds = new Set();
        const newlyCreated = [];
        const toReplayAnim = [];

        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            const tile = grid[r][c];
            if (!tile) continue;
            activeIds.add(tile.id);

            let entry = tileNodes.get(tile.id);
            const x = c * (cell + gap);
            const y = r * (cell + gap);

            if (!entry) {
              const el = document.createElement('div');
              el.className = 'g2048-tile';
              const inner = document.createElement('div');
              inner.className = 'g2048-tile-inner';
              el.appendChild(inner);
              el.style.transition = 'none';
              el.style.width = cell + 'px';
              el.style.height = cell + 'px';
              el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
              tileLayer.appendChild(el);
              entry = { el: el, inner: inner, val: 0, cell: cell };
              tileNodes.set(tile.id, entry);
              newlyCreated.push(el);
            } else {
              if (entry.cell !== cell) {
                entry.cell = cell;
                entry.el.style.width = cell + 'px';
                entry.el.style.height = cell + 'px';
                entry.inner.style.fontSize = getFontSize(tile.val, cell) + 'px';
              }
              entry.el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
            }

            if (entry.val !== tile.val) {
              entry.val = tile.val;
              const st = getStyleForVal(tile.val);
              entry.inner.textContent = String(tile.val);
              entry.inner.style.background = st.bg;
              entry.inner.style.color = st.fg;
              entry.inner.style.boxShadow = st.glow;
              entry.inner.style.fontSize = getFontSize(tile.val, cell) + 'px';
            }

            entry.el.classList.remove('is-new', 'is-merged');
            if (tile.isNew) toReplayAnim.push({ el: entry.el, cls: 'is-new' });
            else if (tile.isMerged) toReplayAnim.push({ el: entry.el, cls: 'is-merged' });

            tile.isNew = false;
            tile.isMerged = false;
          }
        }

        // Remove stale tiles in O(1)
        tileNodes.forEach(function (entry, id) {
          if (!activeIds.has(id)) {
            entry.el.remove();
            tileNodes.delete(id);
          }
        });

        // Single batched reflow for newly spawned / merged animations
        if (newlyCreated.length > 0 || toReplayAnim.length > 0) {
          void tileLayer.offsetWidth;
          for (let i = 0; i < newlyCreated.length; i++) newlyCreated[i].style.transition = '';
          for (let i = 0; i < toReplayAnim.length; i++) toReplayAnim[i].el.classList.add(toReplayAnim[i].cls);
        }
      }

      function hasAnyMoves() {
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            const cur = grid[r][c];
            if (!cur) return true;
            if (c + 1 < boardSize && grid[r][c + 1] && grid[r][c + 1].val === cur.val) return true;
            if (r + 1 < boardSize && grid[r + 1][c] && grid[r + 1][c].val === cur.val) return true;
          }
        }
        return false;
      }

      function move(direction) {
        if (over || paused) return;

        const prevSnapshot = {
          grid: cloneGrid(grid),
          score: score,
          moves: moves,
          maxTile: maxTile
        };

        let moved = false;
        let gained = 0;
        let highestMerged = 0;

        function slideLine(cells) {
          const filtered = cells.filter(Boolean);
          const result = [];
          let i = 0;
          while (i < filtered.length) {
            if (i + 1 < filtered.length && filtered[i].val === filtered[i + 1].val) {
              const mergedVal = filtered[i].val * 2;
              result.push({
                id: filtered[i].id,
                val: mergedVal,
                isNew: false,
                isMerged: true
              });
              gained += mergedVal;
              if (mergedVal > highestMerged) highestMerged = mergedVal;
              if (mergedVal > maxTile) maxTile = mergedVal;
              i += 2;
            } else {
              result.push({
                id: filtered[i].id,
                val: filtered[i].val,
                isNew: false,
                isMerged: false
              });
              i += 1;
            }
          }
          while (result.length < boardSize) result.push(null);
          return result;
        }

        for (let idx = 0; idx < boardSize; idx++) {
          const line = [];
          for (let k = 0; k < boardSize; k++) {
            let r = idx;
            let c = k;
            if (direction === 'right') c = boardSize - 1 - k;
            if (direction === 'up') { r = k; c = idx; }
            if (direction === 'down') { r = boardSize - 1 - k; c = idx; }
            line.push(grid[r][c]);
          }

          const slid = slideLine(line);

          for (let k = 0; k < boardSize; k++) {
            let r = idx;
            let c = k;
            if (direction === 'right') c = boardSize - 1 - k;
            if (direction === 'up') { r = k; c = idx; }
            if (direction === 'down') { r = boardSize - 1 - k; c = idx; }
            const oldCell = grid[r][c];
            const newCell = slid[k];
            if ((oldCell && !newCell) || (!oldCell && newCell) || (oldCell && newCell && (oldCell.id !== newCell.id || oldCell.val !== newCell.val))) {
              moved = true;
            }
            grid[r][c] = newCell;
          }
        }

        if (!moved) return;

        if (!started) {
          started = true;
          hud.notifyStart();
        }

        if (allowUndo) {
          undoStack.push(prevSnapshot);
          if (undoStack.length > 5) undoStack.shift();
        }

        moves++;
        score += Math.round(gained * scoreMult);
        spawnTile(true);

        if (highestMerged > 0) {
          Arcade.Audio.playMerge(highestMerged);
        } else {
          Arcade.Audio.playSlide();
        }

        if (!wonReached && maxTile >= 2048) {
          wonReached = true;
          winBanner.classList.remove('hidden');
          Arcade.Audio.playWin();
          hud.showToast('🎉 2048 타일 달성! 계속 플레이해서 최고 기록을 노려보세요!');
        }

        updateHud();
        renderTiles();

        if (!hasAnyMoves()) {
          over = true;
          Arcade.Audio.playGameOver();
          hud.onGameOver({
            score: score,
            won: wonReached,
            title: wonReached ? '2048 정복 완료!' : '더 이상 이동 불가',
            subtitle: '최고 타일 ' + maxTile + ' 달성!',
            meta: { maxTile: maxTile },
            stats: [
              { label: '최고 타일', value: maxTile },
              { label: '총 이동 수', value: moves }
            ]
          });
        }
      }

      function undo() {
        if (!allowUndo || undoStack.length === 0 || over || paused) return;
        const snap = undoStack.pop();
        grid = snap.grid;
        score = snap.score;
        moves = snap.moves;
        maxTile = snap.maxTile;
        tileNodes.clear();
        tileLayer.innerHTML = '';
        Arcade.Audio.playClick();
        updateHud();
        renderTiles();
      }

      function resetGame() {
        grid = emptyGrid();
        tileNodes.clear();
        tileLayer.innerHTML = '';
        score = 0;
        moves = 0;
        maxTile = 2;
        wonReached = false;
        over = false;
        paused = false;
        started = false;
        undoStack = [];
        winBanner.classList.add('hidden');
        hud.onPauseChange(false);
        if (cfg.startBoost === 'boost') {
          spawnTile(true, 4);
          spawnTile(true, 8);
          spawnTile(true, 2);
        } else {
          spawnTile(true);
          spawnTile(true);
        }
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            if (grid[r][c] && grid[r][c].val > maxTile) maxTile = grid[r][c].val;
          }
        }
        updateHud();
        cancelAnimationFrame(renderRafId);
        renderRafId = requestAnimationFrame(renderTiles);
      }

      function onKeyDown(e) {
        if (over || paused) return;
        const c = e.code;
        if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); move('left'); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); move('right'); }
        else if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); move('up'); }
        else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); move('down'); }
        else if (c === 'KeyZ') { e.preventDefault(); undo(); }
      }

      let dragStart = null;
      function onPointerDown(e) {
        dragStart = { x: e.clientX, y: e.clientY };
      }
      function onPointerUp(e) {
        if (!dragStart) return;
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        dragStart = null;
        if (Math.hypot(dx, dy) < 28) return;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
        else move(dy > 0 ? 'down' : 'up');
      }

      if (undoBtn) undoBtn.addEventListener('click', undo);
      window.addEventListener('keydown', onKeyDown);
      boardEl.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);

      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(function () {
          renderTiles();
        });
        resizeObserver.observe(boardEl);
      }

      resetGame();

      return {
        restart: function () {
          resetGame();
        },
        togglePause: function () {
          if (over) return;
          paused = !paused;
          hud.onPauseChange(paused);
        },
        isPaused: function () {
          return paused;
        },
        destroy: function () {
          cancelAnimationFrame(renderRafId);
          if (undoBtn) undoBtn.removeEventListener('click', undo);
          window.removeEventListener('keydown', onKeyDown);
          boardEl.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
          if (resizeObserver) resizeObserver.disconnect();
        }
      };
    }
  };
})();
