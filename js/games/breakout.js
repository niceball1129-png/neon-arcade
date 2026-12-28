(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 720;
  const H = 480;
  const MAX_PARTICLES = 120;

  const POWERUPS = [
    { type: 'wide', label: 'W', color: '#38bdf8', name: '패들 확장!' },
    { type: 'multi', label: 'M', color: '#ff3b9a', name: '멀티볼 x3!' },
    { type: 'fire', label: 'F', color: '#fb923c', name: '파이어볼!' },
    { type: 'slow', label: 'S', color: '#34d399', name: '슬로우 타임!' },
    { type: 'life', label: '♥', color: '#f472b6', name: '생명 +1!' }
  ];

  const ROW_COLORS = ['#ff3b9a', '#fb7185', '#fb923c', '#fbbf24', '#34d399', '#38bdf8', '#a855f7'];

  window.Arcade.Games.breakout = {
    meta: {
      id: 'breakout',
      title: '네온 브레이크아웃',
      subtitle: 'NEON BREAKOUT',
      tag: '액션',
      accent: '#ff3b9a',
      accentRgb: '255, 59, 154',
      description: '멀티볼, 파이어볼, 패들 확장 파워업과 4종의 네온 스테이지가 이어지는 짜릿한 벽돌깨기.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="3" y="4" width="6.5" height="4" rx="1.2" fill="currentColor"/>' +
        '<rect x="10.75" y="4" width="6.5" height="4" rx="1.2" fill="#fbbf24"/>' +
        '<rect x="18.5" y="4" width="6.5" height="4" rx="1.2" fill="#38bdf8"/>' +
        '<rect x="6.5" y="9.5" width="6.5" height="4" rx="1.2" fill="#a855f7"/>' +
        '<rect x="15" y="9.5" width="6.5" height="4" rx="1.2" fill="currentColor"/>' +
        '<circle cx="17" cy="18" r="2.3" fill="#f8fafc"/>' +
        '<rect x="7" y="23" width="14" height="3" rx="1.5" fill="#f8fafc"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('breakout', config) : { difficulty: 'normal', startStage: '1', powerups: 'normal' };
      const diff = cfg.difficulty;
      const startStageNum = Math.max(1, Math.min(4, Number(cfg.startStage) || 1));
      const dropChance = cfg.powerups === 'high' ? 0.35 : cfg.powerups === 'none' ? 0 : 0.2;
      const initLives = diff === 'easy' ? 5 : diff === 'hard' ? 2 : 3;
      const basePaddleW = diff === 'easy' ? 142 : diff === 'hard' ? 92 : 112;
      const speedFactor = diff === 'easy' ? 0.86 : diff === 'hard' ? 1.18 : 1.0;
      const scoreMult = (diff === 'hard' ? 1.5 : diff === 'easy' ? 0.9 : 1.0) * (cfg.powerups === 'none' ? 1.25 : 1.0);

      const diffLabel = diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움' : '보통';
      const puLabel = cfg.powerups === 'high' ? '파워업 풍부' : cfg.powerups === 'none' ? '파워업 없음' : '파워업 보통';

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLabel + '</b> · 시작: <b>Stage ' + startStageNum + '</b> · ' + puLabel + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="720" height="480"></canvas>' +
        '<div id="brk-touch-pad" class="mobile-touch-pad">◀ 좌우로 드래그하여 패들 이동 · 탭하여 공 발사 ▶</div>';
      const canvas = stageEl.querySelector('canvas');
      const touchPad = stageEl.querySelector('#brk-touch-pad');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 720px)');

      // Bake background scanlines once
      const bgLayer = GFX.createLayer(W, H, function (c) {
        c.fillStyle = '#060914';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(255, 59, 154, 0.045)';
        c.lineWidth = 1;
        c.beginPath();
        for (let y = 40; y < H; y += 40) {
          c.moveTo(0, y); c.lineTo(W, y);
        }
        c.stroke();
      });

      hud.setControlsHint(
        isMob
          ? '<span>하단 <b>터치 패드</b> 또는 화면을 좌우로 드래그해 패들 이동</span><span>탭하면 공이 발사됩니다 · 파워업 <b>W·M·F·S·♥</b> 획득!</span>'
          : '<span><kbd>마우스</kbd> 또는 <kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> 패들 이동</span>' +
            '<span><kbd>Space</kbd> / 클릭으로 발사</span>' +
            '<span>파워업: <b>W</b>확장 · <b>M</b>멀티볼 · <b>F</b>관통 · <b>S</b>감속 · <b>♥</b>생명</span>'
      );

      // Offscreen brick layer: 60 static bricks rendered in 1 drawImage blit instead of 240+ arcTo calls/frame!
      const brickLayer = document.createElement('canvas');
      brickLayer.width = W;
      brickLayer.height = H;
      const brickCtx = brickLayer.getContext('2d');
      let bricksDirty = true;

      function redrawBrickLayer() {
        brickCtx.clearRect(0, 0, W, H);
        brickCtx.font = '800 11px "JetBrains Mono", monospace';
        brickCtx.textAlign = 'center';
        for (let i = 0; i < bricks.length; i++) {
          const br = bricks[i];
          brickCtx.fillStyle = br.flash > 0 ? '#ffffff' : br.color;
          GFX.roundRect(brickCtx, br.x, br.y, br.w, br.h, 5);
          brickCtx.fill();

          brickCtx.fillStyle = 'rgba(255,255,255,0.24)';
          brickCtx.fillRect(br.x + 3, br.y + 2, br.w - 6, 4);

          if (br.hp > 1) {
            brickCtx.strokeStyle = 'rgba(255,255,255,0.8)';
            brickCtx.lineWidth = 1.5;
            GFX.roundRect(brickCtx, br.x + 1, br.y + 1, br.w - 2, br.h - 2, 4);
            brickCtx.stroke();
            brickCtx.fillStyle = '#050814';
            brickCtx.fillText(String(br.hp), br.x + br.w * 0.5, br.y + 15);
          }
        }
        bricksDirty = false;
      }

      function makeBall(x, y, vx, vy, speed, docked) {
        return {
          x: x, y: y, vx: vx, vy: vy, r: 8, speed: speed, docked: docked,
          trailX: new Float32Array(8), trailY: new Float32Array(8), trailHead: 0, trailLen: 0
        };
      }

      let paddle = { x: W / 2, y: H - 28, w: basePaddleW, baseW: basePaddleW, h: 14 };
      let balls = [];
      let bricks = [];
      let bricksMaxY = 0;
      let drops = [];
      let particles = [];
      let popups = [];
      let score = 0;
      let lives = 3;
      let stage = 1;
      let combo = 0;
      let bricksBroken = 0;
      let effects = { wide: 0, fire: 0, slow: 0 };
      let keys = { left: false, right: false };
      let hasNotifiedStart = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let shakeTime = 0;
      let stageBanner = { text: '', ttl: 0 };
      let rafId = 0;
      let lastTs = 0;

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('STAGE', stage);
        hud.setExtra2('LIVES', '♥'.repeat(Math.max(0, lives)) || '0');
      }

      function buildStage(num) {
        bricks = [];
        bricksMaxY = 0;
        const pattern = (num - 1) % 4;
        const cols = 10;
        const marginX = 36;
        const gap = 7;
        const bw = (W - marginX * 2 - gap * (cols - 1)) / cols;
        const bh = 22;
        const startY = 58;

        const invaderMap = [
          '0010000100',
          '0001001000',
          '0011111100',
          '0110110110',
          '1111111111',
          '1011111101',
          '1010000101'
        ];

        const rows = pattern === 2 ? invaderMap.length : 6;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            let hp = 1;
            let place = true;

            if (pattern === 0) {
              hp = r === 0 ? 2 : 1;
            } else if (pattern === 1) {
              const dc = Math.abs(c - 4.5);
              const dr = Math.abs(r - 2.5);
              if (dc + dr > 5.2) place = false;
              hp = dc + dr < 2.1 ? 3 : r === 0 ? 2 : 1;
            } else if (pattern === 2) {
              if (invaderMap[r][c] !== '1') place = false;
              hp = r === 4 ? 2 : 1;
            } else {
              if ((r + c) % 4 === 3 && r > 1) place = false;
              hp = r <= 1 ? 2 : 1;
            }

            if (num >= 5 && hp < 3 && r === 0) hp++;

            if (place) {
              bricks.push({
                x: marginX + c * (bw + gap),
                y: startY + r * (bh + gap),
                w: bw,
                h: bh,
                hp: hp,
                maxHp: hp,
                color: ROW_COLORS[(r + num - 1) % ROW_COLORS.length],
                flash: 0
              });
              const bot = startY + r * (bh + gap) + bh;
              if (bot > bricksMaxY) bricksMaxY = bot;
            }
          }
        }

        stageBanner = { text: 'STAGE ' + num, ttl: 1.6 };
        bricksDirty = true;
        dockNewBall();
        updateHud();
      }

      function dockNewBall() {
        const baseSpeed = Math.min(580, (355 + (stage - 1) * 28) * speedFactor);
        balls = [
          makeBall(paddle.x, paddle.y - paddle.h / 2 - 9, baseSpeed * 0.45, -baseSpeed * 0.89, baseSpeed, true)
        ];
      }

      function launchDockedBalls() {
        if (over || paused) return;
        let launched = false;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.docked) {
            b.docked = false;
            const angle = (-Math.PI / 2) + (Math.random() * 0.5 - 0.25);
            b.vx = Math.cos(angle) * b.speed;
            b.vy = Math.sin(angle) * b.speed;
            launched = true;
          }
        }
        if (launched) {
          if (!hasNotifiedStart) {
            hasNotifiedStart = true;
            Arcade.Audio.playStart();
            hud.notifyStart();
          } else {
            Arcade.Audio.playBounce(1.2);
          }
        }
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 190;
          particles.push({
            x: x,
            y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.32 + Math.random() * 0.3,
            maxLife: 0.62,
            size: 2 + Math.random() * 3,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.85, maxLife: 0.85 });
      }

      function applyPowerup(drop) {
        Arcade.Audio.playPowerup();
        addPopup(paddle.x, paddle.y - 22, drop.name, drop.color);

        if (drop.type === 'wide') effects.wide = 12;
        else if (drop.type === 'fire') effects.fire = 8;
        else if (drop.type === 'slow') effects.slow = 10;
        else if (drop.type === 'life') {
          lives = Math.min(5, lives + 1);
          updateHud();
        } else if (drop.type === 'multi') {
          const ref = balls.find(function (b) { return !b.docked; }) || balls[0];
          if (ref && balls.length < 9) {
            if (ref.docked) launchDockedBalls();
            const curAng = Math.atan2(ref.vy, ref.vx);
            [-0.42, 0.42].forEach(function (offset) {
              const a = curAng + offset;
              balls.push(makeBall(ref.x, ref.y, Math.cos(a) * ref.speed, Math.sin(a) * ref.speed, ref.speed, false));
            });
          }
        }
      }

      function resetGame() {
        score = 0;
        lives = initLives;
        stage = startStageNum;
        combo = 0;
        bricksBroken = 0;
        effects = { wide: 0, fire: 0, slow: 0 };
        drops = [];
        particles = [];
        popups = [];
        paddle.x = W / 2;
        paddle.w = paddle.baseW;
        hasNotifiedStart = false;
        paused = false;
        over = false;
        shakeTime = 0;
        hud.onPauseChange(false);
        buildStage(startStageNum);
      }

      function update(dt) {
        if (paused || over) return;

        if (effects.wide > 0) effects.wide = Math.max(0, effects.wide - dt);
        if (effects.fire > 0) effects.fire = Math.max(0, effects.fire - dt);
        if (effects.slow > 0) effects.slow = Math.max(0, effects.slow - dt);

        const targetW = effects.wide > 0 ? 168 : paddle.baseW;
        paddle.w += (targetW - paddle.w) * Math.min(1, dt * 12);

        const paddleSpeed = 560;
        if (keys.left) paddle.x -= paddleSpeed * dt;
        if (keys.right) paddle.x += paddleSpeed * dt;
        paddle.x = Math.max(paddle.w * 0.5 + 8, Math.min(W - paddle.w * 0.5 - 8, paddle.x));

        if (stageBanner.ttl > 0) stageBanner.ttl -= dt;
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

        for (let i = 0; i < bricks.length; i++) {
          if (bricks[i].flash > 0) {
            bricks[i].flash = Math.max(0, bricks[i].flash - dt * 5);
            bricksDirty = true;
          }
        }

        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += 165 * dt;
          if (
            d.y + 12 >= paddle.y - paddle.h * 0.5 &&
            d.y - 12 <= paddle.y + paddle.h * 0.5 &&
            Math.abs(d.x - paddle.x) <= paddle.w * 0.5 + 12
          ) {
            applyPowerup(d);
            GFX.swapRemove(drops, i);
            continue;
          }
          if (d.y > H + 20) GFX.swapRemove(drops, i);
        }

        const speedMult = effects.slow > 0 ? 0.68 : 1.0;
        const subSteps = 3;
        const subDt = (dt * speedMult) / subSteps;

        for (let bi = balls.length - 1; bi >= 0; bi--) {
          const b = balls[bi];
          if (b.docked) {
            b.x = paddle.x;
            b.y = paddle.y - paddle.h * 0.5 - b.r - 1;
            continue;
          }

          // Zero-GC circular ring buffer for ball trail
          b.trailX[b.trailHead] = b.x;
          b.trailY[b.trailHead] = b.y;
          b.trailHead = (b.trailHead + 1) & 7;
          if (b.trailLen < 8) b.trailLen++;

          for (let s = 0; s < subSteps; s++) {
            b.x += b.vx * subDt;
            b.y += b.vy * subDt;

            if (b.x - b.r < 0) {
              b.x = b.r;
              b.vx = Math.abs(b.vx);
              Arcade.Audio.playBounce(0.9);
            } else if (b.x + b.r > W) {
              b.x = W - b.r;
              b.vx = -Math.abs(b.vx);
              Arcade.Audio.playBounce(0.9);
            }
            if (b.y - b.r < 0) {
              b.y = b.r;
              b.vy = Math.abs(b.vy);
              Arcade.Audio.playBounce(1.0);
            }

            const pTop = paddle.y - paddle.h * 0.5;
            const pBot = paddle.y + paddle.h * 0.5;
            if (
              b.vy > 0 &&
              b.y + b.r >= pTop &&
              b.y - b.r <= pBot &&
              b.x >= paddle.x - paddle.w * 0.5 - b.r &&
              b.x <= paddle.x + paddle.w * 0.5 + b.r
            ) {
              const hit = Math.max(-1, Math.min(1, (b.x - paddle.x) / (paddle.w * 0.5)));
              const angle = hit * (Math.PI * 0.37) - Math.PI / 2;
              b.speed = Math.min(600, b.speed + 4);
              b.vx = Math.cos(angle) * b.speed;
              b.vy = Math.sin(angle) * b.speed;
              b.y = pTop - b.r - 0.5;
              combo = 0;
              Arcade.Audio.playBounce(1.15);
              spawnParticles(b.x, pTop, '#f8fafc', 5);
            }

            // Broad-phase reject: skip all 60 bricks when ball is below brick zone!
            if (b.y - b.r <= bricksMaxY) {
              const r2 = b.r * b.r;
              for (let ki = bricks.length - 1; ki >= 0; ki--) {
                const br = bricks[ki];
                const closestX = b.x < br.x ? br.x : b.x > br.x + br.w ? br.x + br.w : b.x;
                const closestY = b.y < br.y ? br.y : b.y > br.y + br.h ? br.y + br.h : b.y;
                const dx = b.x - closestX;
                const dy = b.y - closestY;

                if (dx * dx + dy * dy <= r2) {
                  const isFire = effects.fire > 0;
                  if (!isFire) {
                    const overlapX = b.r - Math.abs(dx);
                    const overlapY = b.r - Math.abs(dy);
                    if (overlapX < overlapY) {
                      b.vx = dx >= 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
                    } else {
                      b.vy = dy >= 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
                    }
                    if (Math.abs(b.vy) < b.speed * 0.22) {
                      b.vy = (b.vy >= 0 ? 1 : -1) * b.speed * 0.28;
                      const invMag = b.speed / Math.sqrt(b.vx * b.vx + b.vy * b.vy);
                      b.vx *= invMag;
                      b.vy *= invMag;
                    }
                  }

                  br.hp -= isFire ? 99 : 1;
                  br.flash = 1;
                  bricksDirty = true;
                  combo++;

                  if (br.hp <= 0) {
                    bricksBroken++;
                    const pts = Math.round((20 + Math.min(combo, 12) * 5) * stage * scoreMult);
                    score += pts;
                    Arcade.Audio.playBrick(0, combo);
                    spawnParticles(br.x + br.w * 0.5, br.y + br.h * 0.5, br.color, 10);
                    if (combo >= 4) {
                      addPopup(br.x + br.w * 0.5, br.y, '+' + pts + ' (' + combo + '연속)', '#fbbf24');
                    }
                    if (dropChance > 0 && Math.random() < dropChance) {
                      const tpl = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
                      drops.push({
                        x: br.x + br.w * 0.5,
                        y: br.y + br.h * 0.5,
                        type: tpl.type,
                        label: tpl.label,
                        color: tpl.color,
                        name: tpl.name
                      });
                    }
                    GFX.swapRemove(bricks, ki);
                  } else {
                    score += 10;
                    shakeTime = 0.08;
                    Arcade.Audio.playBrick(br.hp, combo);
                    spawnParticles(closestX, closestY, '#f8fafc', 4);
                  }

                  updateHud();
                  if (!isFire) break;
                }
              }
            }
          }

          if (b.y - b.r > H + 12) GFX.swapRemove(balls, bi);
        }

        if (bricks.length === 0) {
          stage++;
          score += 250 * (stage - 1);
          drops = [];
          Arcade.Audio.playWin();
          buildStage(stage);
          return;
        }

        if (balls.length === 0) {
          lives--;
          combo = 0;
          shakeTime = 0.28;
          updateHud();
          if (lives <= 0) {
            over = true;
            Arcade.Audio.playGameOver();
            hud.onGameOver({
              score: score,
              title: 'GAME OVER',
              subtitle: '스테이지 ' + stage + '에서 아쉽게 종료되었습니다.',
              meta: { stage: stage },
              stats: [
                { label: '도달 스테이지', value: stage },
                { label: '파괴한 벽돌', value: bricksBroken }
              ]
            });
          } else {
            Arcade.Audio.playDamage();
            effects.wide = 0;
            effects.fire = 0;
            dockNewBall();
          }
        }
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const m = (shakeTime / 0.28) * 7;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        ctx.drawImage(bgLayer, 0, 0);

        // Active buff pills
        let bx = 14;
        if (effects.wide > 0 || effects.fire > 0 || effects.slow > 0) {
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          if (effects.wide > 0) { drawBuffPill(bx, 'WIDE ' + Math.ceil(effects.wide) + 's', '#38bdf8'); bx += 90; }
          if (effects.fire > 0) { drawBuffPill(bx, 'FIRE ' + Math.ceil(effects.fire) + 's', '#fb923c'); bx += 90; }
          if (effects.slow > 0) { drawBuffPill(bx, 'SLOW ' + Math.ceil(effects.slow) + 's', '#34d399'); }
        }

        // Bricks (cached offscreen layer -> 1 blit per frame!)
        if (bricksDirty) redrawBrickLayer();
        ctx.drawImage(brickLayer, 0, 0);

        // Power-up capsules
        if (drops.length > 0) {
          ctx.font = '900 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            ctx.fillStyle = d.color;
            GFX.roundRect(ctx, d.x - 16, d.y - 10, 32, 20, 10);
            ctx.fill();
            ctx.fillStyle = '#050814';
            ctx.fillText(d.label, d.x, d.y + 4);
          }
        }

        // Paddle (double-layer neon glow, zero shadowBlur)
        const pColor = effects.wide > 0 ? '#38bdf8' : effects.fire > 0 ? '#fb923c' : '#ff3b9a';
        const px = paddle.x - paddle.w * 0.5;
        const py = paddle.y - paddle.h * 0.5;
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = pColor;
        GFX.roundRect(ctx, px - 5, py - 4, paddle.w + 10, paddle.h + 8, 10);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pColor;
        GFX.roundRect(ctx, px, py, paddle.w, paddle.h, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(px + 8, py + 2, paddle.w - 16, 4);

        // Balls & ring-buffer trails (zero allocations!)
        const trailCol = effects.fire > 0 ? '#fb923c' : '#ff3b9a';
        let hasDocked = false;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.docked) hasDocked = true;
          const tLen = b.trailLen;
          if (tLen > 0) {
            ctx.fillStyle = trailCol;
            const startIdx = (b.trailHead - tLen + 8) & 7;
            for (let t = 0; t < tLen; t++) {
              const idx = (startIdx + t) & 7;
              const ratio = (t + 1) / tLen;
              ctx.globalAlpha = ratio * 0.34;
              ctx.beginPath();
              ctx.arc(b.trailX[idx], b.trailY[idx], b.r * ratio * 0.88, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }
          GFX.drawGlowDot(ctx, b.x, b.y, trailCol, b.r, true);
        }

        // Particles
        if (particles.length > 0) {
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) { GFX.swapRemove(particles, i); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 240 * dt;
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
          ctx.globalAlpha = 1;
        }

        // Popups
        if (popups.length > 0) {
          ctx.font = '800 13px "JetBrains Mono", monospace';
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
        }

        if (stageBanner.ttl > 0) {
          ctx.textAlign = 'center';
          ctx.globalAlpha = Math.min(1, stageBanner.ttl);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '900 28px "JetBrains Mono", monospace';
          ctx.fillText(stageBanner.text, W / 2, H / 2 + 24);
          ctx.globalAlpha = 1;
        }
        if (hasDocked && !over) {
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
          ctx.font = '700 14px sans-serif';
          ctx.fillText('클릭 또는 SPACE 키로 공을 발사하세요!', W / 2, H - 64);
        }

        if (hasShake) ctx.restore();
      }

      function drawBuffPill(x, text, color) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(x, 12, 82, 22);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x, 12, 82, 22);
        ctx.fillStyle = color;
        ctx.fillText(text, x + 9, 27);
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

      function setPaddleFromClientX(clientX, refEl) {
        const rect = (refEl || canvas).getBoundingClientRect();
        if (!rect.width) return;
        const rel = ((clientX - rect.left) / rect.width) * W;
        paddle.x = Math.max(paddle.w * 0.5 + 8, Math.min(W - paddle.w * 0.5 - 8, rel));
      }

      function onPointerMove(e) {
        if (paused || over) return;
        setPaddleFromClientX(e.clientX, canvas);
      }

      function onPointerDown(e) {
        if (paused || over) return;
        setPaddleFromClientX(e.clientX, canvas);
        launchDockedBalls();
      }

      function onPadMove(e) {
        if (paused || over) return;
        e.preventDefault();
        setPaddleFromClientX(e.clientX, touchPad);
      }

      function onPadDown(e) {
        if (paused || over) return;
        e.preventDefault();
        setPaddleFromClientX(e.clientX, touchPad);
        launchDockedBalls();
      }

      function onKeyDown(e) {
        if (over) return;
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); keys.left = true; }
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); keys.right = true; }
        else if (e.code === 'Space') { e.preventDefault(); launchDockedBalls(); }
      }

      function onKeyUp(e) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
      }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerDown);
      if (touchPad) {
        touchPad.addEventListener('pointermove', onPadMove);
        touchPad.addEventListener('pointerdown', onPadDown);
      }

      resetGame();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over) return;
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
          if (touchPad) {
            touchPad.removeEventListener('pointermove', onPadMove);
            touchPad.removeEventListener('pointerdown', onPadDown);
          }
        }
      };
    }
  };
})();
