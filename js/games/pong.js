(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 720;
  const H = 450;
  const MAX_PARTICLES = 100;

  window.Arcade.Games.pong = {
    meta: {
      id: 'pong',
      title: '네온 핑퐁',
      subtitle: 'NEON PONG',
      tag: '스포츠 · 2P',
      accent: '#14b8a6',
      accentRgb: '20, 184, 166',
      description: '스핀 커브와 랠리 가속, 중앙 부스트 링이 있는 초고속 네온 핑퐁. AI 대전과 2인 로컬 대전 지원!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="4" y="7" width="3.5" height="14" rx="1.7" fill="currentColor"/>' +
        '<rect x="20.5" y="7" width="3.5" height="14" rx="1.7" fill="#fb7185"/>' +
        '<path d="M14 4v20" stroke="rgba(148,163,184,0.45)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
        '<circle cx="14" cy="14" r="3" fill="#f8fafc"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('pong', config)
        : { mode: 'normal', winScore: '7', boostGate: 'on' };

      const is2P = cfg.mode === '2p';
      const aiDiff = is2P ? 'normal' : cfg.mode; // 'easy' | 'normal' | 'hard'
      const targetScore = Number(cfg.winScore) || 7;
      const hasBoostGate = cfg.boostGate !== 'off';
      const scoreMult = aiDiff === 'hard' ? 1.5 : aiDiff === 'easy' ? 0.85 : 1.0;

      const modeLabel = is2P ? '2P 로컬 대전' : aiDiff === 'easy' ? 'AI 쉬움' : aiDiff === 'hard' ? 'AI 어려움 (1.5x)' : 'AI 보통';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">모드: <b>' + modeLabel + '</b> · <b>' + targetScore + '점</b> 선취 · 부스트 게이트 ' + (hasBoostGate ? 'ON' : 'OFF') + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="720" height="450"></canvas>';

      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 720px)');

      // Baked arena court
      const bgLayer = GFX.createLayer(W, H, function (c) {
        c.fillStyle = '#060a16';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(20, 184, 166, 0.14)';
        c.lineWidth = 2;
        c.strokeRect(10, 10, W - 20, H - 20);
        c.setLineDash([10, 10]);
        c.beginPath();
        c.moveTo(W / 2, 12);
        c.lineTo(W / 2, H - 12);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(W / 2, H / 2, 54, 0, Math.PI * 2);
        c.stroke();
      });

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? (is2P
              ? '<span><b>2P 분할 터치:</b> 왼쪽 절반 드래그(1P) · 오른쪽 절반 드래그(2P)</span><span>화면을 탭해 경기 시작!</span>'
              : '<span>화면 왼쪽을 위아래로 드래그해 패들을 조종하세요</span><span>패들을 움직이며 치면 <b>스핀 커브</b> 발동!</span>')
          : (is2P
              ? '<span>1P(좌): <kbd>W</kbd><kbd>S</kbd> · 2P(우): <kbd>↑</kbd><kbd>↓</kbd></span><span><kbd>Space</kbd> / 클릭으로 서브 시작</span>'
              : '<span><kbd>마우스</kbd> 또는 <kbd>W</kbd><kbd>S</kbd> / <kbd>↑</kbd><kbd>↓</kbd> 패들 이동</span><span>패들을 움직이며 공을 치면 <b>스핀 커브</b>가 걸립니다!</span>')
      );

      const PADDLE_W = 12;
      const PADDLE_H = aiDiff === 'easy' ? 104 : aiDiff === 'hard' ? 84 : 92;
      const AI_PADDLE_H = aiDiff === 'easy' ? 76 : aiDiff === 'hard' ? 98 : 88;

      let p1 = { x: 30, y: H / 2, vy: 0, h: PADDLE_H };
      let p2 = { x: W - 30, y: H / 2, vy: 0, h: is2P ? PADDLE_H : AI_PADDLE_H };
      let ball = null;
      let gate = { y: H / 2, r: 34, phase: 0, cd: 0 };
      let p1Score = 0;
      let p2Score = 0;
      let arcadeScore = 0;
      let rally = 0;
      let maxRally = 0;
      let serveTimer = 0;
      // Zero-allocation circular ring buffer for ball trail
      const TRAIL_LEN = 10;
      const trailX = new Float32Array(TRAIL_LEN);
      const trailY = new Float32Array(TRAIL_LEN);
      let trailHead = 0;
      let trailCount = 0;

      let particles = [];
      let popups = [];
      let shakeTime = 0;
      let mouseY = null;
      let p2TouchY = null;
      const touchSides = new Map();

      let keys = { w: false, s: false, up: false, down: false };
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function updateHud() {
        hud.setScore(arcadeScore);
        hud.setExtra('MATCH', p1Score + ' : ' + p2Score);
        hud.setExtra2('RALLY', rally);
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 210;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.28 + Math.random() * 0.28,
            maxLife: 0.56,
            size: 2 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.85, maxLife: 0.85 });
      }

      function serveBall(towardRight) {
        const baseSpd = aiDiff === 'hard' ? 420 : aiDiff === 'easy' ? 330 : 375;
        const ang = (Math.random() - 0.5) * 0.65;
        const dir = towardRight ? 1 : -1;
        ball = {
          x: W / 2,
          y: H / 2,
          vx: Math.cos(ang) * baseSpd * dir,
          vy: Math.sin(ang) * baseSpd,
          r: 8,
          speed: baseSpd,
          spin: 0,
          boosted: false
        };
        trailHead = 0;
        trailCount = 0;
        rally = 0;
        serveTimer = 0.55;
        updateHud();
      }

      function resetGame() {
        p1.y = H / 2; p1.vy = 0;
        p2.y = H / 2; p2.vy = 0;
        p1Score = 0;
        p2Score = 0;
        arcadeScore = 0;
        rally = 0;
        maxRally = 0;
        particles = [];
        popups = [];
        trailHead = 0;
        trailCount = 0;
        gate = { y: H / 2, r: 34, phase: 0, cd: 0 };
        shakeTime = 0;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        serveBall(Math.random() < 0.5);
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        serveTimer = 0.2;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function checkMatchEnd() {
        if (p1Score >= targetScore || p2Score >= targetScore) {
          over = true;
          const p1Won = p1Score >= targetScore;
          if (!is2P && p1Won) {
            arcadeScore += Math.round((300 + (p1Score - p2Score) * 60) * scoreMult);
          }
          updateHud();
          if (p1Won || is2P) Arcade.Audio.playWin();
          else Arcade.Audio.playGameOver();

          hud.onGameOver({
            score: arcadeScore,
            won: is2P ? true : p1Won,
            title: is2P
              ? (p1Won ? 'PLAYER 1 승리!' : 'PLAYER 2 승리!')
              : (p1Won ? 'VICTORY!' : 'DEFEAT'),
            subtitle: '최종 스코어 ' + p1Score + ' : ' + p2Score + ' (' + modeLabel + ')',
            meta: { won: !is2P && p1Won, maxRally: maxRally, diff: aiDiff },
            stats: [
              { label: '매치 스코어', value: p1Score + ' : ' + p2Score },
              { label: '최장 랠리', value: maxRally + '회' }
            ]
          });
          return true;
        }
        return false;
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (!started || paused || over) return;

        // Boost gate gentle vertical drift
        if (hasBoostGate) {
          gate.phase += dt * 1.4;
          gate.y = H / 2 + Math.sin(gate.phase) * 110;
          if (gate.cd > 0) gate.cd = Math.max(0, gate.cd - dt);
        }

        // Player 1 movement
        const pSpd = 460;
        let p1Dir = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
        if (!is2P && p1Dir === 0) {
          p1Dir = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        }
        const prevP1Y = p1.y;
        if (p1Dir !== 0) {
          mouseY = null;
          p1.y += p1Dir * pSpd * dt;
        } else if (mouseY !== null) {
          p1.y += (mouseY - p1.y) * Math.min(1, dt * 18);
        }
        p1.y = Math.max(p1.h * 0.5 + 12, Math.min(H - p1.h * 0.5 - 12, p1.y));
        p1.vy = (p1.y - prevP1Y) / Math.max(0.001, dt);

        // Player 2 or AI movement
        const prevP2Y = p2.y;
        if (is2P) {
          const p2Dir = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
          if (p2Dir !== 0) {
            p2TouchY = null;
            p2.y += p2Dir * pSpd * dt;
          } else if (p2TouchY !== null) {
            p2.y += (p2TouchY - p2.y) * Math.min(1, dt * 18);
          }
        } else {
          const aiSpeed = aiDiff === 'easy' ? 245 : aiDiff === 'hard' ? 435 : 335;
          const deadzone = aiDiff === 'easy' ? 22 : aiDiff === 'hard' ? 6 : 12;
          let targetY = H / 2;
          if (ball.vx > 0) {
            const lead = aiDiff === 'hard' ? 0.14 : aiDiff === 'normal' ? 0.06 : 0;
            targetY = ball.y + ball.vy * lead;
          }
          const diffY = targetY - p2.y;
          if (Math.abs(diffY) > deadzone) {
            p2.y += Math.sign(diffY) * Math.min(Math.abs(diffY), aiSpeed * dt);
          }
        }
        p2.y = Math.max(p2.h * 0.5 + 12, Math.min(H - p2.h * 0.5 - 12, p2.y));
        p2.vy = (p2.y - prevP2Y) / Math.max(0.001, dt);

        if (serveTimer > 0) {
          serveTimer -= dt;
          return;
        }

        // Apply subtle spin curve
        ball.vy += ball.spin * dt;
        ball.spin *= Math.pow(0.5, dt);

        const subSteps = 2;
        const subDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Top/Bottom walls
          if (ball.y - ball.r < 12) {
            ball.y = 12 + ball.r;
            ball.vy = Math.abs(ball.vy);
            Arcade.Audio.playBounce(0.85);
            spawnParticles(ball.x, 14, '#14b8a6', 5);
          } else if (ball.y + ball.r > H - 12) {
            ball.y = H - 12 - ball.r;
            ball.vy = -Math.abs(ball.vy);
            Arcade.Audio.playBounce(0.85);
            spawnParticles(ball.x, H - 14, '#14b8a6', 5);
          }

          // Center boost gate
          if (hasBoostGate && gate.cd <= 0) {
            const dx = ball.x - W / 2;
            const dy = ball.y - gate.y;
            if (dx * dx + dy * dy < gate.r * gate.r) {
              gate.cd = 1.2;
              ball.speed = Math.min(760, ball.speed * 1.18);
              const inv = ball.speed / Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
              ball.vx *= inv;
              ball.vy *= inv;
              ball.boosted = true;
              Arcade.Audio.playPowerup();
              spawnParticles(W / 2, gate.y, '#fbbf24', 12);
              addPopup(W / 2, gate.y - 18, 'BOOST!', '#fbbf24');
            }
          }

          // Left paddle (p1)
          if (
            ball.vx < 0 &&
            ball.x - ball.r <= p1.x + PADDLE_W * 0.5 &&
            ball.x + ball.r >= p1.x - PADDLE_W * 0.5 &&
            ball.y + ball.r >= p1.y - p1.h * 0.5 &&
            ball.y - ball.r <= p1.y + p1.h * 0.5
          ) {
            const hit = Math.max(-1, Math.min(1, (ball.y - p1.y) / (p1.h * 0.5)));
            ball.speed = Math.min(740, ball.speed + 20);
            const ang = hit * (Math.PI * 0.34);
            ball.vx = Math.cos(ang) * ball.speed;
            ball.vy = Math.sin(ang) * ball.speed;
            ball.spin = Math.max(-240, Math.min(240, p1.vy * 0.38));
            ball.x = p1.x + PADDLE_W * 0.5 + ball.r + 1;
            ball.boosted = false;
            rally++;
            if (rally > maxRally) maxRally = rally;
            arcadeScore += Math.round((15 + rally * 4) * scoreMult);
            Arcade.Audio.playBounce(1.1 + Math.min(0.6, rally * 0.04));
            spawnParticles(ball.x, ball.y, '#14b8a6', 8);
            updateHud();
          }

          // Right paddle (p2)
          if (
            ball.vx > 0 &&
            ball.x + ball.r >= p2.x - PADDLE_W * 0.5 &&
            ball.x - ball.r <= p2.x + PADDLE_W * 0.5 &&
            ball.y + ball.r >= p2.y - p2.h * 0.5 &&
            ball.y - ball.r <= p2.y + p2.h * 0.5
          ) {
            const hit = Math.max(-1, Math.min(1, (ball.y - p2.y) / (p2.h * 0.5)));
            ball.speed = Math.min(740, ball.speed + 20);
            const ang = Math.PI - hit * (Math.PI * 0.34);
            ball.vx = Math.cos(ang) * ball.speed;
            ball.vy = Math.sin(ang) * ball.speed;
            ball.spin = Math.max(-240, Math.min(240, p2.vy * 0.38));
            ball.x = p2.x - PADDLE_W * 0.5 - ball.r - 1;
            ball.boosted = false;
            rally++;
            if (rally > maxRally) maxRally = rally;
            Arcade.Audio.playBounce(1.0 + Math.min(0.6, rally * 0.04));
            spawnParticles(ball.x, ball.y, '#fb7185', 8);
            updateHud();
          }
        }

        trailX[trailHead] = ball.x;
        trailY[trailHead] = ball.y;
        trailHead = (trailHead + 1) % TRAIL_LEN;
        if (trailCount < TRAIL_LEN) trailCount++;

        // Goal scored!
        if (ball.x < -14) {
          p2Score++;
          shakeTime = 0.25;
          Arcade.Audio.playDamage();
          spawnParticles(16, ball.y, '#fb7185', 18);
          addPopup(W / 2, 110, is2P ? 'PLAYER 2 득점!' : 'AI 득점!', '#fb7185');
          updateHud();
          if (!checkMatchEnd()) serveBall(true);
        } else if (ball.x > W + 14) {
          p1Score++;
          arcadeScore += Math.round(100 * scoreMult);
          shakeTime = 0.25;
          Arcade.Audio.playBonus();
          spawnParticles(W - 16, ball.y, '#14b8a6', 18);
          addPopup(W / 2, 110, is2P ? 'PLAYER 1 득점!' : 'GOAL! +' + Math.round(100 * scoreMult), '#14b8a6');
          updateHud();
          if (!checkMatchEnd()) serveBall(false);
        }
      }

      function draw(dt) {
        ctx.save();
        if (shakeTime > 0) {
          const m = (shakeTime / 0.25) * 6;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        ctx.drawImage(bgLayer, 0, 0);

        // Big background scoreboard numbers
        ctx.font = '900 68px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(20, 184, 166, 0.16)';
        ctx.fillText(String(p1Score), W * 0.28, 92);
        ctx.fillStyle = 'rgba(251, 113, 133, 0.16)';
        ctx.fillText(String(p2Score), W * 0.72, 92);

        // Center Boost Gate
        if (hasBoostGate) {
          ctx.strokeStyle = gate.cd > 0 ? 'rgba(148,163,184,0.22)' : 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(W / 2, gate.y, gate.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = gate.cd > 0 ? 'rgba(148,163,184,0.22)' : 'rgba(251, 191, 36, 0.75)';
          ctx.font = '800 10px "JetBrains Mono", monospace';
          ctx.fillText('BOOST', W / 2, gate.y + 4);
        }

        // Paddles
        drawPaddle(p1, '#14b8a6');
        drawPaddle(p2, '#fb7185');

        // Ball trail (circular ring buffer) & ball
        const bCol = ball.boosted ? '#fbbf24' : '#f8fafc';
        ctx.fillStyle = ball.boosted ? '#fbbf24' : '#14b8a6';
        const oldest = (trailHead - trailCount + TRAIL_LEN) % TRAIL_LEN;
        for (let i = 0; i < trailCount; i++) {
          const idx = (oldest + i) % TRAIL_LEN;
          const ratio = (i + 1) / trailCount;
          ctx.globalAlpha = ratio * 0.32;
          ctx.beginPath();
          ctx.arc(trailX[idx], trailY[idx], ball.r * ratio * 0.88, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        GFX.drawGlowDot(ctx, ball.x, ball.y, bCol, ball.r, true);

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
        ctx.font = '800 16px "JetBrains Mono", monospace';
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
          if (is2P && isMob) {
            ctx.fillStyle = 'rgba(20, 184, 166, 0.25)';
            ctx.font = '800 13px sans-serif';
            ctx.fillText('◀ 1P 터치 영역', W * 0.25, H / 2 - 24);
            ctx.fillStyle = 'rgba(251, 113, 133, 0.25)';
            ctx.fillText('2P 터치 영역 ▶', W * 0.75, H / 2 - 24);
          }
          ctx.fillStyle = 'rgba(6, 10, 22, 0.78)';
          ctx.fillRect(W / 2 - 190, H / 2 + 44, 380, 74);
          ctx.strokeStyle = 'rgba(20, 184, 166, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 190, H / 2 + 44, 380, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText(isMob ? '화면을 탭해 경기 시작!' : '클릭 또는 SPACE 키로 경기 시작!', W / 2, H / 2 + 76);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText(
            is2P
              ? (isMob ? '좌/우 화면 분할 멀티터치 · ' + targetScore + '점 선취' : '1P: W/S · 2P: ↑/↓ (' + targetScore + '점 선취)')
              : modeLabel + ' · ' + targetScore + '점 먼저 달성 시 승리!',
            W / 2,
            H / 2 + 100
          );
        }

        ctx.restore();
      }

      function drawPaddle(p, color) {
        const x = p.x - PADDLE_W * 0.5;
        const y = p.y - p.h * 0.5;
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = color;
        GFX.roundRect(ctx, x - 4, y - 4, PADDLE_W + 8, p.h + 8, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        GFX.roundRect(ctx, x, y, PADDLE_W, p.h, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 3, y + 6, 3, p.h - 12);
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.04, (ts - lastTs) / 1000) : 0.016;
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
        if (c === 'KeyW') { e.preventDefault(); keys.w = true; beginRun(); }
        else if (c === 'KeyS') { e.preventDefault(); keys.s = true; beginRun(); }
        else if (c === 'ArrowUp') { e.preventDefault(); keys.up = true; beginRun(); }
        else if (c === 'ArrowDown') { e.preventDefault(); keys.down = true; beginRun(); }
        else if (c === 'Space' && !started) { e.preventDefault(); beginRun(); }
      }

      function onKeyUp(e) {
        const c = e.code;
        if (c === 'KeyW') keys.w = false;
        else if (c === 'KeyS') keys.s = false;
        else if (c === 'ArrowUp') keys.up = false;
        else if (c === 'ArrowDown') keys.down = false;
      }

      function handlePointerCoords(e, isDown) {
        if (paused || over) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.height || !rect.width) return;
        const rx = ((e.clientX - rect.left) / rect.width) * W;
        const ry = ((e.clientY - rect.top) / rect.height) * H;
        if (!is2P) {
          mouseY = ry;
        } else if (isMob || e.pointerType === 'touch') {
          let side = touchSides.get(e.pointerId);
          if (!side && isDown) {
            side = rx < W * 0.5 ? 1 : 2;
            touchSides.set(e.pointerId, side);
          }
          if (side === 1) mouseY = ry;
          else if (side === 2) p2TouchY = ry;
        }
      }

      function onPointerMove(e) {
        handlePointerCoords(e, false);
      }

      function onPointerDown(e) {
        handlePointerCoords(e, true);
        if (!started && !over) beginRun();
      }

      function onPointerUp(e) {
        touchSides.delete(e.pointerId);
      }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);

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
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
        }
      };
    }
  };
})();
