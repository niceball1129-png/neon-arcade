(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const KEY_GRID = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
  const KEY_LABELS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];

  window.Arcade.Games.whack = {
    meta: {
      id: 'whack',
      title: '사이버 두더지 잡기',
      subtitle: 'CYBER WHACK',
      tag: '반응속도',
      accent: '#fb923c',
      accentRgb: '251, 146, 60',
      description: '9개 네온 포드에서 튀어나오는 사이버 봇을 번개처럼 타격하세요! 황금 봇(+1.5초)과 폭탄 봇 회피.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<ellipse cx="14" cy="21" rx="9.5" ry="3.5" fill="rgba(251,146,60,0.35)"/>' +
        '<rect x="8.5" y="7" width="11" height="13" rx="5.5" fill="currentColor"/>' +
        '<circle cx="12" cy="12" r="1.4" fill="#050814"/>' +
        '<circle cx="16" cy="12" r="1.4" fill="#050814"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('whack', config)
        : { difficulty: 'normal', duration: '30', bombs: 'on' };

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const diff = cfg.difficulty;
      const totalSec = Number(cfg.duration) === 60 ? 60 : 30;
      const allowBombs = cfg.bombs !== 'off';
      const stayBase = diff === 'easy' ? 1.25 : diff === 'hard' ? 0.68 : 0.95;
      const spawnGapBase = diff === 'easy' ? 0.68 : diff === 'hard' ? 0.34 : 0.48;
      const maxActive = diff === 'easy' ? 2 : diff === 'hard' ? 4 : 3;
      const scoreMult = diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0;

      const diffLbl = diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + diffLbl + '</b> · ' + totalSec + '초 · 폭탄 ' + (allowBombs ? 'ON' : 'OFF') + '</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span id="whk-feedback" class="mem-status-pill">포드 터치 또는 시작 버튼으로 시작!</span>' +
          '</div>' +
        '</div>' +
        '<div class="whk-wrap">' +
          '<div class="whk-timer-track"><div id="whk-timer-bar" class="whk-timer-bar" style="transform:scaleX(1)"></div></div>' +
          '<div id="whk-grid" class="whk-grid"></div>' +
          '<button id="whk-start-btn" class="btn btn-primary" type="button">▶ 두더지 잡기 시작!</button>' +
        '</div>';

      const gridEl = stageEl.querySelector('#whk-grid');
      const feedbackEl = stageEl.querySelector('#whk-feedback');
      const timerBar = stageEl.querySelector('#whk-timer-bar');
      const startBtn = stageEl.querySelector('#whk-start-btn');

      hud.setControlsHint(
        isMob
          ? '<span>튀어나오는 로봇을 빠르게 터치하세요! 👑 황금 봇은 +1.5초 · 💣 폭탄은 금지!</span>'
          : '<span>마우스 클릭 또는 <kbd>Q W E / A S D / Z X C</kbd> 키로 타격! · 👑 황금 봇(+1.5초) · 💣 폭탄 주의</span>'
      );

      // Build 9 persistent pod nodes once (zero innerHTML churn!)
      const podBtns = [];
      const podBotEls = [];
      const podPopEls = [];
      const prevClass = new Array(9).fill('');
      const prevIcon = new Array(9).fill('');

      const frag = document.createDocumentFragment();
      for (let i = 0; i < 9; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'whk-pod';
        btn.dataset.pod = String(i);
        btn.innerHTML =
          '<span class="whk-key">' + KEY_LABELS[i] + '</span>' +
          '<span class="whk-bot"></span>' +
          '<span class="whk-pop"></span>';
        frag.appendChild(btn);
        podBtns.push(btn);
        podBotEls.push(btn.querySelector('.whk-bot'));
        podPopEls.push(btn.querySelector('.whk-pop'));
      }
      gridEl.appendChild(frag);

      // Pod state: { kind: '' | 'bot' | 'gold' | 'bomb', ttl: 0, popText: '', popTtl: 0, popColor: '' }
      const pods = Array.from({ length: 9 }, function () {
        return { kind: '', ttl: 0, popText: '', popTtl: 0, popColor: '' };
      });

      let score = 0;
      let timeLeft = totalSec;
      let streak = 0;
      let maxStreak = 0;
      let hits = 0;
      let golds = 0;
      let spawnTimer = 0.25;
      let lastBarScale = 1000;
      let lastHudTenth = -1;
      let lastHudScore = -1;
      let lastHudStreak = -1;

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;

      function ensureLoop() {
        if (!rafId && !destroyed) {
          lastTs = 0;
          rafId = requestAnimationFrame(loop);
        }
      }

      function stopLoop() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }

      function updateHud(force) {
        if (force || score !== lastHudScore) {
          lastHudScore = score;
          hud.setScore(score);
        }
        const tenth = Math.ceil(Math.max(0, timeLeft) * 10);
        if (force || tenth !== lastHudTenth) {
          lastHudTenth = tenth;
          hud.setExtra('TIME', (tenth / 10).toFixed(1) + 's');
        }
        if (force || streak !== lastHudStreak) {
          lastHudStreak = streak;
          hud.setExtra2('COMBO', streak + (streak >= 5 ? ' 🔥' : ''));
        }
      }

      function syncPodDom(i) {
        const p = pods[i];
        const cls = 'whk-pod' + (p.kind ? ' is-up is-' + p.kind : '');
        if (prevClass[i] !== cls) {
          prevClass[i] = cls;
          podBtns[i].className = cls;
        }
        const ico = p.kind === 'gold' ? '👑' : p.kind === 'bomb' ? '💣' : p.kind === 'bot' ? '🤖' : '';
        if (prevIcon[i] !== ico) {
          prevIcon[i] = ico;
          podBotEls[i].textContent = ico;
        }
      }

      function showPodPop(i, text, color) {
        pods[i].popText = text;
        pods[i].popColor = color;
        pods[i].popTtl = 0.45;
        podPopEls[i].textContent = text;
        podPopEls[i].style.color = color;
        podPopEls[i].style.opacity = '1';
      }

      function spawnOne() {
        let activeCount = 0;
        const free = [];
        for (let i = 0; i < 9; i++) {
          if (pods[i].kind) activeCount++;
          else free.push(i);
        }
        if (activeCount >= maxActive || free.length === 0) return;

        const pick = free[Math.floor(Math.random() * free.length)];
        const roll = Math.random();
        let kind = 'bot';
        if (roll < 0.16) kind = 'gold';
        else if (allowBombs && roll < 0.30) kind = 'bomb';

        const pace = Math.max(0.65, 1 - (totalSec - timeLeft) * 0.008);
        pods[pick].kind = kind;
        pods[pick].ttl = stayBase * pace * (kind === 'gold' ? 0.78 : kind === 'bomb' ? 1.15 : 1.0);
        syncPodDom(pick);
      }

      function whackPod(i) {
        if (paused || over) return;
        if (!started) {
          beginRun();
          return;
        }
        const p = pods[i];
        if (!p.kind) {
          streak = 0;
          Arcade.Audio.playSlide();
          updateHud();
          return;
        }

        const kind = p.kind;
        p.kind = '';
        p.ttl = 0;
        syncPodDom(i);

        if (kind === 'bomb') {
          streak = 0;
          score = Math.max(0, score - 150);
          Arcade.Audio.playDamage();
          showPodPop(i, 'BOOM -150', '#fb7185');
          feedbackEl.textContent = '💣 폭탄 타격! 콤보 초기화';
          feedbackEl.className = 'mem-status-pill is-err';
          updateHud();
          return;
        }

        hits++;
        streak++;
        if (streak > maxStreak) maxStreak = streak;
        const mult = Math.min(5, 1 + Math.floor(streak / 5));

        if (kind === 'gold') {
          golds++;
          timeLeft += 1.5;
          const pts = Math.round(250 * mult * scoreMult);
          score += pts;
          Arcade.Audio.playBonus();
          showPodPop(i, '+' + pts + ' (+1.5s)', '#fbbf24');
          feedbackEl.textContent = '👑 황금 봇 처치! +1.5초 보너스!';
          feedbackEl.className = 'mem-status-pill is-clear';
        } else {
          const pts = Math.round(100 * mult * scoreMult);
          score += pts;
          Arcade.Audio.playEat(Math.min(12, streak));
          showPodPop(i, '+' + pts, '#38bdf8');
          feedbackEl.textContent = mult >= 2 ? '⚡ x' + mult + ' 콤보 히트!' : 'HIT! +' + pts;
          feedbackEl.className = 'mem-status-pill is-go';
        }
        updateHud();
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        startBtn.classList.add('hidden');
        feedbackEl.textContent = '⚡ 사이버 봇을 잡으세요!';
        feedbackEl.className = 'mem-status-pill is-go';
        Arcade.Audio.playStart();
        hud.notifyStart();
        spawnOne();
        ensureLoop();
      }

      function resetGame() {
        stopLoop();
        for (let i = 0; i < 9; i++) {
          pods[i].kind = '';
          pods[i].ttl = 0;
          pods[i].popTtl = 0;
          podPopEls[i].style.opacity = '0';
          syncPodDom(i);
        }
        score = 0;
        timeLeft = totalSec;
        streak = 0;
        maxStreak = 0;
        hits = 0;
        golds = 0;
        spawnTimer = 0.2;
        lastBarScale = 1000;
        lastHudTenth = -1;
        lastHudScore = -1;
        lastHudStreak = -1;
        timerBar.style.transform = 'scaleX(1)';
        startBtn.classList.remove('hidden');
        feedbackEl.textContent = '포드 터치 또는 시작 버튼으로 시작!';
        feedbackEl.className = 'mem-status-pill';
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        updateHud(true);
      }

      function loop(ts) {
        rafId = 0;
        if (destroyed || paused) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;

        let activePops = 0;
        for (let i = 0; i < 9; i++) {
          if (pods[i].popTtl > 0) {
            pods[i].popTtl -= dt;
            if (pods[i].popTtl <= 0) {
              pods[i].popTtl = 0;
              podPopEls[i].style.opacity = '0';
            } else {
              activePops++;
            }
          }
        }

        if (started && !over) {
          timeLeft -= dt;
          if (timeLeft <= 0) {
            timeLeft = 0;
            over = true;
            timerBar.style.transform = 'scaleX(0)';
            for (let i = 0; i < 9; i++) { pods[i].kind = ''; syncPodDom(i); }
            updateHud(true);
            Arcade.Audio.playWin();
            hud.onGameOver({
              score: score,
              won: true,
              title: 'TIME UP!',
              subtitle: hits + '마리 격파 · 최대 ' + maxStreak + '연속 콤보!',
              meta: { hits: hits, golds: golds, maxStreak: maxStreak },
              stats: [
                { label: '격파 수', value: hits },
                { label: '황금 봇', value: golds },
                { label: '최대 콤보', value: maxStreak }
              ]
            });
          } else {
            const scaleInt = Math.min(1000, Math.max(0, Math.round((timeLeft / totalSec) * 1000)));
            if (scaleInt !== lastBarScale) {
              lastBarScale = scaleInt;
              timerBar.style.transform = 'scaleX(' + (scaleInt / 1000) + ')';
            }

            for (let i = 0; i < 9; i++) {
              const p = pods[i];
              if (p.kind) {
                p.ttl -= dt;
                if (p.ttl <= 0) {
                  if (p.kind !== 'bomb') streak = 0;
                  p.kind = '';
                  p.ttl = 0;
                  syncPodDom(i);
                }
              }
            }

            spawnTimer -= dt;
            if (spawnTimer <= 0) {
              spawnOne();
              spawnTimer = Math.max(0.2, spawnGapBase * Math.max(0.65, 1 - (totalSec - timeLeft) * 0.008));
            }
            updateHud(false);
          }
        }

        if ((started && !over) || activePops > 0) {
          rafId = requestAnimationFrame(loop);
        }
      }

      function onGridDown(e) {
        const btn = e.target.closest('.whk-pod');
        if (!btn) return;
        e.preventDefault();
        whackPod(Number(btn.dataset.pod));
      }

      function onKeyDown(e) {
        if (over || paused) return;
        if (e.code === 'Space' && !started) {
          e.preventDefault();
          beginRun();
          return;
        }
        if (!e.repeat) {
          let idx = KEY_GRID.indexOf(e.code);
          if (idx === -1) {
            const m = /^Digit([1-9])$/.exec(e.code);
            if (m) idx = Number(m[1]) - 1;
          }
          if (idx >= 0) {
            e.preventDefault();
            whackPod(idx);
          }
        }
      }

      startBtn.addEventListener('click', beginRun);
      gridEl.addEventListener('pointerdown', onGridDown);
      window.addEventListener('keydown', onKeyDown);

      resetGame();

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over || !started) return;
          paused = !paused;
          hud.onPauseChange(paused);
          if (paused) stopLoop();
          else ensureLoop();
        },
        isPaused: function () { return paused; },
        destroy: function () {
          destroyed = true;
          stopLoop();
          startBtn.removeEventListener('click', beginRun);
          gridEl.removeEventListener('pointerdown', onGridDown);
          window.removeEventListener('keydown', onKeyDown);
        }
      };
    }
  };
})();
