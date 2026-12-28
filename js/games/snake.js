(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const GRID = 20;
  const LOGICAL = 520;
  const CELL = LOGICAL / GRID;
  const MAX_PARTICLES = 90;

  // Pre-computed 5-point unit star vertices
  const STAR_VERTS = Array.from({ length: 5 }, function (_, i) {
    const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
    return [Math.cos(a) * 8.5, Math.sin(a) * 8.5];
  });

  // Pre-computed 32-step neon green -> cyan gradient palette (zero per-frame rgb() string allocs!)
  const BODY_COLORS = Array.from({ length: 32 }, function (_, i) {
    const t = i / 31;
    return 'rgb(16,' + Math.round(230 - t * 95) + ',' + Math.round(165 + t * 65) + ')';
  });

  window.Arcade.Games.snake = {
    meta: {
      id: 'snake',
      title: '네온 스네이크',
      subtitle: 'NEON SNAKE',
      tag: '아케이드',
      accent: '#10f5a0',
      accentRgb: '16, 245, 160',
      description: '부드러운 60fps 움직임, 연속 콤보, 보너스 황금 별과 포털 벽 모드를 지원하는 네온 스네이크.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<path d="M5 20h10a4 4 0 0 0 0-8H11a4 4 0 0 1 0-8h10" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>' +
        '<circle cx="22" cy="4" r="2.2" fill="#fbbf24"/>' +
        '<circle cx="5" cy="20" r="2.2" fill="currentColor"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('snake', config) : { difficulty: 'normal', wallMode: 'classic', bonusStar: 'on' };
      let wallMode = cfg.wallMode;
      let speedMode = cfg.difficulty; // 'easy' | 'normal' | 'hard'
      const allowBonus = cfg.bonusStar !== 'off';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">벽 규칙</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (wallMode === 'classic' ? ' active' : '') + '" data-wall="classic" type="button">클래식 (1.2x)</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (wallMode === 'portal' ? ' active' : '') + '" data-wall="portal" type="button">포털 통과</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (speedMode === 'easy' ? ' active' : '') + '" data-speed="easy" type="button">쉬움</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (speedMode === 'normal' ? ' active' : '') + '" data-speed="normal" type="button">보통</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (speedMode === 'hard' ? ' active' : '') + '" data-speed="hard" type="button">어려움 (1.4x)</button>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="520" height="520"></canvas>' +
        '<div class="touch-dpad" aria-label="방향 패드">' +
          '<div></div><button type="button" data-dir="up">▲</button><div></div>' +
          '<button type="button" data-dir="left">◀</button><button type="button" data-dir="down">▼</button><button type="button" data-dir="right">▶</button>' +
        '</div>';

      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, LOGICAL, LOGICAL, 'min(100%, 490px)');

      // Bake static 20x20 grid once!
      const bgLayer = GFX.createLayer(LOGICAL, LOGICAL, function (c) {
        c.fillStyle = '#060a16';
        c.fillRect(0, 0, LOGICAL, LOGICAL);
        c.strokeStyle = 'rgba(148, 163, 184, 0.065)';
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 1; i < GRID; i++) {
          const p = i * CELL;
          c.moveTo(p, 0); c.lineTo(p, LOGICAL);
          c.moveTo(0, p); c.lineTo(LOGICAL, p);
        }
        c.stroke();
      });

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>하단 <b>방향 패드</b> 터치 또는 화면 스와이프로 이동</span><span>연속으로 먹으면 최대 x5 콤보!</span>'
          : '<span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> 또는 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동</span>' +
            '<span><kbd>P</kbd> 일시정지</span>' +
            '<span><kbd>R</kbd> 다시 시작</span>' +
            '<span>연속으로 먹으면 최대 x5 콤보!</span>'
      );

      // Reusable occupancy bitset (400 cells, zero Set string allocations!)
      const occupiedMask = new Uint8Array(GRID * GRID);

      let snake = [];
      let prevSnake = [];
      let dir = { x: 1, y: 0 };
      let inputQueue = [];
      let food = { x: 14, y: 10 };
      let bonus = null;
      let score = 0;
      let eaten = 0;
      let combo = 1;
      let comboTimer = 0;
      let maxCombo = 1;
      let stepAcc = 0;
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let shakeTime = 0;
      let particles = [];
      let popups = [];
      let rafId = 0;
      let lastTs = 0;
      let pulseTime = 0;

      function getStepMs() {
        const base = speedMode === 'hard' ? 88 : speedMode === 'easy' ? 156 : 124;
        const min = speedMode === 'hard' ? 54 : speedMode === 'easy' ? 86 : 68;
        return Math.max(min, base - eaten * 1.8);
      }

      function randomEmptyCell(avoidBonus) {
        occupiedMask.fill(0);
        for (let i = 0; i < snake.length; i++) {
          occupiedMask[snake[i].y * GRID + snake[i].x] = 1;
        }
        if (food) occupiedMask[food.y * GRID + food.x] = 1;
        if (avoidBonus && bonus) occupiedMask[bonus.y * GRID + bonus.x] = 1;

        let freeCount = 0;
        for (let i = 0; i < 400; i++) {
          if (!occupiedMask[i]) freeCount++;
        }
        if (freeCount === 0) return null;
        let pick = Math.floor(Math.random() * freeCount);
        for (let i = 0; i < 400; i++) {
          if (!occupiedMask[i]) {
            if (pick === 0) return { x: i % GRID, y: Math.floor(i / GRID) };
            pick--;
          }
        }
        return null;
      }

      function spawnParticles(gx, gy, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        const cx = (gx + 0.5) * CELL;
        const cy = (gy + 0.5) * CELL;
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 40 + Math.random() * 140;
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.42 + Math.random() * 0.24,
            maxLife: 0.66,
            size: 2.2 + Math.random() * 2.8,
            color: color
          });
        }
      }

      function addPopup(gx, gy, text, color) {
        popups.push({
          x: (gx + 0.5) * CELL,
          y: (gy + 0.5) * CELL,
          text: text,
          color: color,
          life: 0.85,
          maxLife: 0.85
        });
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('COMBO', 'x' + combo);
        hud.setExtra2('LENGTH', snake.length);
      }

      function resetState() {
        snake = [
          { x: 7, y: 10 },
          { x: 6, y: 10 },
          { x: 5, y: 10 },
          { x: 4, y: 10 }
        ];
        prevSnake = snake.map(function (s) { return { x: s.x, y: s.y }; });
        dir = { x: 1, y: 0 };
        inputQueue = [];
        food = { x: 14, y: 10 };
        bonus = null;
        score = 0;
        eaten = 0;
        combo = 1;
        comboTimer = 0;
        maxCombo = 1;
        stepAcc = 0;
        started = false;
        paused = false;
        over = false;
        shakeTime = 0;
        particles = [];
        popups = [];
        hud.onPauseChange(false);
        updateHud();
      }

      function queueDirection(nx, ny) {
        if (over || paused) return;
        const ref = inputQueue.length > 0 ? inputQueue[inputQueue.length - 1] : dir;
        if ((nx === -ref.x && ny === -ref.y) || (nx === ref.x && ny === ref.y)) {
          if (!started && !(nx === -dir.x && ny === -dir.y)) beginRun();
          return;
        }
        if (inputQueue.length < 2) inputQueue.push({ x: nx, y: ny });
        if (!started) beginRun();
      }

      function beginRun() {
        if (started) return;
        started = true;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function step() {
        // Reuse prevSnake objects where possible
        while (prevSnake.length < snake.length) prevSnake.push({ x: 0, y: 0 });
        prevSnake.length = snake.length;
        for (let i = 0; i < snake.length; i++) {
          prevSnake[i].x = snake[i].x;
          prevSnake[i].y = snake[i].y;
        }

        if (inputQueue.length > 0) dir = inputQueue.shift();

        let nx = snake[0].x + dir.x;
        let ny = snake[0].y + dir.y;

        if (wallMode === 'portal') {
          nx = (nx + GRID) % GRID;
          ny = (ny + GRID) % GRID;
        } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
          triggerGameOver('벽에 충돌했습니다!');
          return;
        }

        const willEatFood = food && nx === food.x && ny === food.y;
        const willEatBonus = bonus && nx === bonus.x && ny === bonus.y;
        const checkLen = willEatFood ? snake.length : snake.length - 1;

        for (let i = 0; i < checkLen; i++) {
          if (snake[i].x === nx && snake[i].y === ny) {
            triggerGameOver('자기 꼬리에 부딪혔습니다!');
            return;
          }
        }

        snake.unshift({ x: nx, y: ny });
        if (!willEatFood) {
          snake.pop();
        } else {
          const tail = prevSnake[prevSnake.length - 1];
          prevSnake.push({ x: tail.x, y: tail.y });
        }

        const diffMult = speedMode === 'hard' ? 1.4 : speedMode === 'easy' ? 0.9 : 1.0;
        const modeMult = (wallMode === 'classic' ? 1.2 : 1.0) * diffMult;

        if (willEatFood) {
          eaten++;
          combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
          if (combo > maxCombo) maxCombo = combo;
          comboTimer = 4.6;

          const pts = Math.round(10 * combo * modeMult);
          score += pts;
          Arcade.Audio.playEat(combo);
          spawnParticles(nx, ny, '#ff4d8d', 12);
          addPopup(nx, ny, '+' + pts, combo >= 3 ? '#fbbf24' : '#10f5a0');

          const nextFood = randomEmptyCell(true);
          if (!nextFood) {
            triggerGameOver('보드를 가득 채웠습니다! 완벽 클리어!', true);
            return;
          }
          food = nextFood;

          if (allowBonus && !bonus && eaten % 5 === 0) {
            const bCell = randomEmptyCell(false);
            if (bCell) bonus = { x: bCell.x, y: bCell.y, ttl: 7.5, maxTtl: 7.5 };
          }
          updateHud();
        }

        if (willEatBonus) {
          const pts = Math.round(50 * combo * modeMult);
          score += pts;
          comboTimer = 5.0;
          Arcade.Audio.playBonus();
          spawnParticles(nx, ny, '#fbbf24', 18);
          addPopup(nx, ny, 'BONUS +' + pts, '#fbbf24');
          bonus = null;
          updateHud();
        }
      }

      function triggerGameOver(reason, won) {
        over = true;
        shakeTime = 0.28;
        spawnParticles(snake[0].x, snake[0].y, '#fb7185', 20);
        if (won) Arcade.Audio.playWin();
        else Arcade.Audio.playGameOver();

        hud.onGameOver({
          score: score,
          won: Boolean(won),
          title: won ? '퍼펙트 스네이크!' : 'GAME OVER',
          subtitle: reason,
          stats: [
            { label: '최종 길이', value: snake.length },
            { label: '먹은 과일', value: eaten },
            { label: '최대 콤보', value: 'x' + maxCombo }
          ]
        });
      }

      function draw(dt) {
        pulseTime += dt;
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          shakeTime = Math.max(0, shakeTime - dt);
          const mag = (shakeTime / 0.28) * 6;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Baked grid background in 1 blit
        ctx.drawImage(bgLayer, 0, 0);

        ctx.strokeStyle = wallMode === 'portal' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(16, 245, 160, 0.35)';
        ctx.lineWidth = 3;
        if (wallMode === 'portal') ctx.setLineDash([10, 8]);
        ctx.strokeRect(1.5, 1.5, LOGICAL - 3, LOGICAL - 3);
        ctx.setLineDash([]);

        if (comboTimer > 0 && started && !over) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.fillRect(0, 0, LOGICAL * Math.max(0, comboTimer / 4.6), 3);
        }

        // Food (pre-cached glow dot, zero shadowBlur!)
        if (food) {
          const fx = (food.x + 0.5) * CELL;
          const fy = (food.y + 0.5) * CELL;
          const r = 8 + Math.sin(pulseTime * 6) * 1.2;
          GFX.drawGlowDot(ctx, fx, fy, '#ff4d8d', r, false);
          ctx.fillStyle = '#ffd1e3';
          ctx.beginPath();
          ctx.arc(fx - 2.5, fy - 2.5, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bonus Star
        if (bonus) {
          const bx = (bonus.x + 0.5) * CELL;
          const by = (bonus.y + 0.5) * CELL;
          const ratio = Math.max(0, bonus.ttl / bonus.maxTtl);
          GFX.drawGlowDot(ctx, bx, by, '#fbbf24', 9, false);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(bx, by, CELL * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();

          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(pulseTime * 2.5);
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            if (i === 0) ctx.moveTo(STAR_VERTS[i][0], STAR_VERTS[i][1]);
            else ctx.lineTo(STAR_VERTS[i][0], STAR_VERTS[i][1]);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Snake (zero save/restore & zero shadowBlur inside body loop!)
        const alpha = started && !over ? Math.min(1, stepAcc / getStepMs()) : 1;
        const lenM1 = Math.max(1, snake.length - 1);
        for (let i = snake.length - 1; i >= 0; i--) {
          const cur = snake[i];
          const prev = prevSnake[i] || cur;
          const wrapped = Math.abs(cur.x - prev.x) > 1 || Math.abs(cur.y - prev.y) > 1;
          const ix = wrapped ? cur.x : prev.x + (cur.x - prev.x) * alpha;
          const iy = wrapped ? cur.y : prev.y + (cur.y - prev.y) * alpha;

          const pad = i === 0 ? 1.5 : 2.6;
          const px = ix * CELL + pad;
          const py = iy * CELL + pad;
          const sz = CELL - pad * 2;

          if (i === 0) {
            GFX.drawGlowDot(ctx, ix * CELL + CELL * 0.5, iy * CELL + CELL * 0.5, '#10f5a0', 11, false);
            ctx.fillStyle = '#34f5b2';
          } else {
            ctx.fillStyle = BODY_COLORS[Math.min(31, Math.round((i / lenM1) * 31))];
          }
          GFX.roundRect(ctx, px, py, sz, sz, i === 0 ? 7 : 6);
          ctx.fill();

          if (i === 0) {
            ctx.fillStyle = '#04121b';
            const cx = ix * CELL + CELL * 0.5;
            const cy = iy * CELL + CELL * 0.5;
            const ex = dir.x * 4;
            const ey = dir.y * 4;
            const pxOff = dir.y * 4.2;
            const pyOff = -dir.x * 4.2;
            ctx.beginPath();
            ctx.arc(cx + ex + pxOff, cy + ey + pyOff, 2.3, 0, Math.PI * 2);
            ctx.arc(cx + ex - pxOff, cy + ey - pyOff, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          if (p.life <= 0) { GFX.swapRemove(particles, i); continue; }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Floating popups
        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = popups.length - 1; i >= 0; i--) {
          const pop = popups[i];
          pop.life -= dt;
          if (pop.life <= 0) { GFX.swapRemove(popups, i); continue; }
          pop.y -= 28 * dt;
          ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        if (!started && !over) {
          ctx.fillStyle = 'rgba(5, 9, 20, 0.72)';
          ctx.fillRect(85, LOGICAL / 2 - 44, LOGICAL - 170, 88);
          ctx.strokeStyle = 'rgba(16, 245, 160, 0.5)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(85, LOGICAL / 2 - 44, LOGICAL - 170, 88);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 18px sans-serif';
          ctx.fillText('방향키 또는 WASD를 눌러 시작!', LOGICAL / 2, LOGICAL / 2 - 6);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 13px sans-serif';
          ctx.fillText(wallMode === 'classic' ? '클래식 벽 모드 · 점수 1.2배' : '포털 벽 모드 · 반대편으로 통과', LOGICAL / 2, LOGICAL / 2 + 22);
        }

        if (hasShake) ctx.restore();
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;

        if (!paused) {
          if (started && !over) {
            if (comboTimer > 0) {
              comboTimer -= dt;
              if (comboTimer <= 0) {
                comboTimer = 0;
                combo = 1;
                updateHud();
              }
            }
            if (bonus) {
              bonus.ttl -= dt;
              if (bonus.ttl <= 0) bonus = null;
            }
            stepAcc += dt * 1000;
            const stepMs = getStepMs();
            while (stepAcc >= stepMs && !over) {
              stepAcc -= stepMs;
              step();
            }
          }
          draw(dt);
        }
        rafId = requestAnimationFrame(loop);
      }

      function onKeyDown(e) {
        if (over) return;
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); queueDirection(0, -1); }
        else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); queueDirection(0, 1); }
        else if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); queueDirection(-1, 0); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); queueDirection(1, 0); }
        else if (c === 'Space' && !started) { e.preventDefault(); beginRun(); }
      }

      let touchStart = null;
      function onPointerDown(e) {
        touchStart = { x: e.clientX, y: e.clientY };
        if (!started && !over) beginRun();
      }
      function onPointerUp(e) {
        if (!touchStart) return;
        const dx = e.clientX - touchStart.x;
        const dy = e.clientY - touchStart.y;
        touchStart = null;
        if (dx * dx + dy * dy < 484) return;
        if (Math.abs(dx) > Math.abs(dy)) queueDirection(dx > 0 ? 1 : -1, 0);
        else queueDirection(0, dy > 0 ? 1 : -1);
      }

      function onStageClick(e) {
        const wallBtn = e.target.closest('[data-wall]');
        if (wallBtn) {
          wallMode = wallBtn.dataset.wall;
          stageEl.querySelectorAll('[data-wall]').forEach(function (b) {
            b.classList.toggle('active', b === wallBtn);
          });
          Arcade.Audio.playClick();
          resetState();
          return;
        }
        const speedBtn = e.target.closest('[data-speed]');
        if (speedBtn) {
          speedMode = speedBtn.dataset.speed;
          stageEl.querySelectorAll('[data-speed]').forEach(function (b) {
            b.classList.toggle('active', b === speedBtn);
          });
          Arcade.Audio.playClick();
          resetState();
          return;
        }
      }

      function onStagePointerDown(e) {
        const dirBtn = e.target.closest('[data-dir]');
        if (!dirBtn) return;
        e.preventDefault();
        const d = dirBtn.dataset.dir;
        if (d === 'up') queueDirection(0, -1);
        else if (d === 'down') queueDirection(0, 1);
        else if (d === 'left') queueDirection(-1, 0);
        else if (d === 'right') queueDirection(1, 0);
      }

      window.addEventListener('keydown', onKeyDown);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      stageEl.addEventListener('pointerdown', onStagePointerDown);
      stageEl.addEventListener('click', onStageClick);

      resetState();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetState(); },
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
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerup', onPointerUp);
          stageEl.removeEventListener('pointerdown', onStagePointerDown);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
