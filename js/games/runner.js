(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 720;
  const H = 360;
  const GROUND_Y = H - 56;
  const MAX_PARTICLES = 90;

  window.Arcade.Games.runner = {
    meta: {
      id: 'runner',
      title: '사이버 러너',
      subtitle: 'CYBER RUNNER',
      tag: '런 액션',
      accent: '#a3e635',
      accentRgb: '163, 230, 53',
      description: '네온 고속도로 위 레이저 가시와 호버 드론을 더블 점프와 슬라이드로 돌파하며 질주하세요!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<circle cx="15" cy="7" r="2.8" fill="currentColor"/>' +
        '<path d="M12 11l4 2 4-2M15 13l-3 6-4 1M15 13l3 5 3 2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M3 24h22" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('runner', config)
        : { difficulty: 'normal', doubleJump: 'on' };

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const diff = cfg.difficulty;
      const maxJumps = cfg.doubleJump === 'off' ? 1 : 2;
      const startSpeed = diff === 'easy' ? 270 : diff === 'hard' ? 375 : 320;
      const scoreMult = (diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0) * (maxJumps === 1 ? 1.3 : 1.0);
      const diffLbl = diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLbl + '</b> · ' + (maxJumps === 2 ? '더블 점프 ON' : '원점프 클래식 (1.3x)') + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="720" height="360"></canvas>' +
        '<div class="runner-touch-row">' +
          '<button id="run-duck-btn" class="runner-touch-btn" type="button">⬇ 슬라이드 / 급강하</button>' +
          '<button id="run-jump-btn" class="runner-touch-btn is-jump" type="button">⬆ 점프' + (maxJumps === 2 ? ' (더블!)' : '') + '</button>' +
        '</div>';

      const canvas = stageEl.querySelector('canvas');
      const duckBtn = stageEl.querySelector('#run-duck-btn');
      const jumpBtn = stageEl.querySelector('#run-jump-btn');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 720px)');

      const skyLayer = GFX.createLayer(W, H, function (c) {
        const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
        g.addColorStop(0, '#060a14');
        g.addColorStop(1, '#101d24');
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      });

      hud.setControlsHint(
        isMob
          ? '<span>우측 <b>⬆ 점프</b>(공중에서 한 번 더 누르면 더블점프) · 좌측 <b>⬇ 슬라이드</b>로 드론 회피!</span>'
          : '<span><kbd>Space</kbd> / <kbd>↑</kbd> / <kbd>W</kbd> 점프' + (maxJumps === 2 ? ' (공중 2단 점프!)' : '') + '</span>' +
            '<span><kbd>↓</kbd> / <kbd>S</kbd> 슬라이드(드론 회피) & 공중 급강하</span>'
      );

      let runner = null;
      let obstacles = [];
      let coins = [];
      let particles = [];
      let popups = [];
      let buildings = [];

      let speed = startSpeed;
      let dist = 0;
      let score = 0;
      let coinsGot = 0;
      let spawnDist = 260;
      let duckHeld = false;
      let shakeTime = 0;
      let runCycle = 0;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      for (let i = 0; i < 16; i++) {
        buildings.push({ x: i * 54, w: 34 + (i * 11) % 24, h: 40 + ((i * 29) % 85) });
      }

      function updateHud() {
        hud.setScore(Math.floor(score));
        hud.setExtra('DIST', Math.floor(dist) + 'm');
        hud.setExtra2('COINS', coinsGot);
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 170;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 35,
            life: 0.3 + Math.random() * 0.28,
            maxLife: 0.58,
            size: 2.2 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.75, maxLife: 0.75 });
      }

      function resetGame() {
        runner = { x: 112, y: GROUND_Y, vy: 0, w: 28, h: 42, duckH: 22, jumpsLeft: maxJumps, onGround: true };
        obstacles = [];
        coins = [];
        particles = [];
        popups = [];
        speed = startSpeed;
        dist = 0;
        score = 0;
        coinsGot = 0;
        spawnDist = 240;
        duckHeld = false;
        shakeTime = 0;
        runCycle = 0;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        updateHud();
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function doJump() {
        if (over || paused) return;
        if (!started) {
          beginRun();
        }
        if (runner.jumpsLeft > 0) {
          const isDouble = !runner.onGround;
          runner.vy = isDouble ? -495 : -550;
          runner.onGround = false;
          runner.jumpsLeft--;
          Arcade.Audio.playBounce(isDouble ? 1.55 : 1.15);
          spawnParticles(runner.x, runner.y, isDouble ? '#38bdf8' : '#a3e635', 7);
        }
      }

      function spawnObstacle() {
        const roll = Math.random();
        if (dist > 45 && roll < 0.32) {
          // Hover drone (high -> duck under OR jump over!)
          const high = Math.random() < 0.6;
          const y = high ? GROUND_Y - 34 : GROUND_Y - 58;
          obstacles.push({ x: W + 30, y: y, w: 42, h: 18, kind: 'drone', color: '#c084fc' });
          if (Math.random() < 0.6) {
            coins.push({ x: W + 51, y: high ? GROUND_Y - 12 : GROUND_Y - 96, r: 9 });
          }
        } else if (roll < 0.66) {
          // Tall barrier / single spike
          const h = 34 + Math.floor(Math.random() * 18);
          obstacles.push({ x: W + 30, y: GROUND_Y - h, w: 24, h: h, kind: 'spike', color: '#fb7185' });
          if (Math.random() < 0.65) {
            coins.push({ x: W + 42, y: GROUND_Y - h - 42, r: 9 });
          }
        } else {
          // Double wide low spikes
          obstacles.push({ x: W + 30, y: GROUND_Y - 28, w: 50, h: 28, kind: 'wide', color: '#f97316' });
          coins.push({ x: W + 55, y: GROUND_Y - 76, r: 9 });
        }
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (!started || paused || over) return;

        runCycle += dt * (speed * 0.036);
        speed = Math.min(startSpeed + 280, startSpeed + dist * 0.65);
        const movePx = speed * dt;
        dist += movePx * 0.045;
        score += movePx * 0.06 * scoreMult;

        // Runner vertical physics
        const gravity = duckHeld && !runner.onGround ? 2800 : 1650;
        runner.vy += gravity * dt;
        runner.y += runner.vy * dt;
        if (runner.y >= GROUND_Y) {
          runner.y = GROUND_Y;
          runner.vy = 0;
          runner.onGround = true;
          runner.jumpsLeft = maxJumps;
        }

        // Spawn obstacles
        spawnDist -= movePx;
        if (spawnDist <= 0) {
          spawnObstacle();
          const minGap = Math.max(210, 320 - dist * 0.16);
          spawnDist = minGap + Math.random() * 180;
        }

        const curH = duckHeld && runner.onGround ? runner.duckH : runner.h;
        const rLeft = runner.x - runner.w * 0.36;
        const rRight = runner.x + runner.w * 0.36;
        const rTop = runner.y - curH + 4;
        const rBot = runner.y - 2;

        // Obstacles
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.x -= movePx;
          if (o.x + o.w < -30) { GFX.swapRemove(obstacles, i); continue; }

          if (rRight > o.x + 3 && rLeft < o.x + o.w - 3 && rBot > o.y + 3 && rTop < o.y + o.h - 2) {
            over = true;
            shakeTime = 0.32;
            spawnParticles(runner.x, runner.y - curH * 0.5, '#fb7185', 22);
            Arcade.Audio.playGameOver();
            hud.onGameOver({
              score: Math.floor(score),
              won: dist >= 300,
              title: 'SYSTEM CRASH!',
              subtitle: Math.floor(dist) + 'm 질주 · 에너지 코인 ' + coinsGot + '개 획득!',
              meta: { dist: Math.floor(dist), coins: coinsGot },
              stats: [
                { label: '주행 거리', value: Math.floor(dist) + 'm' },
                { label: '획득 코인', value: coinsGot },
                { label: '최고 속도', value: Math.round(speed) }
              ]
            });
            return;
          }
        }

        // Coins
        const rCx = runner.x;
        const rCy = runner.y - curH * 0.5;
        for (let i = coins.length - 1; i >= 0; i--) {
          const c = coins[i];
          c.x -= movePx;
          if (c.x < -20) { GFX.swapRemove(coins, i); continue; }
          const dx = c.x - rCx;
          const dy = c.y - rCy;
          const reach = c.r + 18;
          if (dx * dx + dy * dy < reach * reach) {
            coinsGot++;
            const pts = Math.round(45 * scoreMult);
            score += pts;
            Arcade.Audio.playEat(coinsGot % 10);
            spawnParticles(c.x, c.y, '#fbbf24', 10);
            addPopup(c.x, c.y - 12, '+' + pts, '#fbbf24');
            GFX.swapRemove(coins, i);
          }
        }

        updateHud();
      }

      function draw(dt) {
        ctx.save();
        if (shakeTime > 0) {
          const m = (shakeTime / 0.32) * 7;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        ctx.drawImage(skyLayer, 0, 0);

        // Parallax neon buildings
        ctx.fillStyle = 'rgba(163, 230, 53, 0.075)';
        const wrapW = 16 * 54;
        const bgOff = (dist * 5) % wrapW;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < buildings.length; i++) {
            const b = buildings[i];
            const bx = b.x - bgOff + pass * wrapW;
            if (bx + b.w < 0 || bx > W) continue;
            ctx.fillRect(bx, GROUND_Y - b.h, b.w, b.h);
          }
        }

        // Neon highway ground
        ctx.fillStyle = '#070b17';
        ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y);
        ctx.lineTo(W, GROUND_Y);
        ctx.stroke();

        // Moving perspective stripes
        const stripeOff = (dist * 22) % 44;
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = -stripeOff; x < W + 44; x += 44) {
          ctx.moveTo(x, GROUND_Y);
          ctx.lineTo(x - 24, H);
        }
        ctx.stroke();

        // Coins
        for (let i = 0; i < coins.length; i++) {
          const c = coins[i];
          GFX.drawGlowDot(ctx, c.x, c.y, '#fbbf24', c.r, true);
        }

        // Obstacles
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          ctx.fillStyle = o.color;
          if (o.kind === 'drone') {
            GFX.roundRect(ctx, o.x, o.y, o.w, o.h, 8);
            ctx.fill();
            ctx.fillStyle = '#f5d0fe';
            ctx.fillRect(o.x + 8, o.y + 4, o.w - 16, 4);
          } else {
            ctx.beginPath();
            ctx.moveTo(o.x, o.y + o.h);
            ctx.lineTo(o.x + o.w * 0.5, o.y);
            ctx.lineTo(o.x + o.w, o.y + o.h);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.fillRect(o.x + o.w * 0.5 - 2, o.y + 6, 4, o.h - 10);
          }
        }

        // Cyber Runner character
        const isDuck = duckHeld && runner.onGround;
        const curH = isDuck ? runner.duckH : runner.h;
        const rx = runner.x;
        const ry = runner.y;
        GFX.drawGlowDot(ctx, rx, ry - curH * 0.5, '#a3e635', 14, false);
        ctx.fillStyle = '#a3e635';
        GFX.roundRect(ctx, rx - runner.w * 0.5, ry - curH, runner.w, curH - (runner.onGround ? 6 : 2), 7);
        ctx.fill();
        // Visor
        ctx.fillStyle = '#050814';
        ctx.fillRect(rx + 2, ry - curH + 5, 10, 6);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(rx + 4, ry - curH + 6.5, 7, 3);
        // Animated legs
        if (runner.onGround) {
          const leg = Math.sin(runCycle) * 5;
          ctx.fillStyle = '#ecfccb';
          ctx.fillRect(rx - 8 + leg, ry - 6, 6, 6);
          ctx.fillRect(rx + 2 - leg, ry - 6, 6, 6);
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          if (p.life <= 0) { GFX.swapRemove(particles, i); continue; }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Popups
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
          ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
          ctx.fillRect(W / 2 - 190, H / 2 - 38, 380, 74);
          ctx.strokeStyle = 'rgba(163, 230, 53, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 190, H / 2 - 38, 380, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText(isMob ? '점프 버튼을 탭해 질주 시작!' : 'SPACE / ↑ 또는 클릭으로 질주 시작!', W / 2, H / 2 - 6);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('보라색 드론 아래는 ↓ 슬라이드로 피하세요!', W / 2, H / 2 + 18);
        }

        ctx.restore();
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
        if (over) return;
        const c = e.code;
        if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') {
          e.preventDefault();
          if (!e.repeat) doJump();
        } else if (c === 'ArrowDown' || c === 'KeyS') {
          e.preventDefault();
          duckHeld = true;
          beginRun();
        }
      }

      function onKeyUp(e) {
        if (e.code === 'ArrowDown' || e.code === 'KeyS') duckHeld = false;
      }

      function onCanvasDown(e) { e.preventDefault(); doJump(); }
      function onJumpBtnDown(e) { e.preventDefault(); doJump(); }
      function onDuckDown(e) { e.preventDefault(); duckHeld = true; beginRun(); }
      function onDuckUp() { duckHeld = false; }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointerdown', onCanvasDown);
      if (jumpBtn) jumpBtn.addEventListener('pointerdown', onJumpBtnDown);
      if (duckBtn) duckBtn.addEventListener('pointerdown', onDuckDown);
      window.addEventListener('pointerup', onDuckUp);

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
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onCanvasDown);
          if (jumpBtn) jumpBtn.removeEventListener('pointerdown', onJumpBtnDown);
          if (duckBtn) duckBtn.removeEventListener('pointerdown', onDuckDown);
          window.removeEventListener('pointerup', onDuckUp);
        }
      };
    }
  };
})();
