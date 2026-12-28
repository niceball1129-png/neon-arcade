(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 460;
  const H = 520;
  const SLAB_H = 26;
  const BASE_W = 210;
  const MAX_PARTICLES = 90;

  function hslNeon(floor) {
    const hue = (210 + floor * 14) % 360;
    return 'hsl(' + hue + ', 92%, 62%)';
  }

  window.Arcade.Games.stack = {
    meta: {
      id: 'stack',
      title: '네온 스택 타워',
      subtitle: 'NEON STACK',
      tag: '타이밍',
      accent: '#818cf8',
      accentRgb: '129, 140, 248',
      description: '좌우로 왕복하는 네온 블록을 정확한 타이밍에 쌓아 올리세요! 5연속 PERFECT 시 블록 폭이 다시 확장됩니다.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<rect x="4" y="20" width="20" height="4.5" rx="1.5" fill="#38bdf8"/>' +
        '<rect x="6" y="14" width="16" height="4.5" rx="1.5" fill="currentColor"/>' +
        '<rect x="8" y="8" width="12" height="4.5" rx="1.5" fill="#c084fc"/>' +
        '<rect x="10" y="3" width="8" height="3.5" rx="1.2" fill="#fbbf24"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('stack', config)
        : { difficulty: 'normal', precision: 'normal' };

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const diff = cfg.difficulty;
      const baseSpeed = diff === 'easy' ? 195 : diff === 'hard' ? 320 : 250;
      const perfectTol = cfg.precision === 'relaxed' ? 11 : cfg.precision === 'strict' ? 4.5 : 7.5;
      const scoreMult = (diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0) * (cfg.precision === 'strict' ? 1.3 : 1.0);

      const diffLbl = diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통';
      const precLbl = cfg.precision === 'relaxed' ? '판정 넉넉함' : cfg.precision === 'strict' ? '정밀 판정 (1.3x)' : '표준 판정';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLbl + '</b> · ' + precLbl + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="460" height="520"></canvas>' +
        '<button id="stack-tap-bar" class="mobile-tap-bar" type="button">🧱 화면 또는 여기를 탭해 블록 쌓기!</button>';

      const canvas = stageEl.querySelector('canvas');
      const tapBar = stageEl.querySelector('#stack-tap-bar');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 440px)');

      const bgLayer = GFX.createLayer(W, H, function (c) {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#070917');
        g.addColorStop(1, '#121030');
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(129, 140, 248, 0.06)';
        c.lineWidth = 1;
        c.beginPath();
        for (let y = 40; y < H; y += 40) { c.moveTo(0, y); c.lineTo(W, y); }
        c.stroke();
      });

      hud.setControlsHint(
        isMob
          ? '<span>화면이나 하단 <b>🧱 블록 쌓기 버튼</b>을 타이밍에 맞춰 탭하세요!</span><span>5연속 PERFECT 시 블록 폭 회복!</span>'
          : '<span><kbd>Space</kbd> 또는 화면 클릭으로 블록 쌓기</span><span>5연속 <b>PERFECT</b> 성공 시 블록 폭이 다시 넓어집니다!</span>'
      );

      let tower = [];
      let moving = null;
      let debris = [];
      let flashes = [];
      let particles = [];
      let popups = [];

      let camY = 0;
      let targetCamY = 0;
      let score = 0;
      let floors = 0;
      let perfectStreak = 0;
      let maxStreak = 0;
      let shakeTime = 0;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let dirty = true;
      let rafId = 0;
      let lastTs = 0;

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('FLOOR', floors);
        hud.setExtra2('PERFECT', perfectStreak + (perfectStreak >= 3 ? ' 🔥' : ''));
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 165;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 40,
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6,
            size: 2.2 + Math.random() * 2.8,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.85, maxLife: 0.85 });
      }

      function spawnMovingSlab() {
        const top = tower[tower.length - 1];
        const nextFloor = tower.length;
        const spd = Math.min(540, baseSpeed + nextFloor * 6.5);
        const fromLeft = nextFloor % 2 === 1;
        moving = {
          x: fromLeft ? 14 : W - top.w - 14,
          y: top.y - SLAB_H,
          w: top.w,
          vx: (fromLeft ? 1 : -1) * spd,
          color: hslNeon(nextFloor)
        };
        const desiredTopScreenY = H * 0.54;
        targetCamY = Math.max(0, desiredTopScreenY - moving.y);
      }

      function resetGame() {
        const baseY = H - 72;
        tower = [
          { x: (W - BASE_W) * 0.5, y: baseY, w: BASE_W, color: hslNeon(0) }
        ];
        debris = [];
        flashes = [];
        particles = [];
        popups = [];
        camY = 0;
        targetCamY = 0;
        score = 0;
        floors = 0;
        perfectStreak = 0;
        maxStreak = 0;
        shakeTime = 0;
        started = false;
        paused = false;
        over = false;
        dirty = true;
        hud.onPauseChange(false);
        spawnMovingSlab();
        updateHud();
      }

      function dropSlab() {
        if (over || paused) return;
        dirty = true;
        if (!started) {
          started = true;
          Arcade.Audio.playStart();
          hud.notifyStart();
          return;
        }

        const prev = tower[tower.length - 1];
        const diffX = moving.x - prev.x;
        const absDiff = Math.abs(diffX);

        // Complete miss -> Game Over
        if (absDiff >= prev.w) {
          debris.push({ x: moving.x, y: moving.y, w: moving.w, vx: moving.vx * 0.25, vy: 20, rot: 0, vrot: moving.vx > 0 ? 2 : -2, color: moving.color, life: 1.2 });
          moving = null;
          over = true;
          shakeTime = 0.3;
          Arcade.Audio.playGameOver();
          hud.onGameOver({
            score: score,
            won: floors >= 25,
            title: floors >= 30 ? 'SKY TOWER!' : 'TOWER COLLAPSED',
            subtitle: floors + '층까지 쌓아 올렸습니다! (최대 연속 PERFECT ' + maxStreak + ')',
            meta: { floors: floors, maxStreak: maxStreak },
            stats: [
              { label: '쌓은 층수', value: floors + '층' },
              { label: '최대 PERFECT', value: maxStreak + '연속' }
            ]
          });
          return;
        }

        floors++;

        if (absDiff <= perfectTol) {
          // PERFECT alignment!
          perfectStreak++;
          if (perfectStreak > maxStreak) maxStreak = perfectStreak;
          let newW = prev.w;
          let newX = prev.x;

          // Every 5 consecutive perfects expands slab slightly!
          if (perfectStreak % 5 === 0 && newW < BASE_W) {
            const grow = Math.min(18, BASE_W - newW);
            newW += grow;
            newX = Math.max(12, Math.min(W - newW - 12, newX - grow * 0.5));
            addPopup(newX + newW * 0.5, moving.y - 16, 'EXPAND! +' + Math.round((80 + perfectStreak * 20) * scoreMult), '#34d399');
            Arcade.Audio.playBonus();
          } else {
            const pts = Math.round((50 + perfectStreak * 15) * scoreMult);
            addPopup(newX + newW * 0.5, moving.y - 10, 'PERFECT x' + perfectStreak + ' +' + pts, '#fbbf24');
            Arcade.Audio.playEat(Math.min(14, perfectStreak));
          }

          score += Math.round((50 + perfectStreak * 15) * scoreMult);
          tower.push({ x: newX, y: moving.y, w: newW, color: moving.color });
          flashes.push({ x: newX, y: moving.y, w: newW, life: 0.35, maxLife: 0.35 });
          spawnParticles(newX + newW * 0.5, moving.y + SLAB_H * 0.5, '#fbbf24', 14);
        } else {
          // Sliced overhang!
          perfectStreak = 0;
          const overlapL = Math.max(prev.x, moving.x);
          const overlapR = Math.min(prev.x + prev.w, moving.x + moving.w);
          const newW = overlapR - overlapL;
          const cutW = moving.w - newW;
          const cutX = diffX > 0 ? overlapR : moving.x;

          debris.push({
            x: cutX, y: moving.y, w: cutW,
            vx: diffX > 0 ? 75 : -75, vy: -30,
            rot: 0, vrot: diffX > 0 ? 2.8 : -2.8,
            color: moving.color, life: 1.1
          });
          spawnParticles(diffX > 0 ? overlapR : overlapL, moving.y + SLAB_H * 0.5, moving.color, 9);

          const pts = Math.round(25 * scoreMult);
          score += pts;
          Arcade.Audio.playBounce(0.95 + Math.min(0.6, floors * 0.02));
          tower.push({ x: overlapL, y: moving.y, w: newW, color: moving.color });
          addPopup(overlapL + newW * 0.5, moving.y - 8, '+' + pts, '#e2e8f0');
        }

        // Trim far-below slabs off screen to keep memory O(1)
        if (tower.length > 34) tower.shift();

        updateHud();
        spawnMovingSlab();
      }

      function update(dt) {
        let active = false;
        if (shakeTime > 0) {
          shakeTime = Math.max(0, shakeTime - dt);
          active = true;
        }
        const camDiff = targetCamY - camY;
        if (Math.abs(camDiff) > 0.15) {
          camY += camDiff * Math.min(1, dt * 8);
          active = true;
        } else if (camDiff !== 0) {
          camY = targetCamY;
          active = true;
        }

        if (started && !paused && !over && moving) {
          moving.x += moving.vx * dt;
          if (moving.x < 10) {
            moving.x = 10;
            moving.vx = Math.abs(moving.vx);
          } else if (moving.x + moving.w > W - 10) {
            moving.x = W - 10 - moving.w;
            moving.vx = -Math.abs(moving.vx);
          }
          active = true;
        }

        if (!paused) {
          for (let i = debris.length - 1; i >= 0; i--) {
            const d = debris[i];
            d.life -= dt;
            if (d.life <= 0) { GFX.swapRemove(debris, i); active = true; continue; }
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.vy += 680 * dt;
            d.rot += d.vrot * dt;
            active = true;
          }
          for (let i = flashes.length - 1; i >= 0; i--) {
            flashes[i].life -= dt;
            if (flashes[i].life <= 0) GFX.swapRemove(flashes, i);
            active = true;
          }
          if (particles.length > 0 || popups.length > 0) active = true;
        }
        if (active) dirty = true;
      }

      function draw(dt) {
        const hasShake = shakeTime > 0;
        if (hasShake) {
          ctx.save();
          const m = (shakeTime / 0.3) * 6;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        ctx.drawImage(bgLayer, 0, 0);

        // Big background floor counter
        ctx.fillStyle = 'rgba(129, 140, 248, 0.14)';
        ctx.font = '900 92px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(floors), W / 2, 118);

        const hasCam = camY > 0.05;
        if (hasCam) {
          ctx.save();
          ctx.translate(0, camY);
        }

        // Base pedestal
        const first = tower[0];
        if (first) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(first.x, first.y + SLAB_H, first.w, 260);
          ctx.strokeStyle = 'rgba(129, 140, 248, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(first.x, first.y + SLAB_H, first.w, 260);
        }

        // Stacked tower slabs (crisp fast beveled rects, zero arcTo/shadowBlur!)
        for (let i = 0; i < tower.length; i++) {
          const s = tower[i];
          if (s.y + camY > H + 40) continue;
          drawSlab(s.x, s.y, s.w, s.color);
        }

        // Moving slab
        if (moving) {
          drawSlab(moving.x, moving.y, moving.w, moving.color);
        }

        // Perfect flash rings
        if (flashes.length > 0) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3;
          for (let i = 0; i < flashes.length; i++) {
            const f = flashes[i];
            const p = 1 - f.life / f.maxLife;
            ctx.globalAlpha = 1 - p;
            ctx.strokeRect(f.x - p * 14, f.y - p * 5, f.w + p * 28, SLAB_H + p * 10);
          }
          ctx.globalAlpha = 1;
        }

        // Falling sliced debris
        for (let i = 0; i < debris.length; i++) {
          const d = debris[i];
          ctx.save();
          ctx.globalAlpha = Math.min(1, d.life);
          ctx.translate(d.x + d.w * 0.5, d.y + SLAB_H * 0.5);
          ctx.rotate(d.rot);
          ctx.fillStyle = d.color;
          ctx.fillRect(-d.w * 0.5, -SLAB_H * 0.5, d.w, SLAB_H);
          ctx.restore();
        }

        // Particles
        if (particles.length > 0) {
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) { GFX.swapRemove(particles, i); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 320 * dt;
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
          ctx.globalAlpha = 1;
        }

        // Popups
        if (popups.length > 0) {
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
        }

        if (hasCam) ctx.restore();

        if (!started && !over) {
          ctx.fillStyle = 'rgba(7, 9, 23, 0.76)';
          ctx.fillRect(W / 2 - 165, H / 2 - 36, 330, 72);
          ctx.strokeStyle = 'rgba(129, 140, 248, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 165, H / 2 - 36, 330, 72);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText(isMob ? '탭해서 블록 쌓기 시작!' : '클릭 또는 SPACE 키로 시작!', W / 2, H / 2 - 4);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('정확히 맞추면 PERFECT 콤보 보너스!', W / 2, H / 2 + 20);
        }

        if (hasShake) ctx.restore();
        dirty = false;
      }

      function drawSlab(x, y, w, color) {
        const h = SLAB_H - 1;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), 4);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x + 2, y + h - 4, Math.max(0, w - 4), 3);
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        if (!paused) {
          update(dt);
          if (dirty) draw(dt);
        }
        rafId = requestAnimationFrame(loop);
      }

      function onKeyDown(e) {
        if (over) return;
        if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'ArrowUp') {
          e.preventDefault();
          if (!e.repeat) dropSlab();
        }
      }

      function onDown(e) {
        e.preventDefault();
        dropSlab();
      }

      window.addEventListener('keydown', onKeyDown);
      canvas.addEventListener('pointerdown', onDown);
      if (tapBar) tapBar.addEventListener('pointerdown', onDown);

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
          canvas.removeEventListener('pointerdown', onDown);
          if (tapBar) tapBar.removeEventListener('pointerdown', onDown);
        }
      };
    }
  };
})();
