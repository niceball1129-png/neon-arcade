(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const DIFFS = {
    easy: { label: '초급 9×9', cols: 9, rows: 9, mines: 10, mult: 1.0 },
    medium: { label: '중급 14×14', cols: 14, rows: 14, mines: 30, mult: 1.8 },
    hard: { label: '고급 18×14', cols: 18, rows: 14, mines: 48, mult: 2.8 }
  };

  const NUM_COLORS = ['', '#38bdf8', '#34d399', '#fb7185', '#a855f7', '#fbbf24', '#06b6d4', '#f472b6', '#e2e8f0'];

  window.Arcade.Games.minesweeper = {
    meta: {
      id: 'minesweeper',
      title: '사이버 지뢰찾기',
      subtitle: 'CYBER MINES',
      tag: '퍼즐',
      accent: '#84cc16',
      accentRgb: '132, 204, 22',
      description: '첫 클릭 100% 안전 보장, 숫자 코드 클릭, 3단계 난이도와 네온 스캔 이펙트가 들어간 논리 퍼즐.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<circle cx="14" cy="14" r="6" fill="currentColor"/>' +
        '<path d="M14 4v4M14 20v4M4 14h4M20 14h4M7 7l3 3M18 18l3 3M21 7l-3 3M10 18l-3 3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="12" cy="12" r="1.8" fill="#050814"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs ? Arcade.Configs.merge('minesweeper', config) : { difficulty: 'easy', clickMode: 'open' };
      let diffKey = DIFFS[cfg.difficulty] ? cfg.difficulty : 'easy';
      let clickMode = cfg.clickMode === 'flag' ? 'flag' : 'open';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (diffKey === 'easy' ? ' active' : '') + '" data-diff="easy" type="button">초급 9×9</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (diffKey === 'medium' ? ' active' : '') + '" data-diff="medium" type="button">중급 14×14</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (diffKey === 'hard' ? ' active' : '') + '" data-diff="hard" type="button">고급 18×14</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (clickMode === 'open' ? ' active' : '') + '" data-mode="open" type="button">⛏️ 열기</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (clickMode === 'flag' ? ' active' : '') + '" data-mode="flag" type="button">🚩 깃발</button>' +
          '</div>' +
        '</div>' +
        '<div class="mines-board-wrap"><div id="mines-grid" class="mines-grid"></div></div>';

      const gridEl = stageEl.querySelector('#mines-grid');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>상단 <b>⛏️ 열기 / 🚩 깃발</b> 버튼으로 전환하며 칸을 터치하세요</span><span>열린 숫자를 터치하면 주변 안전 칸이 한꺼번에 열립니다!</span>'
          : '<span><kbd>좌클릭</kbd> 칸 열기 / 열린 숫자 클릭 시 주변 자동 열기</span>' +
            '<span><kbd>우클릭</kbd> 또는 <b>🚩 깃발 모드</b>로 지뢰 표시</span>' +
            '<span>첫 클릭은 항상 안전한 빈 구역이 열립니다</span>'
      );

      let cols = 9;
      let rows = 9;
      let totalMines = 10;
      let cells = [];
      let cellEls = [];
      let placed = false;
      let revealedCount = 0;
      let flagsCount = 0;
      let elapsed = 0;
      let timerId = null;
      let paused = false;
      let over = false;
      let score = 0;

      function idx(r, c) { return r * cols + c; }

      function neighbors(r, c) {
        const list = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
              list.push({ r: nr, c: nc, i: idx(nr, nc) });
            }
          }
        }
        return list;
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('MINES', Math.max(0, totalMines - flagsCount));
        hud.setExtra2('TIME', Math.floor(elapsed) + 's');
      }

      function stopTimer() {
        if (timerId) {
          clearInterval(timerId);
          timerId = null;
        }
      }

      function startTimer() {
        stopTimer();
        timerId = setInterval(function () {
          if (!paused && !over && placed) {
            elapsed += 1;
            updateHud();
          }
        }, 1000);
      }

      function placeMines(safeR, safeC) {
        const forbidden = new Set([idx(safeR, safeC)]);
        neighbors(safeR, safeC).forEach(function (n) { forbidden.add(n.i); });

        const pool = [];
        for (let i = 0; i < cols * rows; i++) {
          if (!forbidden.has(i)) pool.push(i);
        }
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i];
          pool[i] = pool[j];
          pool[j] = tmp;
        }
        for (let k = 0; k < Math.min(totalMines, pool.length); k++) {
          cells[pool[k]].mine = true;
        }
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cell = cells[idx(r, c)];
            if (cell.mine) continue;
            let cnt = 0;
            neighbors(r, c).forEach(function (n) {
              if (cells[n.i].mine) cnt++;
            });
            cell.adj = cnt;
          }
        }
        placed = true;
        hud.notifyStart();
        startTimer();
      }

      function renderCell(i) {
        const cell = cells[i];
        const btn = cellEls[i];
        if (!btn) return;
        btn.className = 'mine-cell';
        btn.style.color = '';
        btn.textContent = '';

        if (cell.revealed) {
          btn.classList.add('revealed');
          if (cell.mine) {
            btn.classList.add(cell.exploded ? 'mine-hit' : 'mine-show');
            btn.textContent = '💣';
          } else if (cell.adj > 0) {
            btn.textContent = String(cell.adj);
            btn.style.color = NUM_COLORS[cell.adj] || '#f8fafc';
          }
        } else if (cell.flagged) {
          btn.classList.add('flagged');
          btn.textContent = '🚩';
        }
      }

      function revealFlood(startR, startC) {
        const queueR = [startR];
        const queueC = [startC];
        let head = 0;
        let openedHere = 0;
        while (head < queueR.length) {
          const r = queueR[head];
          const c = queueC[head++];
          const i = idx(r, c);
          const cell = cells[i];
          if (cell.revealed || cell.flagged) continue;
          cell.revealed = true;
          revealedCount++;
          openedHere++;
          renderCell(i);

          if (cell.adj === 0 && !cell.mine) {
            for (let dr = -1; dr <= 1; dr++) {
              const nr = r + dr;
              if (nr < 0 || nr >= rows) continue;
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nc = c + dc;
                if (nc < 0 || nc >= cols) continue;
                const nb = cells[idx(nr, nc)];
                if (!nb.revealed && !nb.flagged && !nb.mine) {
                  queueR.push(nr);
                  queueC.push(nc);
                }
              }
            }
          }
        }
        return openedHere;
      }

      function checkWin() {
        const safeTotal = cols * rows - totalMines;
        if (revealedCount >= safeTotal && !over) {
          over = true;
          stopTimer();
          // Auto-flag remaining mines
          for (let i = 0; i < cells.length; i++) {
            if (cells[i].mine && !cells[i].flagged) {
              cells[i].flagged = true;
              flagsCount++;
              renderCell(i);
            }
          }
          const d = DIFFS[diffKey];
          const timeBonus = Math.max(80, Math.round((600 - elapsed * 4) * d.mult));
          score = Math.round(revealedCount * 10 * d.mult + timeBonus);
          updateHud();
          Arcade.Audio.playWin();
          hud.onGameOver({
            score: score,
            won: true,
            title: 'SECTOR CLEARED!',
            subtitle: d.label + ' 지뢰밭을 ' + elapsed + '초 만에 완벽 해체했습니다!',
            meta: { won: true, difficulty: diffKey, time: elapsed },
            stats: [
              { label: '난이도', value: d.label },
              { label: '클리어 시간', value: elapsed + '초' },
              { label: '지뢰 수', value: totalMines }
            ]
          });
        }
      }

      function triggerLose(hitIdx) {
        over = true;
        stopTimer();
        cells[hitIdx].exploded = true;
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].mine) {
            cells[i].revealed = true;
            renderCell(i);
          }
        }
        Arcade.Audio.playGameOver();
        const safeTotal = cols * rows - totalMines;
        const pct = Math.round((revealedCount / safeTotal) * 100);
        hud.onGameOver({
          score: score,
          won: false,
          title: 'BOOM! 지뢰 폭발',
          subtitle: '안전 구역 ' + pct + '%까지 해체했습니다.',
          meta: { won: false, difficulty: diffKey, time: elapsed },
          stats: [
            { label: '해체 진행률', value: pct + '%' },
            { label: '소요 시간', value: elapsed + '초' }
          ]
        });
      }

      function openCell(r, c) {
        if (over || paused) return;
        const i = idx(r, c);
        const cell = cells[i];

        if (!placed) {
          placeMines(r, c);
        }

        // Chord-click on already-revealed number
        if (cell.revealed) {
          if (cell.adj > 0) {
            const adjList = neighbors(r, c);
            const flaggedAround = adjList.filter(function (n) { return cells[n.i].flagged; }).length;
            if (flaggedAround === cell.adj) {
              let opened = 0;
              for (let k = 0; k < adjList.length; k++) {
                const nb = adjList[k];
                const nc = cells[nb.i];
                if (!nc.revealed && !nc.flagged) {
                  if (nc.mine) {
                    triggerLose(nb.i);
                    return;
                  }
                  opened += revealFlood(nb.r, nb.c);
                }
              }
              if (opened > 0) {
                score += Math.round(opened * 8 * DIFFS[diffKey].mult);
                Arcade.Audio.playEat(Math.min(8, opened));
                updateHud();
                checkWin();
              }
            }
          }
          return;
        }

        if (cell.flagged) return;

        if (cell.mine) {
          triggerLose(i);
          return;
        }

        const opened = revealFlood(r, c);
        score += Math.round(opened * 8 * DIFFS[diffKey].mult);
        if (opened >= 5) Arcade.Audio.playBonus();
        else Arcade.Audio.playClick();
        updateHud();
        checkWin();
      }

      function toggleFlag(r, c) {
        if (over || paused) return;
        const i = idx(r, c);
        const cell = cells[i];
        if (cell.revealed) return;
        cell.flagged = !cell.flagged;
        flagsCount += cell.flagged ? 1 : -1;
        Arcade.Audio.playSlide();
        renderCell(i);
        updateHud();
      }

      function buildBoard() {
        stopTimer();
        const d = DIFFS[diffKey];
        cols = d.cols;
        rows = d.rows;
        totalMines = d.mines;
        placed = false;
        revealedCount = 0;
        flagsCount = 0;
        elapsed = 0;
        score = 0;
        paused = false;
        over = false;
        hud.onPauseChange(false);

        cells = Array.from({ length: cols * rows }, function () {
          return { mine: false, adj: 0, revealed: false, flagged: false, exploded: false };
        });

        const cellSize = diffKey === 'easy' ? 40 : diffKey === 'medium' ? 30 : 27;
        gridEl.style.gridTemplateColumns = 'repeat(' + cols + ', ' + cellSize + 'px)';
        gridEl.style.setProperty('--mine-cell-size', cellSize + 'px');
        cellEls = [];
        gridEl.innerHTML = '';

        const frag = document.createDocumentFragment();
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mine-cell';
            btn.dataset.r = String(r);
            btn.dataset.c = String(c);
            cellEls.push(btn);
            frag.appendChild(btn);
          }
        }
        gridEl.appendChild(frag);
        updateHud();
      }

      function onGridClick(e) {
        const btn = e.target.closest('.mine-cell');
        if (!btn) return;
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);
        if (clickMode === 'flag' && !cells[idx(r, c)].revealed) {
          toggleFlag(r, c);
        } else {
          openCell(r, c);
        }
      }

      function onGridContextMenu(e) {
        const btn = e.target.closest('.mine-cell');
        if (!btn) return;
        e.preventDefault();
        toggleFlag(Number(btn.dataset.r), Number(btn.dataset.c));
      }

      function onStageClick(e) {
        const diffBtn = e.target.closest('[data-diff]');
        if (diffBtn) {
          diffKey = diffBtn.dataset.diff;
          stageEl.querySelectorAll('[data-diff]').forEach(function (b) {
            b.classList.toggle('active', b === diffBtn);
          });
          Arcade.Audio.playClick();
          buildBoard();
          return;
        }
        const modeBtn = e.target.closest('[data-mode]');
        if (modeBtn) {
          clickMode = modeBtn.dataset.mode;
          stageEl.querySelectorAll('[data-mode]').forEach(function (b) {
            b.classList.toggle('active', b === modeBtn);
          });
          Arcade.Audio.playClick();
        }
      }

      gridEl.addEventListener('click', onGridClick);
      gridEl.addEventListener('contextmenu', onGridContextMenu);
      stageEl.addEventListener('click', onStageClick);

      buildBoard();

      return {
        restart: function () { buildBoard(); },
        togglePause: function () {
          if (over || !placed) return;
          paused = !paused;
          hud.onPauseChange(paused);
        },
        isPaused: function () { return paused; },
        destroy: function () {
          stopTimer();
          gridEl.removeEventListener('click', onGridClick);
          gridEl.removeEventListener('contextmenu', onGridContextMenu);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
