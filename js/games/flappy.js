(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 560;
  const H = 460;
  const GROUND_H = 42;
  const MAX_PARTICLES = 90;

  const STAR_VERTS = Array.from({ length: 5 }, function (_, k) {
    const a = (k * 4 * Math.PI) / 5 - Math.PI / 2;
    return [Math.cos(a) * 10, Math.sin(a) * 10];
  });

  window.Arcade.Games.flappy = {
    meta: {
      id: 'flappy',
      title: '네온 윙',
      subtitle: 'NEON WING',
      tag: '아케이드',
      accent: '#ec4899',
      accentRgb: '236, 72, 153',
      description: '클릭 또는 스페이스 한 키로 네온 도시의 게이트 사이를 통과하세요! 움직이는 파이프와 보너스 링 등장.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<path d="M4 16c4-7 12-9 20-5-4 3-6 7-8 10-3-3-7-4-12-5Z" fill="currentColor"/>' +
        '<circle cx="17" cy="12" r="1.8" fill="#050814"/>' +
        '<path d="M5 23h18" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('flappy', config) : { difficulty: 'normal', movingPipes: 'late' };
      let mode = cfg.difficulty; // 'easy' | 'normal' | 'hard'
      const movingRule = cfg.movingPipes || 'late';

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (mode === 'easy' ? ' active' : '') + '" data-fmode="easy" type="button">쉬움</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (mode === 'normal' ? ' active' : '') + '" data-fmode="normal" type="button">보통</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (mode === 'hard' ? ' active' : '') + '" data-fmode="hard" type="button">어려움 (1.5x)</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">움직이는 파이프: <b>' + (movingRule === 'always' ? '항상' : movingRule === 'off' ? '끄기' : '6게이트 이후') + '</b></span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="560" height="460"></canvas>' +
        '<button id="flappy-tap-bar" class="mobile-tap-bar" type="button">🪽 화면 또는 여기를 탭해 상승!</button>';

      const canvas = stageEl.querySelector('canvas');
      const tapBar = stageEl.querySelector('#flappy-tap-bar');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 560px)');

      // Bake sky gradient + ground base once
      const SKY_WRAP = 16 * 48;
      const skyLayer = GFX.createLayer(W, H, function (c) {
        const grad = c.createLinearGradient(0, 0, 0, H - GROUND_H);
        grad.addColorStop(0, '#070918');
        grad.addColorStop(1, '#150d2b');
        c.fillStyle = grad;
        c.fillRect(0, 0, W, H);
      });

      // Pre-bake parallax building skyline onto 1 tileable sprite (2 blits instead of 16 fillRects!)
      const skylineLayer = GFX.createSprite(SKY_WRAP, 180, function (c) {
        c.fillStyle = 'rgba(236, 72, 153, 0.08)';
        for (let i = 0; i < 16; i++) {
          const bw = 32 + (i * 13) % 24;
          const bh = 65 + ((i * 37) % 110);
          c.fillRect(i * 48, 180 - bh, bw, bh);
        }
      });

      hud.setControlsHint(
        isMob
          ? '<span>화면이나 하단 <b>🪽 상승 버튼</b>을 리듬감 있게 탭하세요!</span>'
          : '<span><kbd>Space</kbd> · <kbd>↑</kbd> · <kbd>W</kbd> 또는 화면 클릭으로 상승</span>' +
            '<span><kbd>P</kbd> 일시정지 · <kbd>R</kbd> 재시작</span>'
      );

      let bird = null;
      let pipes = [];
      let stars = [];
      let particles = [];
      let popups = [];
      const TRAIL_CAP = 14;
      const trailX = new Float32Array(TRAIL_CAP);
      const trailY = new Float32Array(TRAIL_CAP);
      let trailHead = 0;
      let trailLen = 0;

      let score = 0;
      let gatesPassed = 0;
      let starsCaught = 0;
      let scrollX = 0;
      let spawnDist = 0;
      let wingAnim = 0;
      let shakeTime = 0;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('GATES', gatesPassed);
        hud.setExtra2('STARS', starsCaught);
      }

      function resetGame() {
        bird = { x: 145, y: (H - GROUND_H) * 0.48, vy: 0, r: 12 };
        pipes = [];
        stars = [];
        particles = [];
        popups = [];
        trailHead = 0;
        trailLen = 0;
        score = 0;
        gatesPassed = 0;
        starsCaught = 0;
        scrollX = 0;
        spawnDist = 60;
        wingAnim = 0;
        shakeTime = 0;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        updateHud();
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 160;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.32 + Math.random() * 0.28,
            maxLife: 0.6,
            size: 2.2 + Math.random() * 2.8,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.85, maxLife: 0.85 });
      }

      function flap() {
        if (over || paused) return;
        if (!started) {
          started = true;
          Arcade.Audio.playStart();
          hud.notifyStart();
        } else {
          Arcade.Audio.playBounce(1.35);
        }
        bird.vy = mode === 'hard' ? -335 : mode === 'easy' ? -275 : -305;
        wingAnim = 1;
        spawnParticles(bird.x - 10, bird.y + 4, '#ec4899', 4);
      }

      function spawnPipe() {
        const baseGap = mode === 'easy' ? 166 : mode === 'hard' ? 126 : 142;
        const gap = Math.max(102, baseGap - gatesPassed * 0.75);
        const minTop = 58;
        const maxTop = H - GROUND_H - gap - 58;
        const gapY = minTop + Math.random() * (maxTop - minTop);
        const moving = movingRule === 'always'
          ? Math.random() < 0.75
          : movingRule === 'late' && gatesPassed >= 6 && Math.random() < 0.45;
        const pipe = {
          x: W + 40,
          w: 58,
          gapY: gapY,
          baseGapY: gapY,
          gap: gap,
          passed: false,
          moving: moving,
          phase: Math.random() * Math.PI * 2,
          amp: moving ? 22 + Math.random() * 18 : 0
        };
        pipes.push(pipe);

        if (Math.random() < 0.55) {
          stars.push({
            x: pipe.x + pipe.w * 0.5,
            y: gapY + gap * 0.5 + (Math.random() - 0.5) * 24,
            r: 10,
            pipe: pipe
          });
        }
      }

      function crash(reason) {
        if (over) return;
        over = true;
        shakeTime = 0.3;
        spawnParticles(bird.x, bird.y, '#fb7185', 22);
        Arcade.Audio.playGameOver();
        hud.onGameOver({
          score: score,
          title: 'CRASHED!',
          subtitle: reason,
          meta: { gates: gatesPassed, stars: starsCaught },
          stats: [
            { label: '통과 게이트', value: gatesPassed },
            { label: '획득 별', value: starsCaught }
          ]
        });
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (wingAnim > 0) wingAnim = Math.max(0, wingAnim - dt * 5);

        const baseSpeed = mode === 'hard' ? 235 : mode === 'easy' ? 158 : 185;
        const speed = baseSpeed + Math.min(95, gatesPassed * 2.5);

        if (!started && !over) {
          scrollX += 65 * dt;
          bird.y = (H - GROUND_H) * 0.48 + Math.sin(scrollX * 0.08) * 8;
          return;
        }
        if (paused || over) return;

        scrollX += speed * dt;
        const gravity = mode === 'hard' ? 1050 : mode === 'easy' ? 760 : 900;
        bird.vy = Math.min(520, bird.vy + gravity * dt);
        bird.y += bird.vy * dt;

        const dxStep = speed * dt;
        for (let i = 0; i < trailLen; i++) {
          const idx = (trailHead - trailLen + i + TRAIL_CAP) % TRAIL_CAP;
          trailX[idx] -= dxStep;
        }
        trailX[trailHead] = bird.x;
        trailY[trailHead] = bird.y;
        trailHead = (trailHead + 1) % TRAIL_CAP;
        if (trailLen < TRAIL_CAP) trailLen++;

        if (bird.y - bird.r < 0) {
          bird.y = bird.r;
          bird.vy = 0;
        }
        if (bird.y + bird.r >= H - GROUND_H) {
          bird.y = H - GROUND_H - bird.r;
          crash('바닥에 추락했습니다!');
          return;
        }

        spawnDist -= speed * dt;
        if (spawnDist <= 0) {
          spawnPipe();
          spawnDist = mode === 'hard' ? 235 : mode === 'easy' ? 245 : 220;
        }

        const scoreMult = mode === 'hard' ? 1.5 : mode === 'easy' ? 0.85 : 1.0;

        for (let i = pipes.length - 1; i >= 0; i--) {
          const p = pipes[i];
          p.x -= speed * dt;
          if (p.moving) {
            p.phase += dt * 1.9;
            const nextY = p.baseGapY + Math.sin(p.phase) * p.amp;
            p.gapY = Math.max(46, Math.min(H - GROUND_H - p.gap - 46, nextY));
          }

          if (!p.passed && p.x + p.w < bird.x) {
            p.passed = true;
            gatesPassed++;
            const pts = Math.round(10 * scoreMult);
            score += pts;
            Arcade.Audio.playEat(gatesPassed % 10);
            addPopup(bird.x + 12, bird.y - 20, '+' + pts, '#38bdf8');
            updateHud();
          }

          if (bird.x + bird.r > p.x + 2 && bird.x - bird.r < p.x + p.w - 2) {
            if (bird.y - bird.r < p.gapY || bird.y + bird.r > p.gapY + p.gap) {
              crash('네온 게이트에 충돌했습니다!');
              return;
            }
          }

          if (p.x + p.w < -20) GFX.swapRemove(pipes, i);
        }

        const catchR = bird.r + 14;
        const catchR2 = catchR * catchR;
        for (let i = stars.length - 1; i >= 0; i--) {
          const st = stars[i];
          st.x -= speed * dt;
          if (st.pipe && st.pipe.moving) st.y = st.pipe.gapY + st.pipe.gap * 0.5;
          const dx = st.x - bird.x;
          const dy = st.y - bird.y;
          if (dx * dx + dy * dy < catchR2) {
            starsCaught++;
            const pts = Math.round(30 * scoreMult);
            score += pts;
            Arcade.Audio.playBonus();
            spawnParticles(st.x, st.y, '#fbbf24', 12);
            addPopup(st.x, st.y - 12, '★ +' + pts, '#fbbf24');
            updateHud();
            GFX.swapRemove(stars, i);
            continue;
          }
          if (st.x < -30) GFX.swapRemove(stars, i);
        }
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const m = (shakeTime / 0.3) * 7;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        // Baked sky gradient
        ctx.drawImage(skyLayer, 0, 0);

        // Parallax skyline (2 blits instead of 16 fillRects!)
        const bgOff = (scrollX * 0.22) % SKY_WRAP;
        ctx.drawImage(skylineLayer, -bgOff, H - GROUND_H - 180);
        if (SKY_WRAP - bgOff < W) {
          ctx.drawImage(skylineLayer, SKY_WRAP - bgOff, H - GROUND_H - 180);
        }

        // Pipes (zero shadowBlur!)
        for (let i = 0; i < pipes.length; i++) {
          const p = pipes[i];
          const pColor = p.moving ? '#a855f7' : '#38bdf8';
          const botY = p.gapY + p.gap;
          const botH = H - GROUND_H - botY + 4;

          ctx.fillStyle = 'rgba(12, 18, 38, 0.94)';
          ctx.fillRect(p.x, -4, p.w, p.gapY + 4);
          ctx.fillRect(p.x, botY, p.w, botH);

          ctx.strokeStyle = pColor;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(p.x, -4, p.w, p.gapY + 4);
          ctx.strokeRect(p.x, botY, p.w, botH);

          ctx.fillStyle = pColor;
          ctx.fillRect(p.x - 4, p.gapY - 14, p.w + 8, 14);
          ctx.fillRect(p.x - 4, botY, p.w + 8, 14);
        }

        // Bonus Stars
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          GFX.drawGlowDot(ctx, st.x, st.y, '#fbbf24', 9, false);
          ctx.save();
          ctx.translate(st.x, st.y);
          ctx.rotate(scrollX * 0.02);
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          for (let k = 0; k < 5; k++) {
            if (k === 0) ctx.moveTo(STAR_VERTS[k][0], STAR_VERTS[k][1]);
            else ctx.lineTo(STAR_VERTS[k][0], STAR_VERTS[k][1]);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Ground
        ctx.fillStyle = '#0a0d1c';
        ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, H - GROUND_H);
        ctx.lineTo(W, H - GROUND_H);
        ctx.stroke();

        const stripeOff = scrollX % 32;
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = -stripeOff; x < W + 32; x += 32) {
          ctx.moveTo(x, H - GROUND_H);
          ctx.lineTo(x - 16, H);
        }
        ctx.stroke();

        // Ribbon trail (zero-GC circular buffer!)
        if (trailLen > 1) {
          const baseIdx = (trailHead - trailLen + TRAIL_CAP) % TRAIL_CAP;
          let prevIdx = baseIdx;
          for (let i = 1; i < trailLen; i++) {
            const curIdx = (baseIdx + i) % TRAIL_CAP;
            const ratio = i / trailLen;
            ctx.strokeStyle = 'rgba(236, 72, 153, ' + (ratio * 0.55) + ')';
            ctx.lineWidth = ratio * 8;
            ctx.beginPath();
            ctx.moveTo(trailX[prevIdx], trailY[prevIdx]);
            ctx.lineTo(trailX[curIdx], trailY[curIdx]);
            ctx.stroke();
            prevIdx = curIdx;
          }
        }

        // Cyber Bird (cached glow halo behind bird, zero shadowBlur!)
        GFX.drawGlowDot(ctx, bird.x, bird.y, '#ec4899', 13, false);
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate(Math.max(-0.55, Math.min(0.85, bird.vy / 420)));
        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fbcfe8';
        ctx.beginPath();
        ctx.ellipse(-4, wingAnim > 0.3 ? 4 : -4, 9, 5, wingAnim > 0.3 ? 0.35 : -0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(6, -3, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050814';
        ctx.beginPath(); ctx.arc(7.2, -3, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(14, -2); ctx.lineTo(22, 1.5); ctx.lineTo(14, 5);
        ctx.closePath(); ctx.fill();
        ctx.restore();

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
        ctx.font = '800 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = popups.length - 1; i >= 0; i--) {
          const pop = popups[i];
          pop.life -= dt;
          if (pop.life <= 0) { GFX.swapRemove(popups, i); continue; }
          pop.y -= 32 * dt;
          ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        if (!started && !over) {
          ctx.fillStyle = 'rgba(7, 9, 20, 0.76)';
          ctx.fillRect(W / 2 - 165, H / 2 + 44, 330, 74);
          ctx.strokeStyle = 'rgba(236, 72, 153, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 165, H / 2 + 44, 330, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText('클릭 또는 SPACE 키로 비행 시작!', W / 2, H / 2 + 76);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('게이트 6개 이후부터 움직이는 파이프 등장', W / 2, H / 2 + 100);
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
        if (over) return;
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          if (!e.repeat) flap();
        }
      }

      function onCanvasDown(e) {
        e.preventDefault();
        flap();
      }

      function onStageClick(e) {
        const btn = e.target.closest('[data-fmode]');
        if (btn) {
          mode = btn.dataset.fmode;
          stageEl.querySelectorAll('[data-fmode]').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
          Arcade.Audio.playClick();
          resetGame();
        }
      }

      window.addEventListener('keydown', onKeyDown);
      canvas.addEventListener('pointerdown', onCanvasDown);
      if (tapBar) tapBar.addEventListener('pointerdown', onCanvasDown);
      stageEl.addEventListener('click', onStageClick);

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
          canvas.removeEventListener('pointerdown', onCanvasDown);
          if (tapBar) tapBar.removeEventListener('pointerdown', onCanvasDown);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
