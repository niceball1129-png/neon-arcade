(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 680;
  const H = 460;
  const MAX_PARTICLES = 120;

  window.Arcade.Games.dodge = {
    meta: {
      id: 'dodge',
      title: '보이드 닷지',
      subtitle: 'VOID DODGE',
      tag: '탄막 서바이벌',
      accent: '#38bdf8',
      accentRgb: '56, 189, 248',
      description: '쏟아지는 네온 탄막과 레이저를 피하며 에너지 코어를 모으고, 충격파 NOVA로 화면을 쓸어버리세요!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<path d="M14 4L23 22L14 18L5 22L14 4Z" stroke="currentColor" stroke-width="2.2" fill="rgba(56,189,248,0.22)" stroke-linejoin="round"/>' +
        '<circle cx="6" cy="8" r="2" fill="#fb7185"/>' +
        '<circle cx="23" cy="10" r="1.8" fill="#fbbf24"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('dodge', config) : { difficulty: 'normal', inputMode: 'hybrid', startNova: '50' };
      const diff = cfg.difficulty;
      const initShields = diff === 'easy' ? 5 : diff === 'hard' ? 2 : 3;
      const diffSpeed = diff === 'easy' ? 0.78 : diff === 'hard' ? 1.24 : 1.0;
      const diffRate = diff === 'easy' ? 1.28 : diff === 'hard' ? 0.76 : 1.0;
      const scoreMult = diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0;
      const initNova = Math.max(0, Math.min(100, Number(cfg.startNova) || 0));
      let inputMode = cfg.inputMode === 'keyboard' ? 'keyboard' : 'hybrid';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">조작 방식</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (inputMode === 'hybrid' ? ' active' : '') + '" data-mode="hybrid" type="button">마우스 + 키보드</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (inputMode === 'keyboard' ? ' active' : '') + '" data-mode="keyboard" type="button">키보드 전용</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + (diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통') + '</b> · NOVA <kbd>Space</kbd> / 클릭</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="680" height="460"></canvas>' +
        '<button id="dodge-nova-btn" class="btn btn-primary dodge-nova-btn" type="button" disabled>⚡ NOVA 충전 중 (50%)</button>';

      const canvas = stageEl.querySelector('canvas');
      const novaBtn = stageEl.querySelector('#dodge-nova-btn');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 680px)');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>화면을 드래그해 기체 회피 (손가락 위쪽으로 시야 확보!)</span><span>게이지 100% 시 하단 <b>⚡ NOVA 충격파</b> 버튼 터치!</span>'
          : '<span><kbd>마우스</kbd> 또는 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키로 회피</span>' +
            '<span><kbd>Space</kbd> / 클릭: <b>NOVA 충격파</b> (100% 충전 시)</span>' +
            '<span>탄막에 스치면 <b>GRAZE</b> 보너스!</span>'
      );

      let player = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, hitR: 5.5, invuln: 0 };
      let pointerTarget = null;
      let usingPointer = false;
      let keys = { up: false, down: false, left: false, right: false };

      let bullets = [];
      let lasers = [];
      let orbs = [];
      let shockwaves = [];
      let particles = [];
      let popups = [];
      let stars = [];

      let score = 0;
      let elapsed = 0;
      let wave = 1;
      let shields = 3;
      let nova = 50;
      let lastHudScore = -1;
      let lastHudShields = -1;
      let lastHudNova = -1;
      let lastHudReady = null;
      let grazes = 0;
      let orbsCollected = 0;
      let spawnTimers = { bullet: 0, spiral: 2.5, seeker: 4.5, laser: 7.5, orb: 1.0 };

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let shakeTime = 0;
      let rafId = 0;
      let lastTs = 0;

      for (let i = 0; i < 48; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.8 + Math.random() * 1.6,
          spd: 14 + Math.random() * 28
        });
      }

      function updateHud(force) {
        const sc = Math.floor(score);
        const novaInt = Math.min(100, Math.floor(nova));
        if (force || sc !== lastHudScore) {
          lastHudScore = sc;
          hud.setScore(sc);
        }
        if (force || shields !== lastHudShields) {
          lastHudShields = shields;
          hud.setExtra('SHIELD', '◆'.repeat(Math.max(0, shields)) || '0');
        }
        const ready = novaInt >= 100 && started && !over;
        if (force || novaInt !== lastHudNova || ready !== lastHudReady) {
          lastHudNova = novaInt;
          lastHudReady = ready;
          hud.setExtra2('NOVA', novaInt + '%');
          if (novaBtn) {
            novaBtn.disabled = !ready;
            novaBtn.classList.toggle('is-ready', ready);
            novaBtn.textContent = ready ? '⚡ NOVA 충격파 발동!' : '⚡ NOVA 충전 중 (' + novaInt + '%)';
          }
        }
      }

      function resetGame() {
        player = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, hitR: 5.5, invuln: 0 };
        pointerTarget = null;
        usingPointer = false;
        bullets = [];
        lasers = [];
        orbs = [];
        shockwaves = [];
        particles = [];
        popups = [];
        score = 0;
        elapsed = 0;
        wave = 1;
        shields = initShields;
        nova = initNova;
        grazes = 0;
        orbsCollected = 0;
        spawnTimers = { bullet: 0.4, spiral: 3.0, seeker: 5.5, laser: 8.5, orb: 0.8 };
        started = false;
        paused = false;
        over = false;
        shakeTime = 0;
        hud.onPauseChange(false);
        updateHud(true);
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function spawnParticles(x, y, color, count, speedMax) {
        const room = MAX_PARTICLES - particles.length;
        const n = Math.min(count, room);
        const maxS = speedMax || 190;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 40 + Math.random() * maxS;
          particles.push({
            x: x,
            y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.32 + Math.random() * 0.3,
            maxLife: 0.62,
            size: 2 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.8, maxLife: 0.8 });
      }

      function randomEdgePoint() {
        const side = Math.floor(Math.random() * 4);
        if (side === 0) return { x: Math.random() * W, y: -12 };
        if (side === 1) return { x: W + 12, y: Math.random() * H };
        if (side === 2) return { x: Math.random() * W, y: H + 12 };
        return { x: -12, y: Math.random() * H };
      }

      function spawnAimedBullet() {
        const pos = randomEdgePoint();
        const spread = (Math.random() - 0.5) * 0.45;
        const ang = Math.atan2(player.y - pos.y, player.x - pos.x) + spread;
        const spd = (145 + Math.min(180, elapsed * 2.8) + Math.random() * 45) * diffSpeed;
        bullets.push({
          x: pos.x,
          y: pos.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 5.5,
          color: '#fb7185',
          kind: 'orb',
          grazed: false
        });
      }

      function spawnSpiralBurst() {
        const margin = 48;
        const cx = margin + Math.random() * (W - margin * 2);
        const cy = margin + Math.random() * (H - margin * 2);
        const dx = cx - player.x;
        const dy = cy - player.y;
        if (dx * dx + dy * dy < 120 * 120) return;

        const count = Math.min(12, 6 + wave);
        const baseAng = Math.random() * Math.PI * 2;
        const spd = (115 + Math.min(100, wave * 12)) * diffSpeed;
        for (let i = 0; i < count; i++) {
          const a = baseAng + (i / count) * Math.PI * 2;
          bullets.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            r: 5,
            color: '#c084fc',
            kind: 'spiral',
            grazed: false
          });
        }
        spawnParticles(cx, cy, '#c084fc', 8, 90);
      }

      function spawnSeeker() {
        const pos = randomEdgePoint();
        bullets.push({
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          r: 7,
          color: '#ff3b9a',
          kind: 'seeker',
          ttl: 5.2,
          grazed: false
        });
      }

      function spawnLaser() {
        const horizontal = Math.random() < 0.5;
        const pos = horizontal
          ? Math.max(40, Math.min(H - 40, player.y + (Math.random() - 0.5) * 90))
          : Math.max(40, Math.min(W - 40, player.x + (Math.random() - 0.5) * 90));
        lasers.push({
          horizontal: horizontal,
          pos: pos,
          warnTime: 1.15,
          fireTime: 0.42,
          width: 16
        });
      }

      function spawnEnergyOrb() {
        if (orbs.length >= 3) return;
        const pad = 54;
        orbs.push({
          x: pad + Math.random() * (W - pad * 2),
          y: pad + Math.random() * (H - pad * 2),
          r: 10,
          ttl: 11
        });
      }

      function triggerNova() {
        if (!started || paused || over || nova < 100) return;
        nova = 0;
        shakeTime = 0.28;
        Arcade.Audio.playNova();
        shockwaves.push({ x: player.x, y: player.y, r: 14, maxR: 320, cleared: 0 });
        spawnParticles(player.x, player.y, '#38bdf8', 24, 280);
        updateHud();
      }

      function damagePlayer() {
        if (player.invuln > 0 || over) return;
        shields--;
        player.invuln = 1.45;
        shakeTime = 0.32;
        spawnParticles(player.x, player.y, '#fb7185', 20, 220);

        // In-place clear immediate danger around ship (no array allocation!)
        const safe2 = 95 * 95;
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          const dx = b.x - player.x;
          const dy = b.y - player.y;
          if (dx * dx + dy * dy <= safe2) GFX.swapRemove(bullets, i);
        }

        updateHud();

        if (shields <= 0) {
          over = true;
          Arcade.Audio.playGameOver();
          hud.onGameOver({
            score: Math.floor(score),
            title: 'SHIP DESTROYED',
            subtitle: elapsed.toFixed(1) + '초 동안 탄막을 견뎌냈습니다!',
            meta: { survived: elapsed },
            stats: [
              { label: '생존 시간', value: elapsed.toFixed(1) + 's' },
              { label: '도달 웨이브', value: wave },
              { label: 'GRAZE', value: grazes },
              { label: '에너지 코어', value: orbsCollected }
            ]
          });
        } else {
          Arcade.Audio.playDamage();
          addPopup(player.x, player.y - 18, 'SHIELD HIT!', '#fb7185');
        }
      }

      function update(dt) {
        for (let i = 0; i < stars.length; i++) {
          stars[i].y += stars[i].spd * dt;
          if (stars[i].y > H) {
            stars[i].y = 0;
            stars[i].x = Math.random() * W;
          }
        }

        if (!started || paused || over) return;

        elapsed += dt;
        wave = 1 + Math.floor(elapsed / 10);
        score += 12 * dt * (1 + (wave - 1) * 0.15) * scoreMult;
        nova = Math.min(100, nova + 2.2 * dt);

        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

        // Player movement
        let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

        if (kx !== 0 || ky !== 0) {
          usingPointer = false;
          const inv = 335 / Math.sqrt(kx * kx + ky * ky);
          player.vx = kx * inv;
          player.vy = ky * inv;
          player.x += player.vx * dt;
          player.y += player.vy * dt;
          player.angle = Math.atan2(player.vy, player.vx);
        } else if (inputMode === 'hybrid' && usingPointer && pointerTarget) {
          const dx = pointerTarget.x - player.x;
          const dy = pointerTarget.y - player.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 4) {
            const dist = Math.sqrt(d2);
            const step = Math.min(dist, 470 * dt);
            player.x += (dx / dist) * step;
            player.y += (dy / dist) * step;
            player.angle = Math.atan2(dy, dx);
          }
        }

        player.x = Math.max(16, Math.min(W - 16, player.x));
        player.y = Math.max(16, Math.min(H - 16, player.y));

        // Spawners
        spawnTimers.bullet -= dt;
        if (spawnTimers.bullet <= 0) {
          spawnAimedBullet();
          if (wave >= 3 && Math.random() < 0.4) spawnAimedBullet();
          spawnTimers.bullet = Math.max(0.18, (0.72 - elapsed * 0.008) * diffRate);
        }

        spawnTimers.spiral -= dt;
        if (spawnTimers.spiral <= 0) {
          spawnSpiralBurst();
          spawnTimers.spiral = Math.max(1.8, (4.6 - wave * 0.25) * diffRate);
        }

        if (elapsed >= 6) {
          spawnTimers.seeker -= dt;
          if (spawnTimers.seeker <= 0) {
            spawnSeeker();
            spawnTimers.seeker = Math.max(2.2, (5.5 - wave * 0.3) * diffRate);
          }
        }

        if (elapsed >= 10) {
          spawnTimers.laser -= dt;
          if (spawnTimers.laser <= 0) {
            spawnLaser();
            spawnTimers.laser = Math.max(2.8, (6.8 - wave * 0.32) * diffRate);
          }
        }

        spawnTimers.orb -= dt;
        if (spawnTimers.orb <= 0) {
          spawnEnergyOrb();
          spawnTimers.orb = 3.2;
        }

        // Shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.r += 720 * dt;
          for (let bi = bullets.length - 1; bi >= 0; bi--) {
            const b = bullets[bi];
            const dx = b.x - sw.x;
            const dy = b.y - sw.y;
            const reach = sw.r + b.r;
            if (dx * dx + dy * dy <= reach * reach) {
              sw.cleared++;
              score += 18;
              spawnParticles(b.x, b.y, '#38bdf8', 4, 110);
              GFX.swapRemove(bullets, bi);
            }
          }
          if (sw.r >= sw.maxR) {
            if (sw.cleared > 0) {
              addPopup(sw.x, sw.y - 20, 'NOVA x' + sw.cleared + ' (+' + (sw.cleared * 18) + ')', '#38bdf8');
            }
            GFX.swapRemove(shockwaves, i);
          }
        }

        // Energy Orbs
        const orbMagnet2 = 72 * 72;
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          o.ttl -= dt;
          if (o.ttl <= 0) { GFX.swapRemove(orbs, i); continue; }
          const dx = player.x - o.x;
          const dy = player.y - o.y;
          const d2 = dx * dx + dy * dy;
          const collectR = o.r + 14;
          if (d2 < collectR * collectR) {
            orbsCollected++;
            score += 65;
            const wasReady = nova >= 100;
            nova = Math.min(100, nova + 26);
            Arcade.Audio.playEat(orbsCollected % 8);
            spawnParticles(o.x, o.y, '#fbbf24', 10, 140);
            addPopup(o.x, o.y - 10, !wasReady && nova >= 100 ? 'NOVA READY!' : '+65', '#fbbf24');
            GFX.swapRemove(orbs, i);
          } else if (d2 < orbMagnet2 && d2 > 1) {
            const invD = (160 * dt) / Math.sqrt(d2);
            o.x += dx * invD;
            o.y += dy * invD;
          }
        }

        // Bullets update & squared-distance collision
        const seekerFactor = Math.min(1, dt * 3.2);
        const seekerSpd = 135 + Math.min(70, wave * 8);
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          if (b.kind === 'seeker') {
            b.ttl -= dt;
            if (b.ttl <= 0) {
              spawnParticles(b.x, b.y, b.color, 5, 80);
              GFX.swapRemove(bullets, i);
              continue;
            }
            const ang = Math.atan2(player.y - b.y, player.x - b.x);
            b.vx += (Math.cos(ang) * seekerSpd - b.vx) * seekerFactor;
            b.vy += (Math.sin(ang) * seekerSpd - b.vy) * seekerFactor;
          }

          b.x += b.vx * dt;
          b.y += b.vy * dt;

          if (b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) {
            GFX.swapRemove(bullets, i);
            continue;
          }

          const dx = b.x - player.x;
          const dy = b.y - player.y;
          const d2 = dx * dx + dy * dy;
          const hitR = b.r + player.hitR;
          if (d2 < hitR * hitR) {
            GFX.swapRemove(bullets, i);
            damagePlayer();
            if (over) return;
          } else if (!b.grazed && player.invuln <= 0) {
            const grazeR = hitR + 18;
            if (d2 < grazeR * grazeR) {
              b.grazed = true;
              grazes++;
              score += 8;
              nova = Math.min(100, nova + 3.5);
              spawnParticles(player.x, player.y, '#38bdf8', 3, 70);
            }
          }
        }

        // Lasers
        for (let i = lasers.length - 1; i >= 0; i--) {
          const lz = lasers[i];
          if (lz.warnTime > 0) {
            lz.warnTime -= dt;
            if (lz.warnTime <= 0) Arcade.Audio.playBounce(1.8);
          } else {
            lz.fireTime -= dt;
            const hitDist = lz.horizontal ? Math.abs(player.y - lz.pos) : Math.abs(player.x - lz.pos);
            if (hitDist < lz.width * 0.5 + player.hitR) {
              damagePlayer();
              if (over) return;
            }
            if (lz.fireTime <= 0) GFX.swapRemove(lasers, i);
          }
        }

        updateHud();
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const m = (shakeTime / 0.32) * 8;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        ctx.fillStyle = '#050814';
        ctx.fillRect(0, 0, W, H);

        // Fast pixel-rect starfield (zero arc tessellation!)
        ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const sz = s.r * 1.7;
          ctx.fillRect(s.x, s.y, sz, sz);
        }

        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('WAVE ' + wave + '  ·  ' + elapsed.toFixed(1) + 's', 14, 24);

        if (nova >= 100 && started && !over) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#38bdf8';
          ctx.fillText('⚡ NOVA READY [SPACE / CLICK]', W - 14, 24);
        }

        // Lasers (layered glow, zero shadowBlur)
        for (let i = 0; i < lasers.length; i++) {
          const lz = lasers[i];
          if (lz.warnTime > 0) {
            ctx.strokeStyle = 'rgba(251, 113, 133, ' + (0.35 + Math.sin(elapsed * 28) * 0.25) + ')';
            ctx.lineWidth = 2;
            ctx.setLineDash([10, 8]);
            ctx.beginPath();
            if (lz.horizontal) { ctx.moveTo(0, lz.pos); ctx.lineTo(W, lz.pos); }
            else { ctx.moveTo(lz.pos, 0); ctx.lineTo(lz.pos, H); }
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = 'rgba(251, 113, 133, 0.28)';
            if (lz.horizontal) ctx.fillRect(0, lz.pos - lz.width, W, lz.width * 2);
            else ctx.fillRect(lz.pos - lz.width, 0, lz.width * 2, H);

            ctx.fillStyle = 'rgba(251, 113, 133, 0.88)';
            if (lz.horizontal) ctx.fillRect(0, lz.pos - lz.width * 0.5, W, lz.width);
            else ctx.fillRect(lz.pos - lz.width * 0.5, 0, lz.width, H);

            ctx.fillStyle = '#ffffff';
            if (lz.horizontal) ctx.fillRect(0, lz.pos - 3, W, 6);
            else ctx.fillRect(lz.pos - 3, 0, 6, H);
          }
        }

        // Shockwaves (double-ring glow)
        for (let i = 0; i < shockwaves.length; i++) {
          const sw = shockwaves[i];
          const alpha = Math.max(0, 1 - sw.r / sw.maxR);
          ctx.globalAlpha = alpha * 0.38;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Energy Orbs (cached glow sprite)
        for (let i = 0; i < orbs.length; i++) {
          const o = orbs[i];
          GFX.drawGlowDot(ctx, o.x, o.y, '#fbbf24', o.r, true);
        }

        // Bullets (zero shadowBlur!)
        for (let i = 0; i < bullets.length; i++) {
          const b = bullets[i];
          if (b.kind === 'seeker') {
            GFX.drawGlowDot(ctx, b.x, b.y, '#ff3b9a', b.r, true);
          } else {
            GFX.drawGlowDot(ctx, b.x, b.y, b.color, b.r, true);
          }
        }

        // Player Ship
        const blinkSkip = player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0;
        if (!blinkSkip && !over) {
          GFX.drawGlowDot(ctx, player.x, player.y, '#38bdf8', 11, false);
          ctx.save();
          ctx.translate(player.x, player.y);

          if (nova >= 100) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 20 + Math.sin(elapsed * 8) * 2.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.rotate(player.angle);
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(15, 0);
          ctx.lineTo(-11, -10);
          ctx.lineTo(-6, 0);
          ctx.lineTo(-11, 10);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, player.hitR * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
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

        // Popups
        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = popups.length - 1; i >= 0; i--) {
          const pop = popups[i];
          pop.life -= dt;
          if (pop.life <= 0) { GFX.swapRemove(popups, i); continue; }
          pop.y -= 30 * dt;
          ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        if (!started && !over) {
          ctx.fillStyle = 'rgba(5, 8, 20, 0.76)';
          ctx.fillRect(W / 2 - 190, H / 2 + 40, 380, 74);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 190, H / 2 + 40, 380, 74);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText('클릭 또는 이동 키를 눌러 출격!', W / 2, H / 2 + 72);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('황금 에너지 코어를 먹어 NOVA를 100% 충전하세요', W / 2, H / 2 + 98);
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

      function getCanvasPos(e) {
        const rect = canvas.getBoundingClientRect();
        const thumbLift = (isMob || e.pointerType === 'touch') ? 38 : 0;
        return {
          x: ((e.clientX - rect.left) / rect.width) * W,
          y: Math.max(18, ((e.clientY - rect.top) / rect.height) * H - thumbLift)
        };
      }

      function onPointerMove(e) {
        if ((inputMode !== 'hybrid' && !isMob && e.pointerType !== 'touch') || paused || over) return;
        pointerTarget = getCanvasPos(e);
        usingPointer = true;
      }

      function onPointerDown(e) {
        if (paused || over) return;
        if (inputMode === 'hybrid' || isMob || e.pointerType === 'touch') {
          pointerTarget = getCanvasPos(e);
          usingPointer = true;
        }
        if (!started) { beginRun(); return; }
        // In Mobile mode or touch, use the dedicated NOVA button so dragging never misfires!
        if (!isMob && e.pointerType !== 'touch') triggerNova();
      }

      function onNovaBtnClick(e) {
        e.preventDefault();
        triggerNova();
      }

      function onKeyDown(e) {
        if (over) return;
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); keys.up = true; beginRun(); }
        else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); keys.down = true; beginRun(); }
        else if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); keys.left = true; beginRun(); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); keys.right = true; beginRun(); }
        else if (c === 'Space') {
          e.preventDefault();
          if (!started) beginRun();
          else triggerNova();
        }
      }

      function onKeyUp(e) {
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') keys.up = false;
        else if (c === 'ArrowDown' || c === 'KeyS') keys.down = false;
        else if (c === 'ArrowLeft' || c === 'KeyA') keys.left = false;
        else if (c === 'ArrowRight' || c === 'KeyD') keys.right = false;
      }

      function onStageClick(e) {
        const modeBtn = e.target.closest('[data-mode]');
        if (modeBtn) {
          inputMode = modeBtn.dataset.mode;
          stageEl.querySelectorAll('[data-mode]').forEach(function (b) {
            b.classList.toggle('active', b === modeBtn);
          });
          if (inputMode === 'keyboard') usingPointer = false;
          Arcade.Audio.playClick();
        }
      }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerDown);
      if (novaBtn) novaBtn.addEventListener('pointerdown', onNovaBtnClick);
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
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          if (novaBtn) novaBtn.removeEventListener('pointerdown', onNovaBtnClick);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
