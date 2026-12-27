(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 700;
  const H = 460;
  const MAX_PARTICLES = 100;

  window.Arcade.Games.aimrush = {
    meta: {
      id: 'aimrush',
      title: '에임 러시',
      subtitle: 'AIM RUSH',
      tag: '스피드',
      accent: '#facc15',
      accentRgb: '250, 204, 21',
      description: '제한 시간 동안 정중앙 불스아이를 빠르게 저격하세요! 황금 보너스 타겟과 폭탄 회피, 반응속도(ms) 측정.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<circle cx="14" cy="14" r="9.5" stroke="currentColor" stroke-width="2"/>' +
        '<circle cx="14" cy="14" r="4.5" stroke="#fb7185" stroke-width="2"/>' +
        '<circle cx="14" cy="14" r="1.5" fill="currentColor"/>' +
        '<path d="M14 2v4M14 22v4M2 14h4M22 14h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('aimrush', config) : { difficulty: 'normal', duration: '30', bombs: 'on' };
      const diff = cfg.difficulty;
      const sizeMult = diff === 'easy' ? 1.24 : diff === 'hard' ? 0.76 : 1.0;
      const ttlMult = diff === 'easy' ? 1.25 : diff === 'hard' ? 0.78 : 1.0;
      const scoreMult = diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0;
      const allowBombs = cfg.bombs !== 'off';
      let durationSec = Number(cfg.duration) === 60 ? 60 : 30;

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">제한 시간</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (durationSec === 30 ? ' active' : '') + '" data-dur="30" type="button">30초 스프린트</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (durationSec === 60 ? ' active' : '') + '" data-dur="60" type="button">60초 마라톤</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + (diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통') + '</b> · 폭탄 ' + (allowBombs ? 'ON' : 'OFF') + '</span>' +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas aim-canvas" width="700" height="460"></canvas>';

      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 700px)');

      // Bake tactical grid once
      const bgLayer = GFX.createLayer(W, H, function (c) {
        c.fillStyle = '#060914';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(250, 204, 21, 0.05)';
        c.lineWidth = 1;
        c.beginPath();
        for (let x = 50; x < W; x += 50) { c.moveTo(x, 0); c.lineTo(x, H); }
        for (let y = 50; y < H; y += 50) { c.moveTo(0, y); c.lineTo(W, y); }
        c.stroke();
      });

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>나타나는 타겟을 손가락으로 빠르게 터치하세요! (터치 판정 보정 적용)</span><span>빨간 폭탄(✕)은 피하고 황금 타겟으로 +1.5초 확보!</span>'
          : '<span><kbd>마우스 클릭</kbd>으로 타겟 저격 (정중앙 명중 시 <b>BULLSEYE</b> 보너스!)</span>' +
            '<span>연속 명중 시 최대 <b>x5 콤보</b> · 빨간 폭탄은 피하세요</span>'
      );

      let targets = [];
      let ripples = [];
      let particles = [];
      let popups = [];
      let cursor = { x: W / 2, y: H / 2, inside: false };

      let score = 0;
      let timeLeft = durationSec;
      let streak = 0;
      let maxStreak = 0;
      let hits = 0;
      let misses = 0;
      let bullseyes = 0;
      let reactionSumMs = 0;
      let spawnTimer = 0;
      let shakeTime = 0;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function getAccuracy() {
        const total = hits + misses;
        return total === 0 ? 100 : Math.round((hits / total) * 100);
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('TIME', Math.max(0, timeLeft).toFixed(1) + 's');
        hud.setExtra2('STREAK', streak + ' (' + getAccuracy() + '%)');
      }

      function spawnTarget() {
        const roll = Math.random();
        let kind = 'normal';
        let hasBomb = false;
        for (let i = 0; i < targets.length; i++) {
          if (targets[i].kind === 'bomb') { hasBomb = true; break; }
        }
        if (roll < 0.14) kind = 'gold';
        else if (allowBombs && roll < 0.27 && !hasBomb) kind = 'bomb';

        const maxR = Math.round((kind === 'gold' ? 22 : kind === 'bomb' ? 24 : 32) * sizeMult);
        const pad = maxR + 24;

        let x = W / 2;
        let y = H / 2;
        for (let attempt = 0; attempt < 20; attempt++) {
          const cx = pad + Math.random() * (W - pad * 2);
          const cy = pad + 18 + Math.random() * (H - pad * 2 - 18);
          let overlaps = false;
          for (let i = 0; i < targets.length; i++) {
            const t = targets[i];
            const minD = t.maxR + maxR + 22;
            const dx = t.x - cx;
            const dy = t.y - cy;
            if (dx * dx + dy * dy < minD * minD) { overlaps = true; break; }
          }
          if (!overlaps) { x = cx; y = cy; break; }
        }

        const ttl = (kind === 'gold' ? 1.55 : kind === 'bomb' ? 2.1 : 2.35) * ttlMult;
        targets.push({
          x: x, y: y, maxR: maxR, r: 6, age: 0, ttl: ttl, kind: kind, bornAt: performance.now()
        });
      }

      function resetGame() {
        targets = [];
        ripples = [];
        particles = [];
        popups = [];
        score = 0;
        timeLeft = durationSec;
        streak = 0;
        maxStreak = 0;
        hits = 0;
        misses = 0;
        bullseyes = 0;
        reactionSumMs = 0;
        spawnTimer = 0;
        shakeTime = 0;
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
        spawnTarget();
        spawnTarget();
      }

      function spawnParticles(x, y, color, count) {
        const n = Math.min(count, MAX_PARTICLES - particles.length);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 190;
          particles.push({
            x: x, y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.26 + Math.random() * 0.26,
            maxLife: 0.52,
            size: 2 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function addPopup(x, y, text, color) {
        popups.push({ x: x, y: y, text: text, color: color, life: 0.78, maxLife: 0.78 });
      }

      function countNonBombs() {
        let c = 0;
        for (let i = 0; i < targets.length; i++) if (targets[i].kind !== 'bomb') c++;
        return c;
      }

      function handleShot(x, y) {
        if (paused || over) return;
        if (!started) { beginRun(); return; }

        ripples.push({ x: x, y: y, r: 4, maxR: 28, color: '#facc15', life: 0.25, maxLife: 0.25 });

        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          const dx = x - t.x;
          const dy = y - t.y;
          const hitR = isMob ? (t.r * 1.14 + 4) : (t.r + 3);
          const d2 = dx * dx + dy * dy;
          if (d2 <= hitR * hitR) {
            GFX.swapRemove(targets, i);

            if (t.kind === 'bomb') {
              streak = 0;
              misses++;
              score = Math.max(0, score - 150);
              shakeTime = 0.28;
              Arcade.Audio.playDamage();
              spawnParticles(t.x, t.y, '#fb7185', 18);
              addPopup(t.x, t.y, 'BOMB! -150', '#fb7185');
              updateHud();
              return;
            }

            const reactionMs = Math.max(60, Math.round(performance.now() - t.bornAt));
            reactionSumMs += reactionMs;
            hits++;
            streak++;
            if (streak > maxStreak) maxStreak = streak;

            const mult = Math.min(5, 1 + Math.floor(streak / 5));
            const bullR = t.r * 0.42;
            const isBullseye = d2 <= bullR * bullR;
            if (isBullseye) bullseyes++;

            let pts = t.kind === 'gold' ? 220 : isBullseye ? 150 : 100;
            pts = Math.round(pts * mult * scoreMult);
            score += pts;

            if (t.kind === 'gold') {
              timeLeft += 1.5;
              Arcade.Audio.playBonus();
              spawnParticles(t.x, t.y, '#facc15', 16);
              addPopup(t.x, t.y - 8, 'GOLD +' + pts + ' (+1.5s)', '#facc15');
            } else {
              Arcade.Audio.playEat(Math.min(12, streak));
              spawnParticles(t.x, t.y, isBullseye ? '#38bdf8' : '#facc15', isBullseye ? 14 : 9);
              addPopup(t.x, t.y - 8, (isBullseye ? 'BULLSEYE ' : '') + '+' + pts, isBullseye ? '#38bdf8' : '#fef08a');
            }

            if (countNonBombs() < 2) spawnTarget();
            updateHud();
            return;
          }
        }

        misses++;
        streak = 0;
        Arcade.Audio.playSlide();
        ripples.push({ x: x, y: y, r: 3, maxR: 20, color: '#94a3b8', life: 0.22, maxLife: 0.22 });
        updateHud();
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (!started || paused || over) return;

        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          over = true;
          updateHud();
          Arcade.Audio.playWin();
          const avgMs = hits > 0 ? Math.round(reactionSumMs / hits) : 0;
          const acc = getAccuracy();
          hud.onGameOver({
            score: score,
            won: true,
            title: 'TIME UP!',
            subtitle: '평균 반응속도 ' + (avgMs ? avgMs + 'ms' : '-') + ' · 명중률 ' + acc + '%',
            meta: { accuracy: acc, hits: hits, avgMs: avgMs, maxStreak: maxStreak },
            stats: [
              { label: '명중 / 불스아이', value: hits + ' / ' + bullseyes },
              { label: '명중률', value: acc + '%' },
              { label: '최대 콤보', value: maxStreak },
              { label: '평균 반응', value: avgMs ? avgMs + 'ms' : '-' }
            ]
          });
          return;
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0 && targets.length < 4) {
          spawnTarget();
          spawnTimer = 0.52;
        }

        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          t.age += dt;
          if (t.age >= t.ttl) {
            if (t.kind !== 'bomb') { streak = 0; misses++; }
            GFX.swapRemove(targets, i);
            continue;
          }
          const prog = t.age / t.ttl;
          if (prog < 0.16) t.r = t.maxR * (0.3 + 0.7 * (prog / 0.16));
          else t.r = t.maxR * (1 - ((prog - 0.16) / 0.84) * 0.45);
        }

        if (countNonBombs() === 0) spawnTarget();
        updateHud();
      }

      function draw(dt) {
        ctx.save();
        if (shakeTime > 0) {
          const m = (shakeTime / 0.28) * 7;
          ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
        }

        // Baked background
        ctx.drawImage(bgLayer, 0, 0);

        const pct = Math.max(0, Math.min(1, timeLeft / durationSec));
        ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.fillRect(0, 0, W, 5);
        ctx.fillStyle = timeLeft <= 5 ? '#fb7185' : '#facc15';
        ctx.fillRect(0, 0, W * pct, 5);

        if (started && !over) {
          const mult = Math.min(5, 1 + Math.floor(streak / 5));
          ctx.fillStyle = mult >= 3 ? '#facc15' : 'rgba(148, 163, 184, 0.65)';
          ctx.font = '800 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText('MULTIPLIER x' + mult + '  ·  BULLSEYES ' + bullseyes, 14, 24);
        }

        // Ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.life -= dt;
          if (rp.life <= 0) { GFX.swapRemove(ripples, i); continue; }
          const p = 1 - rp.life / rp.maxLife;
          ctx.globalAlpha = 1 - p;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r + (rp.maxR - rp.r) * p, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Targets (zero shadowBlur!)
        for (let i = 0; i < targets.length; i++) {
          const t = targets[i];
          const remain = Math.max(0, 1 - t.age / t.ttl);

          if (t.kind === 'bomb') {
            GFX.drawGlowDot(ctx, t.x, t.y, '#e11d48', t.r, false);
            ctx.strokeStyle = '#fecdd3';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(t.x - 8, t.y - 8); ctx.lineTo(t.x + 8, t.y + 8);
            ctx.moveTo(t.x + 8, t.y - 8); ctx.lineTo(t.x - 8, t.y + 8);
            ctx.stroke();
          } else {
            const mainCol = t.kind === 'gold' ? '#facc15' : '#38bdf8';
            GFX.drawGlowDot(ctx, t.x, t.y, mainCol, t.r, false);
            ctx.fillStyle = '#090f22';
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r * 0.68, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = t.kind === 'gold' ? '#fef08a' : '#fb7185';
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r * 0.36, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(255,255,255,0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
            ctx.stroke();
          }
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

        // Crosshair
        if (cursor.inside && !over && !paused) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cursor.x, cursor.y, 12, 0, Math.PI * 2);
          ctx.moveTo(cursor.x - 18, cursor.y); ctx.lineTo(cursor.x - 6, cursor.y);
          ctx.moveTo(cursor.x + 6, cursor.y); ctx.lineTo(cursor.x + 18, cursor.y);
          ctx.moveTo(cursor.x, cursor.y - 18); ctx.lineTo(cursor.x, cursor.y - 6);
          ctx.moveTo(cursor.x, cursor.y + 6); ctx.lineTo(cursor.x, cursor.y + 18);
          ctx.stroke();
        }

        if (!started && !over) {
          ctx.fillStyle = 'rgba(6, 9, 20, 0.78)';
          ctx.fillRect(W / 2 - 190, H / 2 - 42, 380, 84);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 190, H / 2 - 42, 380, 84);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 18px sans-serif';
          ctx.fillText('화면을 클릭해 사격 시작!', W / 2, H / 2 - 6);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText(durationSec + '초 동안 최대한 많은 타겟을 명중시키세요', W / 2, H / 2 + 22);
        }

        ctx.restore();
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        update(dt);
        draw(dt);
        rafId = requestAnimationFrame(loop);
      }

      function toCanvasCoords(e) {
        const rect = canvas.getBoundingClientRect();
        return {
          x: ((e.clientX - rect.left) / rect.width) * W,
          y: ((e.clientY - rect.top) / rect.height) * H
        };
      }

      function onPointerMove(e) {
        const p = toCanvasCoords(e);
        cursor.x = p.x;
        cursor.y = p.y;
        cursor.inside = !isMob && e.pointerType !== 'touch';
      }

      function onPointerLeave() { cursor.inside = false; }

      function onPointerDown(e) {
        e.preventDefault();
        const p = toCanvasCoords(e);
        cursor.x = p.x;
        cursor.y = p.y;
        cursor.inside = !isMob && e.pointerType !== 'touch';
        handleShot(p.x, p.y);
      }

      function onStageClick(e) {
        const btn = e.target.closest('[data-dur]');
        if (btn) {
          durationSec = Number(btn.dataset.dur) || 30;
          stageEl.querySelectorAll('[data-dur]').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
          Arcade.Audio.playClick();
          resetGame();
        }
      }

      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerleave', onPointerLeave);
      canvas.addEventListener('pointerdown', onPointerDown);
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
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          canvas.removeEventListener('pointerdown', onPointerDown);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
