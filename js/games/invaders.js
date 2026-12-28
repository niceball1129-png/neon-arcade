(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 680;
  const H = 480;
  const MAX_PARTICLES = 110;

  window.Arcade.Games.invaders = {
    meta: {
      id: 'invaders',
      title: '갤럭틱 인베이더',
      subtitle: 'GALACTIC INVADERS',
      tag: '슈팅',
      accent: '#22c55e',
      accentRgb: '34, 197, 94',
      description: '네온 에일리언 편대를 레이저로 격추하고, 미스터리 UFO를 저격해 트리플 샷 파워업을 얻으세요!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="9" y="6" width="10" height="4" rx="1" fill="currentColor"/>' +
        '<rect x="6" y="10" width="16" height="5" rx="1" fill="currentColor"/>' +
        '<rect x="9" y="11" width="2.5" height="2.5" fill="#050814"/>' +
        '<rect x="16.5" y="11" width="2.5" height="2.5" fill="#050814"/>' +
        '<rect x="7" y="15" width="3" height="3" fill="currentColor"/>' +
        '<rect x="18" y="15" width="3" height="3" fill="currentColor"/>' +
        '<rect x="13" y="20" width="2" height="5" rx="1" fill="#fbbf24"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('invaders', config)
        : { difficulty: 'normal', fireMode: 'auto', shields: 'on' };

      const diff = cfg.difficulty;
      const autoFire = cfg.fireMode !== 'manual';
      const useShields = cfg.shields !== 'off';
      const initLives = diff === 'easy' ? 5 : diff === 'hard' ? 2 : 3;
      const enemyRateMult = diff === 'easy' ? 1.35 : diff === 'hard' ? 0.72 : 1.0;
      const enemySpdMult = diff === 'easy' ? 0.82 : diff === 'hard' ? 1.24 : 1.0;
      const scoreMult = (diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0) * (useShields ? 1.0 : 1.3);

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const diffLbl = diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통';
      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLbl + '</b> · ' + (autoFire ? '자동 연사' : '수동 발사(Space)') + ' · 방어막 ' + (useShields ? 'ON' : 'OFF(1.3x)') + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="680" height="480"></canvas>' +
        '<div class="invaders-touch-row">' +
          '<div id="inv-touch-pad" class="mobile-touch-pad">◀ 좌우로 드래그해 전투기 조종 ▶</div>' +
          (!autoFire ? '<button id="inv-fire-btn" class="invaders-fire-btn" type="button">🔥 발사</button>' : '') +
        '</div>';

      const canvas = stageEl.querySelector('canvas');
      const touchPad = stageEl.querySelector('#inv-touch-pad');
      const fireBtn = stageEl.querySelector('#inv-fire-btn');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 680px)');

      // Pre-bake 2 animation frames per alien row color (+ white flash) so 40 aliens = 40 drawImage blits!
      const ROW_COLORS = ['#fb7185', '#c084fc', '#38bdf8', '#22c55e', '#fbbf24'];
      const alienSpriteCache = Object.create(null);
      function bakeAlienSprite(color, legOff) {
        const off = document.createElement('canvas');
        off.width = 30;
        off.height = 24;
        const c = off.getContext('2d');
        const cx = 15, cy = 12;
        c.fillStyle = color;
        c.fillRect(cx - 11, cy - 7, 22, 11);
        c.fillRect(cx - 7, cy - 10, 14, 3);
        c.fillRect(cx - 13, cy - 3 + legOff, 3, 7);
        c.fillRect(cx + 10, cy - 3 + legOff, 3, 7);
        c.fillRect(cx - 7, cy + 4, 4, 4 - legOff);
        c.fillRect(cx + 3, cy + 4, 4, 4 - legOff);
        c.fillStyle = '#050814';
        c.fillRect(cx - 6, cy - 4, 3.5, 3.5);
        c.fillRect(cx + 2.5, cy - 4, 3.5, 3.5);
        return off;
      }
      ROW_COLORS.forEach(function (col) {
        alienSpriteCache[col] = [bakeAlienSprite(col, 0), bakeAlienSprite(col, 2)];
      });
      alienSpriteCache['#ffffff'] = [bakeAlienSprite('#ffffff', 0), bakeAlienSprite('#ffffff', 2)];

      hud.setControlsHint(
        isMob
          ? '<span>하단 <b>슬라이드 패드</b>를 좌우로 드래그해 전투기 조종 (' + (autoFire ? '자동 연사!' : '우측 🔥 발사 버튼') + ')</span><span>빨간 <b>UFO</b> 격추 시 트리플 레이저 발동!</span>'
          : '<span><kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> 또는 마우스로 전투기 이동</span>' +
            '<span>' + (autoFire ? '자동 연사 활성화 · <kbd>Space</kbd>로 시작' : '<kbd>Space</kbd> / 클릭으로 레이저 발사') + '</span>' +
            '<span>상단 빨간 <b>UFO</b> 격추 시 8초간 트리플 레이저 발동!</span>'
      );

      let player = { x: W / 2, y: H - 34, w: 36, h: 16, invuln: 0, fireCd: 0, tripleTimer: 0 };
      let aliens = [];
      let shields = [];
      let pBullets = [];
      let eBullets = [];
      let ufo = null;
      let ufoTimer = 11;
      let particles = [];
      let popups = [];
      let stars = [];

      let alienDir = 1;
      let enemyFireTimer = 1.0;
      let animTick = 0;
      let score = 0;
      let lives = initLives;
      let wave = 1;
      let kills = 0;
      let ufosDown = 0;
      let shakeTime = 0;
      let waveBanner = { text: '', ttl: 0 };

      let keys = { left: false, right: false, fire: false };
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      for (let i = 0; i < 42; i++) {
        stars.push({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 1.4, spd: 12 + Math.random() * 24 });
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('WAVE', wave);
        hud.setExtra2('LIVES', '♥'.repeat(Math.max(0, lives)) || '0');
      }

      function buildShields() {
        shields = [];
        if (!useShields) return;
        const centers = [145, W / 2, W - 145];
        for (let b = 0; b < centers.length; b++) {
          const cx = centers[b];
          const bw = 12;
          const bh = 9;
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 6; c++) {
              if (r === 2 && (c === 2 || c === 3)) continue;
              shields.push({
                x: cx - 3 * bw + c * bw,
                y: H - 102 + r * bh,
                w: bw - 1,
                h: bh - 1,
                hp: 2
              });
            }
          }
        }
      }

      function buildWave(num) {
        aliens = [];
        const rows = Math.min(5, 4 + Math.floor((num - 1) / 2));
        const cols = 10;
        const startX = 86;
        const startY = 66;
        const gapX = 52;
        const gapY = 38;
        const rowColors = ['#fb7185', '#c084fc', '#38bdf8', '#22c55e', '#fbbf24'];

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hp = r === 0 && num >= 2 ? 2 : 1;
            aliens.push({
              x: startX + c * gapX,
              y: startY + r * gapY,
              w: 28,
              h: 20,
              hp: hp,
              maxHp: hp,
              color: rowColors[r % rowColors.length],
              pts: (rows - r) * 20,
              flash: 0
            });
          }
        }
        alienDir = 1;
        eBullets = [];
        pBullets = [];
        waveBanner = { text: 'WAVE ' + num, ttl: 1.5 };
        updateHud();
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 55 + Math.random() * 190;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.3 + Math.random() * 0.28,
            maxLife: 0.58,
            size: 2 + Math.random() * 2.8,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.85, maxLife: 0.85 });
      }

      function resetGame() {
        player = { x: W / 2, y: H - 34, w: 36, h: 16, invuln: 0, fireCd: 0, tripleTimer: 0 };
        pBullets = [];
        eBullets = [];
        ufo = null;
        ufoTimer = 10;
        particles = [];
        popups = [];
        score = 0;
        lives = initLives;
        wave = 1;
        kills = 0;
        ufosDown = 0;
        shakeTime = 0;
        enemyFireTimer = 1.0;
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        buildShields();
        buildWave(1);
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function shootPlayer() {
        if (player.fireCd > 0) return;
        player.fireCd = player.tripleTimer > 0 ? 0.2 : 0.26;
        if (player.tripleTimer > 0) {
          pBullets.push({ x: player.x, y: player.y - 12, vx: 0, vy: -520, color: '#fbbf24' });
          pBullets.push({ x: player.x - 10, y: player.y - 8, vx: -95, vy: -510, color: '#fbbf24' });
          pBullets.push({ x: player.x + 10, y: player.y - 8, vx: 95, vy: -510, color: '#fbbf24' });
        } else {
          pBullets.push({ x: player.x, y: player.y - 12, vx: 0, vy: -520, color: '#22c55e' });
        }
        Arcade.Audio.playClick();
      }

      function hitPlayer() {
        if (player.invuln > 0 || over) return;
        lives--;
        player.invuln = 1.4;
        player.tripleTimer = 0;
        shakeTime = 0.3;
        spawnParticles(player.x, player.y, '#fb7185', 22);
        updateHud();

        if (lives <= 0) {
          endGame('전투기가 격파되었습니다!');
        } else {
          Arcade.Audio.playDamage();
          addPopup(player.x, player.y - 20, 'HIT!', '#fb7185');
        }
      }

      function endGame(reason) {
        over = true;
        Arcade.Audio.playGameOver();
        hud.onGameOver({
          score: score,
          title: 'INVASION ALERT',
          subtitle: reason,
          meta: { wave: wave, kills: kills, ufos: ufosDown },
          stats: [
            { label: '도달 웨이브', value: wave },
            { label: '격추 수', value: kills },
            { label: 'UFO 격추', value: ufosDown }
          ]
        });
      }

      function update(dt) {
        for (let i = 0; i < stars.length; i++) {
          stars[i].y += stars[i].spd * dt;
          if (stars[i].y > H) { stars[i].y = 0; stars[i].x = Math.random() * W; }
        }
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (waveBanner.ttl > 0) waveBanner.ttl -= dt;

        if (!started || paused || over) return;

        animTick += dt;
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.fireCd > 0) player.fireCd = Math.max(0, player.fireCd - dt);
        if (player.tripleTimer > 0) player.tripleTimer = Math.max(0, player.tripleTimer - dt);

        // Player movement & firing
        const pSpd = 380;
        if (keys.left) player.x -= pSpd * dt;
        if (keys.right) player.x += pSpd * dt;
        player.x = Math.max(24, Math.min(W - 24, player.x));

        if (autoFire || keys.fire) shootPlayer();

        // Mystery UFO
        if (!ufo) {
          ufoTimer -= dt;
          if (ufoTimer <= 0) {
            const fromLeft = Math.random() < 0.5;
            ufo = { x: fromLeft ? -28 : W + 28, y: 34, vx: (fromLeft ? 1 : -1) * 145, w: 40, h: 16 };
            ufoTimer = 14 + Math.random() * 8;
          }
        } else {
          ufo.x += ufo.vx * dt;
          if (ufo.x < -50 || ufo.x > W + 50) ufo = null;
        }

        // Alien formation march + AABB tracking for fast bullet broad-phase reject
        const ratioLeft = Math.max(0.15, aliens.length / 40);
        const marchSpd = (36 + wave * 9) * enemySpdMult / Math.pow(ratioLeft, 0.45);
        let hitEdge = false;
        let aMinX = 9999, aMaxX = -9999, aMinY = 9999, aMaxY = -9999;
        for (let i = 0; i < aliens.length; i++) {
          const a = aliens[i];
          if (a.flash > 0) a.flash = Math.max(0, a.flash - dt * 6);
          a.x += alienDir * marchSpd * dt;
          if ((alienDir > 0 && a.x + a.w * 0.5 > W - 20) || (alienDir < 0 && a.x - a.w * 0.5 < 20)) {
            hitEdge = true;
          }
          if (a.x - 18 < aMinX) aMinX = a.x - 18;
          if (a.x + 18 > aMaxX) aMaxX = a.x + 18;
          if (a.y - 16 < aMinY) aMinY = a.y - 16;
          if (a.y + 16 > aMaxY) aMaxY = a.y + 16;
        }
        if (hitEdge) {
          alienDir *= -1;
          aMinY += 18;
          aMaxY += 18;
          for (let i = 0; i < aliens.length; i++) {
            aliens[i].y += 18;
            if (aliens[i].y + aliens[i].h * 0.5 >= player.y - 16) {
              endGame('외계 편대가 방어선을 돌파했습니다!');
              return;
            }
          }
        }

        // Enemy firing from random front-line aliens
        enemyFireTimer -= dt;
        if (enemyFireTimer <= 0 && aliens.length > 0) {
          const shooter = aliens[Math.floor(Math.random() * aliens.length)];
          eBullets.push({
            x: shooter.x,
            y: shooter.y + 12,
            vy: (210 + wave * 18) * enemySpdMult
          });
          enemyFireTimer = Math.max(0.28, (1.05 - wave * 0.08) * enemyRateMult);
        }

        // Player bullets
        for (let i = pBullets.length - 1; i >= 0; i--) {
          const b = pBullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < -12 || b.x < -10 || b.x > W + 10) { GFX.swapRemove(pBullets, i); continue; }

          // Check UFO
          if (ufo && Math.abs(b.x - ufo.x) < ufo.w * 0.5 + 4 && Math.abs(b.y - ufo.y) < ufo.h * 0.5 + 6) {
            const pts = Math.round(250 * scoreMult);
            score += pts;
            ufosDown++;
            player.tripleTimer = 8.0;
            shakeTime = 0.2;
            Arcade.Audio.playBonus();
            spawnParticles(ufo.x, ufo.y, '#fbbf24', 22);
            addPopup(ufo.x, ufo.y + 10, 'TRIPLE SHOT! +' + pts, '#fbbf24');
            ufo = null;
            GFX.swapRemove(pBullets, i);
            updateHud();
            continue;
          }

          // Check Shields (Y-band broad-phase skips 92% of checks!)
          let removed = false;
          if (shields.length > 0 && b.y >= H - 106 && b.y <= H - 70) {
            for (let si = shields.length - 1; si >= 0; si--) {
              const sh = shields[si];
              if (b.x >= sh.x && b.x <= sh.x + sh.w && b.y >= sh.y && b.y <= sh.y + sh.h) {
                sh.hp--;
                if (sh.hp <= 0) GFX.swapRemove(shields, si);
                GFX.swapRemove(pBullets, i);
                removed = true;
                break;
              }
            }
          }
          if (removed) continue;

          // Check Aliens (formation AABB broad-phase reject!)
          if (b.x >= aMinX && b.x <= aMaxX && b.y >= aMinY && b.y <= aMaxY) {
            for (let ai = aliens.length - 1; ai >= 0; ai--) {
              const a = aliens[ai];
              if (Math.abs(b.x - a.x) < a.w * 0.5 + 4 && Math.abs(b.y - a.y) < a.h * 0.5 + 6) {
                a.hp--;
                a.flash = 1;
                GFX.swapRemove(pBullets, i);
                if (a.hp <= 0) {
                  kills++;
                  score += Math.round(a.pts * scoreMult);
                  Arcade.Audio.playBrick(0, kills % 10);
                  spawnParticles(a.x, a.y, a.color, 10);
                  GFX.swapRemove(aliens, ai);
                } else {
                  Arcade.Audio.playBrick(1, 0);
                }
                updateHud();
                break;
              }
            }
          }
        }

        // Enemy bullets
        for (let i = eBullets.length - 1; i >= 0; i--) {
          const b = eBullets[i];
          b.y += b.vy * dt;
          if (b.y > H + 12) { GFX.swapRemove(eBullets, i); continue; }

          let hitShield = false;
          if (shields.length > 0 && b.y >= H - 106 && b.y <= H - 70) {
            for (let si = shields.length - 1; si >= 0; si--) {
              const sh = shields[si];
              if (b.x >= sh.x - 2 && b.x <= sh.x + sh.w + 2 && b.y >= sh.y && b.y <= sh.y + sh.h) {
                sh.hp--;
                spawnParticles(b.x, b.y, '#22c55e', 4);
                if (sh.hp <= 0) GFX.swapRemove(shields, si);
                GFX.swapRemove(eBullets, i);
                hitShield = true;
                break;
              }
            }
          }
          if (hitShield) continue;

          if (Math.abs(b.x - player.x) < player.w * 0.45 && Math.abs(b.y - player.y) < 12) {
            GFX.swapRemove(eBullets, i);
            hitPlayer();
            if (over) return;
          }
        }

        // Wave cleared!
        if (aliens.length === 0) {
          wave++;
          score += Math.round(200 * wave * scoreMult);
          Arcade.Audio.playWin();
          buildWave(wave);
        }
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const m = (shakeTime / 0.3) * 6;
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

        // Triple shot status
        if (player.tripleTimer > 0) {
          ctx.fillStyle = '#fbbf24';
          ctx.font = '800 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText('⚡ TRIPLE LASER ' + player.tripleTimer.toFixed(1) + 's', 14, 22);
        }

        // Shields (batched in 2 fillStyle passes instead of per-block fillStyle changes)
        if (shields.length > 0) {
          ctx.fillStyle = '#22c55e';
          for (let i = 0; i < shields.length; i++) {
            const sh = shields[i];
            if (sh.hp >= 2) ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
          }
          ctx.fillStyle = 'rgba(34, 197, 94, 0.48)';
          for (let i = 0; i < shields.length; i++) {
            const sh = shields[i];
            if (sh.hp === 1) ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
          }
        }

        // UFO
        if (ufo) {
          GFX.drawGlowDot(ctx, ufo.x, ufo.y, '#ef4444', 12, false);
          ctx.fillStyle = '#ef4444';
          GFX.roundRect(ctx, ufo.x - 20, ufo.y - 6, 40, 12, 6);
          ctx.fill();
          ctx.fillStyle = '#fecaca';
          GFX.roundRect(ctx, ufo.x - 10, ufo.y - 11, 20, 7, 4);
          ctx.fill();
        }

        // Aliens (single cached drawImage blit per alien instead of 8 fillRects!)
        const frameIdx = Math.floor(animTick * 3) & 1;
        for (let i = 0; i < aliens.length; i++) {
          const a = aliens[i];
          const pair = alienSpriteCache[a.flash > 0 ? '#ffffff' : a.color];
          ctx.drawImage(pair[frameIdx], a.x - 15, a.y - 12);
        }

        // Player bullets
        for (let i = 0; i < pBullets.length; i++) {
          const b = pBullets[i];
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x - 2, b.y - 7, 4, 14);
        }

        // Enemy bullets
        for (let i = 0; i < eBullets.length; i++) {
          const b = eBullets[i];
          GFX.drawGlowDot(ctx, b.x, b.y, '#fb7185', 4.5, true);
        }

        // Player Cannon
        const blink = player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0;
        if (!blink && !over) {
          const pCol = player.tripleTimer > 0 ? '#fbbf24' : '#22c55e';
          GFX.drawGlowDot(ctx, player.x, player.y, pCol, 12, false);
          ctx.fillStyle = pCol;
          ctx.beginPath();
          ctx.moveTo(player.x, player.y - 14);
          ctx.lineTo(player.x + 18, player.y + 8);
          ctx.lineTo(player.x + 6, player.y + 4);
          ctx.lineTo(player.x - 6, player.y + 4);
          ctx.lineTo(player.x - 18, player.y + 8);
          ctx.closePath();
          ctx.fill();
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
          pop.y -= 30 * dt;
          ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        if (waveBanner.ttl > 0 && started) {
          ctx.globalAlpha = Math.min(1, waveBanner.ttl);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '900 28px "JetBrains Mono", monospace';
          ctx.fillText(waveBanner.text, W / 2, H / 2);
          ctx.globalAlpha = 1;
        }

        if (!started && !over) {
          ctx.fillStyle = 'rgba(5, 8, 20, 0.78)';
          ctx.fillRect(W / 2 - 185, H / 2 + 24, 370, 74);
          ctx.strokeStyle = 'rgba(34, 197, 94, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 185, H / 2 + 24, 370, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText('클릭 또는 SPACE 키로 요격 시작!', W / 2, H / 2 + 56);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('빨간 UFO를 맞추면 트리플 레이저 파워업!', W / 2, H / 2 + 80);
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
        const c = e.code;
        if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); keys.left = true; beginRun(); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); keys.right = true; beginRun(); }
        else if (c === 'Space') { e.preventDefault(); keys.fire = true; beginRun(); }
      }

      function onKeyUp(e) {
        const c = e.code;
        if (c === 'ArrowLeft' || c === 'KeyA') keys.left = false;
        else if (c === 'ArrowRight' || c === 'KeyD') keys.right = false;
        else if (c === 'Space') keys.fire = false;
      }

      function moveFromEl(clientX, refEl) {
        if (paused || over) return;
        const rect = (refEl || canvas).getBoundingClientRect();
        if (!rect.width) return;
        const rel = ((clientX - rect.left) / rect.width) * W;
        player.x = Math.max(24, Math.min(W - 24, rel));
      }

      function onPointerMove(e) { moveFromEl(e.clientX, canvas); }
      function onPointerDown(e) {
        moveFromEl(e.clientX, canvas);
        if (!started && !over) beginRun();
        keys.fire = true;
      }
      function onPadMove(e) { e.preventDefault(); moveFromEl(e.clientX, touchPad); }
      function onPadDown(e) {
        e.preventDefault();
        moveFromEl(e.clientX, touchPad);
        if (!started && !over) beginRun();
      }
      function onFireBtnDown(e) {
        e.preventDefault();
        if (!started && !over) beginRun();
        keys.fire = true;
      }

      function onPointerUp() { keys.fire = false; }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerDown);
      if (touchPad) {
        touchPad.addEventListener('pointermove', onPadMove);
        touchPad.addEventListener('pointerdown', onPadDown);
      }
      if (fireBtn) fireBtn.addEventListener('pointerdown', onFireBtnDown);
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
          if (touchPad) {
            touchPad.removeEventListener('pointermove', onPadMove);
            touchPad.removeEventListener('pointerdown', onPadDown);
          }
          if (fireBtn) fireBtn.removeEventListener('pointerdown', onFireBtnDown);
          window.removeEventListener('pointerup', onPointerUp);
        }
      };
    }
  };
})();
