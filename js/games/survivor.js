(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 700;
  const H = 460;
  const GRID_CELL = 48;
  const GRID_COLS = Math.ceil(W / GRID_CELL) + 2;
  const GRID_ROWS = Math.ceil(H / GRID_CELL) + 2;
  const MAX_PARTICLES = 120;

  const UPGRADE_POOL = [
    {
      id: 'bolt',
      icon: '🔫',
      name: '플라즈마 볼트',
      maxLv: 5,
      desc: function (lv) {
        if (lv === 0) return '가까운 적에게 유도되는 플라즈마 볼트 자동 사격';
        return lv === 1
          ? '발사체 +1개 & 공격력 상승'
          : '동시 발사 +' + (lv + 1) + '발 · 연사 속도 강화';
      }
    },
    {
      id: 'orbit',
      icon: '🌀',
      name: '오비탈 블레이드',
      maxLv: 5,
      desc: function (lv) {
        return lv === 0
          ? '캐릭터 주변을 회전하는 에너지 칼날 2개 소환'
          : '회전 칼날 +1개 & 회전 속도·공격력 강화';
      }
    },
    {
      id: 'lightning',
      icon: '⚡',
      name: '체인 라이트닝',
      maxLv: 5,
      desc: function (lv) {
        return lv === 0
          ? '주변 적 3명에게 연쇄 번개 자동 발사'
          : '연쇄 대상 +1명 & 번개 쿨타임 단축';
      }
    },
    {
      id: 'pulse',
      icon: '💥',
      name: '노바 펄스',
      maxLv: 5,
      desc: function (lv) {
        return lv === 0
          ? '주기적으로 사방에 광역 충격파 폭발'
          : '충격파 범위·대미지·넉백 대폭 증가';
      }
    },
    {
      id: 'speed',
      icon: '🧲',
      name: '자석 & 부스터',
      maxLv: 4,
      desc: function () {
        return '이동속도 +12%, 경험치 자석 범위 +40%';
      }
    },
    {
      id: 'heal',
      icon: '💚',
      name: '리페어 코어',
      maxLv: 99,
      desc: function () {
        return '최대 HP +20 & 체력 40 즉시 회복';
      }
    }
  ];

  // Pre-computed unit polygon offsets to avoid Math.cos/sin per vertex every frame
  const HEX_VERTS = Array.from({ length: 6 }, function (_, s) {
    const a = (s / 6) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });
  const OCT_VERTS = Array.from({ length: 8 }, function (_, s) {
    const a = (s / 8) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });

  window.Arcade.Games.survivor = {
    meta: {
      id: 'survivor',
      title: '네온 서바이버',
      subtitle: 'NEON SURVIVOR',
      tag: '뱀서라이크',
      accent: '#f97316',
      accentRgb: '249, 115, 22',
      description: '몰려오는 네온 군단을 자동 무기로 섬멸하고, 경험치 보석을 모아 레벨업 스킬을 조합하세요!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<circle cx="14" cy="14" r="5" fill="currentColor"/>' +
        '<circle cx="14" cy="14" r="10.5" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="4 3"/>' +
        '<circle cx="24" cy="14" r="2.2" fill="#38bdf8"/>' +
        '<circle cx="4" cy="14" r="2.2" fill="#38bdf8"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('survivor', config) : { difficulty: 'normal', startWeapon: 'bolt', inputMode: 'keyboard' };
      const diff = cfg.difficulty;
      const initHp = diff === 'easy' ? 140 : diff === 'hard' ? 80 : 100;
      const enemyHpMult = diff === 'easy' ? 0.78 : diff === 'hard' ? 1.25 : 1.0;
      const spawnRateMult = diff === 'easy' ? 1.22 : diff === 'hard' ? 0.76 : 1.0;
      const scoreMult = diff === 'hard' ? 1.5 : diff === 'easy' ? 0.85 : 1.0;
      const startWeapon = ['bolt', 'orbit', 'lightning', 'pulse'].indexOf(cfg.startWeapon) !== -1 ? cfg.startWeapon : 'bolt';
      let inputMode = cfg.inputMode === 'mouse' ? 'mouse' : 'keyboard';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">이동 방식</span>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (inputMode === 'keyboard' ? ' active' : '') + '" data-smode="keyboard" type="button">WASD / 방향키</button>' +
            '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (inputMode === 'mouse' ? ' active' : '') + '" data-smode="mouse" type="button">마우스 따라가기</button>' +
          '</div>' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">난이도: <b>' + (diff === 'easy' ? '쉬움' : diff === 'hard' ? '어려움 (1.5x)' : '보통') + '</b> ·</span>' +
            '<span id="surv-weapons" class="toolbar-label tabular">🔫1</span>' +
          '</div>' +
        '</div>' +
        '<div class="survivor-stage-wrap">' +
          '<canvas class="game-canvas" width="700" height="460"></canvas>' +
          '<div id="surv-levelup" class="surv-levelup hidden">' +
            '<div class="surv-lu-header">' +
              '<span class="overlay-tag">LEVEL UP!</span>' +
              '<h3>강화할 스킬을 선택하세요 (키 1 · 2 · 3)</h3>' +
            '</div>' +
            '<div id="surv-cards" class="surv-cards"></div>' +
          '</div>' +
        '</div>';

      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 700px)');

      // Bake static arena background once
      const bgLayer = GFX.createLayer(W, H, function (c) {
        c.fillStyle = '#070914';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(249, 115, 22, 0.055)';
        c.lineWidth = 1;
        c.beginPath();
        for (let x = 35; x < W; x += 35) {
          c.moveTo(x, 0); c.lineTo(x, H);
        }
        for (let y = 35; y < H; y += 35) {
          c.moveTo(0, y); c.lineTo(W, y);
        }
        c.stroke();
      });

      // Reusable flat spatial grid buckets for O(N) enemy separation
      const spatialBuckets = Array.from({ length: GRID_COLS * GRID_ROWS }, function () { return []; });
      const activeBuckets = [];

      const levelupEl = stageEl.querySelector('#surv-levelup');
      const cardsEl = stageEl.querySelector('#surv-cards');
      const weaponsEl = stageEl.querySelector('#surv-weapons');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>화면을 터치·드래그해 <b>가상 조이스틱</b>으로 이동 (공격 자동!)</span><span>레벨업 시 원하는 스킬 카드를 터치해 선택하세요</span>'
          : '<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키 이동 (무기는 자동 공격!)</span>' +
            '<span>레벨업 시 <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 또는 클릭으로 스킬 선택</span>' +
            '<span>30초마다 엘리트 보스 등장 · 처치 시 회복 코어 드롭</span>'
      );

      let player = null;
      let levels = null;
      let enemies = [];
      let bullets = [];
      let gems = [];
      let lightnings = [];
      let rings = [];
      let particles = [];
      let floatTexts = [];
      let currentChoices = [];

      let keys = { up: false, down: false, left: false, right: false };
      let mousePos = null;
      let joyActive = false;
      let joyOrigin = { x: 0, y: 0 };
      let joyCur = { x: 0, y: 0 };

      let score = 0;
      let kills = 0;
      let elapsed = 0;
      let bossCount = 0;
      let nextBossTime = 30;
      let timers = { spawn: 0, bolt: 0, lightning: 1.5, pulse: 2.5 };
      let orbitAngle = 0;

      let started = false;
      let paused = false;
      let choosingUpgrade = false;
      let over = false;
      let destroyed = false;
      let shakeTime = 0;
      let rafId = 0;
      let lastTs = 0;

      function updateWeaponsLabel() {
        const parts = [];
        if (levels.bolt > 0) parts.push('🔫' + levels.bolt);
        if (levels.orbit > 0) parts.push('🌀' + levels.orbit);
        if (levels.lightning > 0) parts.push('⚡' + levels.lightning);
        if (levels.pulse > 0) parts.push('💥' + levels.pulse);
        if (levels.speed > 0) parts.push('🧲' + levels.speed);
        weaponsEl.textContent = parts.join(' · ');
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('LV.' + player.lv, Math.max(0, Math.ceil(player.hp)) + '/' + player.maxHp + ' HP');
        hud.setExtra2('KILLS', kills);
      }

      function resetGame() {
        player = {
          x: W / 2,
          y: H / 2,
          r: 12,
          hp: initHp,
          maxHp: initHp,
          xp: 0,
          xpNeed: 35,
          lv: 1,
          speed: 195,
          magnet: 75,
          invuln: 0,
          facing: 0
        };
        levels = { bolt: 0, orbit: 0, lightning: 0, pulse: 0, speed: 0, heal: 0 };
        levels[startWeapon] = 1;
        enemies = [];
        bullets = [];
        gems = [];
        lightnings = [];
        rings = [];
        particles = [];
        floatTexts = [];
        currentChoices = [];
        score = 0;
        kills = 0;
        elapsed = 0;
        bossCount = 0;
        nextBossTime = 30;
        timers = { spawn: 0.4, bolt: 0.25, lightning: 1.6, pulse: 2.2 };
        orbitAngle = 0;
        started = false;
        paused = false;
        choosingUpgrade = false;
        over = false;
        shakeTime = 0;
        levelupEl.classList.add('hidden');
        hud.onPauseChange(false);
        updateWeaponsLabel();
        updateHud();
      }

      function beginRun() {
        if (started || over) return;
        started = true;
        Arcade.Audio.playStart();
        hud.notifyStart();
      }

      function spawnParticles(x, y, color, count) {
        const room = MAX_PARTICLES - particles.length;
        const n = Math.min(count, room);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 40 + Math.random() * 150;
          particles.push({
            x: x,
            y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.26 + Math.random() * 0.26,
            maxLife: 0.52,
            size: 2 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function addFloatText(x, y, text, color) {
        if (floatTexts.length >= 28) GFX.swapRemove(floatTexts, 0);
        floatTexts.push({ x: x, y: y, text: text, color: color, life: 0.55, maxLife: 0.55 });
      }

      function spawnEnemy(forceBoss) {
        const side = Math.floor(Math.random() * 4);
        let x, y;
        if (side === 0) { x = Math.random() * W; y = -20; }
        else if (side === 1) { x = W + 20; y = Math.random() * H; }
        else if (side === 2) { x = Math.random() * W; y = H + 20; }
        else { x = -20; y = Math.random() * H; }

        const scale = (1 + elapsed * 0.022) * enemyHpMult;

        if (forceBoss) {
          bossCount++;
          const hp = Math.round(240 * scale);
          enemies.push({
            x: x, y: y, r: 22, hp: hp, maxHp: hp,
            spd: 58 + Math.min(35, bossCount * 6), dmg: 22, color: '#ef4444',
            kind: 'boss', xp: 45, flash: 0, orbitCd: 0
          });
          addFloatText(W / 2, 70, '⚠️ ELITE BOSS 출현!', '#ef4444');
          Arcade.Audio.playNova();
          return;
        }

        const roll = Math.random();
        if (elapsed > 14 && roll < 0.22) {
          const hp = Math.round(52 * scale);
          enemies.push({
            x: x, y: y, r: 14, hp: hp, maxHp: hp,
            spd: 54 + Math.random() * 12, dmg: 14, color: '#a855f7',
            kind: 'bruiser', xp: 14, flash: 0, orbitCd: 0
          });
        } else if (elapsed > 22 && roll < 0.42) {
          const hp = Math.round(26 * scale);
          enemies.push({
            x: x, y: y, r: 10, hp: hp, maxHp: hp,
            spd: 112 + Math.random() * 20, dmg: 10, color: '#fbbf24',
            kind: 'dasher', xp: 10, flash: 0, orbitCd: 0
          });
        } else {
          const hp = Math.round(20 * scale);
          enemies.push({
            x: x, y: y, r: 10, hp: hp, maxHp: hp,
            spd: 72 + Math.random() * 18, dmg: 8, color: '#fb7185',
            kind: 'swarmer', xp: 6, flash: 0, orbitCd: 0
          });
        }
      }

      function damageEnemy(en, amount, knockX, knockY) {
        en.hp -= amount;
        en.flash = 0.12;
        const resist = en.kind === 'boss' ? 0.15 : en.kind === 'bruiser' ? 0.45 : 1;
        en.x += (knockX || 0) * resist;
        en.y += (knockY || 0) * resist;
        addFloatText(en.x + (Math.random() - 0.5) * 10, en.y - en.r, String(Math.round(amount)), '#fde68a');

        if (en.hp <= 0) {
          kills++;
          score += Math.round((en.kind === 'boss' ? 250 : en.kind === 'bruiser' ? 35 : 15) * scoreMult);
          spawnParticles(en.x, en.y, en.color, en.kind === 'boss' ? 22 : 7);
          if (en.kind === 'boss') {
            shakeTime = 0.28;
            Arcade.Audio.playBonus();
            for (let k = 0; k < 5; k++) {
              gems.push({
                x: en.x + (Math.random() - 0.5) * 34,
                y: en.y + (Math.random() - 0.5) * 34,
                xp: 14,
                kind: 'xp'
              });
            }
            gems.push({ x: en.x, y: en.y, xp: 0, kind: 'heal' });
          } else {
            gems.push({ x: en.x, y: en.y, xp: en.xp, kind: 'xp' });
          }
          return true;
        }
        return false;
      }

      function openLevelUpModal() {
        choosingUpgrade = true;
        Arcade.Audio.playWin();

        const available = UPGRADE_POOL.filter(function (u) {
          return (levels[u.id] || 0) < u.maxLv;
        });
        for (let i = available.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = available[i];
          available[i] = available[j];
          available[j] = tmp;
        }
        currentChoices = available.slice(0, 3);

        cardsEl.innerHTML = currentChoices
          .map(function (u, i) {
            const curLv = levels[u.id] || 0;
            const badge = u.id === 'heal' ? 'INSTANT' : curLv === 0 ? 'NEW' : 'LV.' + curLv + ' → ' + (curLv + 1);
            return (
              '<button class="surv-card" data-choice="' + i + '" type="button">' +
                '<div class="surv-card-top">' +
                  '<span class="surv-card-icon">' + u.icon + '</span>' +
                  '<span class="surv-card-lv">' + badge + '</span>' +
                '</div>' +
                '<div class="surv-card-name">' + u.name + '</div>' +
                '<div class="surv-card-desc">' + u.desc(curLv) + '</div>' +
                '<div class="surv-card-key">키 ' + (i + 1) + '</div>' +
              '</button>'
            );
          })
          .join('');

        levelupEl.classList.remove('hidden');
      }

      function applyUpgradeChoice(index) {
        if (!choosingUpgrade) return;
        const chosen = currentChoices[index];
        if (!chosen) return;

        levels[chosen.id] = (levels[chosen.id] || 0) + 1;

        if (chosen.id === 'speed') {
          player.speed = Math.round(player.speed * 1.12);
          player.magnet = Math.round(player.magnet * 1.4);
        } else if (chosen.id === 'heal') {
          player.maxHp += 20;
          player.hp = Math.min(player.maxHp, player.hp + 40);
        }

        player.invuln = 0.65;
        choosingUpgrade = false;
        levelupEl.classList.add('hidden');
        Arcade.Audio.playPowerup();
        spawnParticles(player.x, player.y, '#fbbf24', 16);
        updateWeaponsLabel();
        updateHud();
      }

      // Zero-allocation top-K nearest enemy selection (no .map().sort() per shot!)
      function firePlasmaBolts() {
        const len = enemies.length;
        if (len === 0) return;

        const count = levels.bolt;
        const dmg = 14 + levels.bolt * 5;
        const pierce = levels.bolt >= 4 ? 2 : 1;

        const targets = [];
        const targetD2 = [];
        for (let i = 0; i < len; i++) {
          const e = enemies[i];
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const d2 = dx * dx + dy * dy;
          if (targets.length < count) {
            targets.push(e);
            targetD2.push(d2);
          } else {
            let maxIdx = 0;
            for (let k = 1; k < count; k++) {
              if (targetD2[k] > targetD2[maxIdx]) maxIdx = k;
            }
            if (d2 < targetD2[maxIdx]) {
              targets[maxIdx] = e;
              targetD2[maxIdx] = d2;
            }
          }
        }

        for (let i = 0; i < count; i++) {
          const target = targets[i % targets.length];
          const spread = count > 1 && i >= targets.length ? (Math.random() - 0.5) * 0.25 : 0;
          const ang = Math.atan2(target.y - player.y, target.x - player.x) + spread;
          bullets.push({
            x: player.x,
            y: player.y,
            vx: Math.cos(ang) * 410,
            vy: Math.sin(ang) * 410,
            r: 4.5,
            dmg: dmg,
            pierce: pierce,
            hitSet: new Set(),
            ttl: 1.5
          });
        }
        Arcade.Audio.playClick();
      }

      function fireChainLightning() {
        if (enemies.length === 0) return;
        const maxTargets = 2 + levels.lightning;
        const dmg = 20 + levels.lightning * 9;
        const hitEnemies = [];
        let curX = player.x;
        let curY = player.y;
        const maxRange2 = 230 * 230;

        for (let step = 0; step < maxTargets; step++) {
          let nearest = null;
          let bestD2 = maxRange2;
          for (let i = 0; i < enemies.length; i++) {
            const en = enemies[i];
            if (en.hp <= 0 || hitEnemies.indexOf(en) !== -1) continue;
            const dx = en.x - curX;
            const dy = en.y - curY;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              nearest = en;
            }
          }
          if (!nearest) break;
          hitEnemies.push(nearest);
          lightnings.push({ x1: curX, y1: curY, x2: nearest.x, y2: nearest.y, ttl: 0.22 });
          curX = nearest.x;
          curY = nearest.y;
          damageEnemy(nearest, dmg, 0, 0);
        }

        if (hitEnemies.length > 0) {
          Arcade.Audio.playBounce(1.85);
          for (let i = enemies.length - 1; i >= 0; i--) {
            if (enemies[i].hp <= 0) GFX.swapRemove(enemies, i);
          }
        }
      }

      function fireNovaPulse() {
        const maxR = 88 + levels.pulse * 24;
        const dmg = 18 + levels.pulse * 8;
        rings.push({ x: player.x, y: player.y, r: 16, maxR: maxR, dmg: dmg, hitSet: new Set() });
        Arcade.Audio.playBounce(0.75);
      }

      // Spatial-hash O(N) enemy separation
      function separateEnemies() {
        for (let i = 0; i < activeBuckets.length; i++) {
          activeBuckets[i].length = 0;
        }
        activeBuckets.length = 0;

        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const gx = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((e.x + GRID_CELL) / GRID_CELL)));
          const gy = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((e.y + GRID_CELL) / GRID_CELL)));
          const bucket = spatialBuckets[gy * GRID_COLS + gx];
          if (bucket.length === 0) activeBuckets.push(bucket);
          bucket.push(e);
        }

        for (let bi = 0; bi < activeBuckets.length; bi++) {
          const list = activeBuckets[bi];
          const n = list.length;
          if (n < 2) continue;
          for (let i = 0; i < n; i++) {
            const a = list[i];
            for (let j = i + 1; j < n; j++) {
              const b = list[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minD = a.r + b.r;
              const d2 = dx * dx + dy * dy;
              if (d2 > 0.1 && d2 < minD * minD) {
                const d = Math.sqrt(d2);
                const push = ((minD - d) * 0.25) / d;
                const px = dx * push;
                const py = dy * push;
                a.x -= px; a.y -= py;
                b.x += px; b.y += py;
              }
            }
          }
        }
      }

      function update(dt) {
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (!started || paused || choosingUpgrade || over) return;

        elapsed += dt;
        score += 4 * dt;
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

        // Player movement
        let mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let my = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        if (mx !== 0 || my !== 0) {
          const mag = Math.sqrt(mx * mx + my * my);
          player.x += (mx / mag) * player.speed * dt;
          player.y += (my / mag) * player.speed * dt;
          player.facing = Math.atan2(my, mx);
        } else if (joyActive) {
          const jdx = joyCur.x - joyOrigin.x;
          const jdy = joyCur.y - joyOrigin.y;
          const jd2 = jdx * jdx + jdy * jdy;
          if (jd2 > 25) {
            const jd = Math.sqrt(jd2);
            const thrust = Math.min(1, jd / 44);
            player.x += (jdx / jd) * player.speed * thrust * dt;
            player.y += (jdy / jd) * player.speed * thrust * dt;
            player.facing = Math.atan2(jdy, jdx);
          }
        } else if (inputMode === 'mouse' && mousePos) {
          const dx = mousePos.x - player.x;
          const dy = mousePos.y - player.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 16) {
            const dist = Math.sqrt(d2);
            const step = Math.min(dist, player.speed * dt);
            player.x += (dx / dist) * step;
            player.y += (dy / dist) * step;
            player.facing = Math.atan2(dy, dx);
          }
        }
        player.x = Math.max(18, Math.min(W - 18, player.x));
        player.y = Math.max(26, Math.min(H - 18, player.y));

        // Enemy spawning
        timers.spawn -= dt;
        if (timers.spawn <= 0 && enemies.length < 75) {
          const pack = elapsed > 35 ? 3 : elapsed > 15 ? 2 : 1;
          for (let i = 0; i < pack; i++) spawnEnemy(false);
          timers.spawn = Math.max(0.24, (1.18 - elapsed * 0.011) * spawnRateMult);
        }

        if (elapsed >= nextBossTime) {
          nextBossTime += 30;
          spawnEnemy(true);
        }

        // Auto weapons
        const haste = 1 + levels.speed * 0.08;
        if (levels.bolt > 0) {
          timers.bolt -= dt * haste;
          if (timers.bolt <= 0) {
            firePlasmaBolts();
            timers.bolt = Math.max(0.24, 0.64 - (levels.bolt - 1) * 0.07);
          }
        }

        if (levels.lightning > 0) {
          timers.lightning -= dt * haste;
          if (timers.lightning <= 0) {
            fireChainLightning();
            timers.lightning = Math.max(0.95, 2.5 - levels.lightning * 0.28);
          }
        }

        if (levels.pulse > 0) {
          timers.pulse -= dt * haste;
          if (timers.pulse <= 0) {
            fireNovaPulse();
            timers.pulse = Math.max(1.5, 3.6 - levels.pulse * 0.35);
          }
        }

        // Orbital Blades
        if (levels.orbit > 0) {
          orbitAngle += (2.8 + levels.orbit * 0.45) * dt;
          const bladeCount = 1 + levels.orbit;
          const orbitR = 54 + levels.orbit * 4;
          const bladeDmg = 14 + levels.orbit * 6;
          for (let b = 0; b < bladeCount; b++) {
            const ang = orbitAngle + (b / bladeCount) * Math.PI * 2;
            const cosA = Math.cos(ang);
            const sinA = Math.sin(ang);
            const bx = player.x + cosA * orbitR;
            const by = player.y + sinA * orbitR;
            for (let ei = enemies.length - 1; ei >= 0; ei--) {
              const en = enemies[ei];
              if (en.orbitCd > 0) continue;
              const dx = en.x - bx;
              const dy = en.y - by;
              const hitR = en.r + 11;
              if (dx * dx + dy * dy < hitR * hitR) {
                en.orbitCd = 0.25;
                if (damageEnemy(en, bladeDmg, cosA * 14, sinA * 14)) {
                  GFX.swapRemove(enemies, ei);
                }
              }
            }
          }
        }

        // Update bullets
        for (let bi = bullets.length - 1; bi >= 0; bi--) {
          const b = bullets[bi];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.ttl -= dt;
          if (b.ttl <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
            GFX.swapRemove(bullets, bi);
            continue;
          }
          let removeBullet = false;
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const en = enemies[ei];
            if (b.hitSet.has(en)) continue;
            const dx = en.x - b.x;
            const dy = en.y - b.y;
            const hitR = en.r + b.r;
            if (dx * dx + dy * dy < hitR * hitR) {
              b.hitSet.add(en);
              b.pierce--;
              const invMag = 10 / (Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1);
              if (damageEnemy(en, b.dmg, b.vx * invMag, b.vy * invMag)) {
                GFX.swapRemove(enemies, ei);
              }
              if (b.pierce <= 0) {
                removeBullet = true;
                break;
              }
            }
          }
          if (removeBullet) GFX.swapRemove(bullets, bi);
        }

        // Update Pulse Rings
        for (let ri = rings.length - 1; ri >= 0; ri--) {
          const rg = rings[ri];
          rg.r += 340 * dt;
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const en = enemies[ei];
            if (rg.hitSet.has(en)) continue;
            const dx = en.x - rg.x;
            const dy = en.y - rg.y;
            const reach = rg.r + en.r;
            if (dx * dx + dy * dy <= reach * reach) {
              rg.hitSet.add(en);
              const ang = Math.atan2(dy, dx);
              if (damageEnemy(en, rg.dmg, Math.cos(ang) * 26, Math.sin(ang) * 26)) {
                GFX.swapRemove(enemies, ei);
              }
            }
          }
          if (rg.r >= rg.maxR) GFX.swapRemove(rings, ri);
        }

        // Update Lightnings
        for (let i = lightnings.length - 1; i >= 0; i--) {
          lightnings[i].ttl -= dt;
          if (lightnings[i].ttl <= 0) GFX.swapRemove(lightnings, i);
        }

        // Update Enemies & Player Contact
        for (let i = 0; i < enemies.length; i++) {
          const en = enemies[i];
          if (en.flash > 0) en.flash = Math.max(0, en.flash - dt);
          if (en.orbitCd > 0) en.orbitCd = Math.max(0, en.orbitCd - dt);
          const dx = player.x - en.x;
          const dy = player.y - en.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.01) {
            const invD = 1 / Math.sqrt(d2);
            en.x += dx * invD * en.spd * dt;
            en.y += dy * invD * en.spd * dt;
          }

          const contactR = en.r + player.r;
          if (d2 < contactR * contactR && player.invuln <= 0) {
            player.hp -= en.dmg;
            player.invuln = 0.55;
            shakeTime = 0.22;
            Arcade.Audio.playDamage();
            spawnParticles(player.x, player.y, '#fb7185', 14);
            if (player.hp <= 0) {
              player.hp = 0;
              over = true;
              updateHud();
              Arcade.Audio.playGameOver();
              hud.onGameOver({
                score: Math.floor(score),
                title: 'SURVIVOR DOWN',
                subtitle: elapsed.toFixed(1) + '초 생존 · 레벨 ' + player.lv + ' 달성!',
                meta: { kills: kills, level: player.lv, survived: elapsed },
                stats: [
                  { label: '처치 수', value: kills },
                  { label: '도달 레벨', value: 'LV.' + player.lv },
                  { label: '생존 시간', value: elapsed.toFixed(1) + 's' }
                ]
              });
              return;
            }
          }
        }

        separateEnemies();

        // Gems pickup & Level up
        const magnet2 = player.magnet * player.magnet;
        const collectR = player.r + 10;
        const collectR2 = collectR * collectR;
        for (let i = gems.length - 1; i >= 0; i--) {
          const g = gems[i];
          const dx = player.x - g.x;
          const dy = player.y - g.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < collectR2) {
            if (g.kind === 'heal') {
              player.hp = Math.min(player.maxHp, player.hp + 30);
              addFloatText(player.x, player.y - 18, '+30 HP', '#34d399');
              Arcade.Audio.playPowerup();
            } else {
              player.xp += g.xp;
              score += 5;
              Arcade.Audio.playEat(player.lv % 8);
            }
            GFX.swapRemove(gems, i);
          } else if (d2 < magnet2 && d2 > 1) {
            const d = Math.sqrt(d2);
            const pull = (280 + (1 - d / player.magnet) * 240) * dt / d;
            g.x += dx * pull;
            g.y += dy * pull;
          }
        }

        if (player.xp >= player.xpNeed && !over) {
          player.xp -= player.xpNeed;
          player.lv++;
          player.xpNeed = Math.round(player.xpNeed * 1.32 + 15);
          updateHud();
          openLevelUpModal();
          return;
        }

        updateHud();
      }

      function draw(dt) {
        ctx.save();
        if (shakeTime > 0) {
          const mag = (shakeTime / 0.28) * 6;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Baked background in 1 blit
        ctx.drawImage(bgLayer, 0, 0);

        // XP Progress Bar
        const xpRatio = Math.min(1, player.xp / player.xpNeed);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.fillRect(0, 0, W, 6);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, 0, W * xpRatio, 6);

        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TIME ' + elapsed.toFixed(1) + 's  ·  NEXT BOSS ' + Math.max(0, Math.ceil(nextBossTime - elapsed)) + 's', 12, 24);

        // Pulse Rings
        for (let i = 0; i < rings.length; i++) {
          const rg = rings[i];
          ctx.globalAlpha = Math.max(0, 1 - rg.r / rg.maxR);
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Gems (no save/restore per gem!)
        for (let i = 0; i < gems.length; i++) {
          const g = gems[i];
          const s = g.kind === 'heal' ? 6.5 : 4.6;
          ctx.fillStyle = g.kind === 'heal' ? '#34d399' : g.xp >= 12 ? '#fbbf24' : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(g.x, g.y - s);
          ctx.lineTo(g.x + s, g.y);
          ctx.lineTo(g.x, g.y + s);
          ctx.lineTo(g.x - s, g.y);
          ctx.closePath();
          ctx.fill();
        }

        // Enemies (zero shadowBlur!)
        for (let i = 0; i < enemies.length; i++) {
          const en = enemies[i];
          const fill = en.flash > 0 ? '#ffffff' : en.color;
          if (en.kind === 'swarmer') {
            GFX.drawGlowDot(ctx, en.x, en.y, fill, en.r, false);
          } else if (en.kind === 'dasher') {
            const s = en.r * 1.15;
            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.moveTo(en.x, en.y - s);
            ctx.lineTo(en.x + s, en.y);
            ctx.lineTo(en.x, en.y + s);
            ctx.lineTo(en.x - s, en.y);
            ctx.closePath();
            ctx.fill();
          } else if (en.kind === 'bruiser') {
            ctx.fillStyle = fill;
            ctx.beginPath();
            for (let s = 0; s < 6; s++) {
              const px = en.x + HEX_VERTS[s][0] * en.r;
              const py = en.y + HEX_VERTS[s][1] * en.r;
              if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            // Boss octagon with soft pre-cached halo behind it
            GFX.drawGlowDot(ctx, en.x, en.y, '#ef4444', en.r * 0.9, false);
            ctx.fillStyle = fill;
            ctx.beginPath();
            for (let s = 0; s < 8; s++) {
              const px = en.x + OCT_VERTS[s][0] * en.r;
              const py = en.y + OCT_VERTS[s][1] * en.r;
              if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,0.65)';
            ctx.fillRect(en.x - 24, en.y - en.r - 10, 48, 5);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(en.x - 24, en.y - en.r - 10, 48 * Math.max(0, en.hp / en.maxHp), 5);
          }
        }

        // Bullets
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        for (let i = 0; i < bullets.length; i++) {
          const b = bullets[i];
          ctx.moveTo(b.x + b.r, b.y);
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        }
        ctx.fill();

        // Orbital Blades (zero shadowBlur!)
        if (levels.orbit > 0) {
          const bladeCount = 1 + levels.orbit;
          const orbitR = 54 + levels.orbit * 4;
          for (let b = 0; b < bladeCount; b++) {
            const ang = orbitAngle + (b / bladeCount) * Math.PI * 2;
            const bx = player.x + Math.cos(ang) * orbitR;
            const by = player.y + Math.sin(ang) * orbitR;
            GFX.drawGlowDot(ctx, bx, by, '#38bdf8', 7, true);
          }
        }

        // Chain Lightnings (double-stroke glow, zero shadowBlur)
        for (let i = 0; i < lightnings.length; i++) {
          const lt = lightnings[i];
          const mx = (lt.x1 + lt.x2) * 0.5 + (Math.random() - 0.5) * 16;
          const my = (lt.y1 + lt.y2) * 0.5 + (Math.random() - 0.5) * 16;
          ctx.globalAlpha = Math.min(1, lt.ttl * 5) * 0.45;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(lt.x1, lt.y1); ctx.lineTo(mx, my); ctx.lineTo(lt.x2, lt.y2);
          ctx.stroke();
          ctx.globalAlpha = Math.min(1, lt.ttl * 5);
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Player
        const blink = player.invuln > 0 && Math.floor(player.invuln * 20) % 2 === 0;
        if (!blink && !over) {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(player.x, player.y, player.magnet, 0, Math.PI * 2);
          ctx.stroke();

          GFX.drawGlowDot(ctx, player.x, player.y, '#f97316', player.r, false);
          ctx.fillStyle = '#fff7ed';
          ctx.beginPath();
          ctx.arc(player.x + Math.cos(player.facing) * 5, player.y + Math.sin(player.facing) * 5, 3.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(player.x - 18, player.y + 17, 36, 4.5);
          const hpPct = Math.max(0, player.hp / player.maxHp);
          ctx.fillStyle = hpPct > 0.35 ? '#34d399' : '#fb7185';
          ctx.fillRect(player.x - 18, player.y + 17, 36 * hpPct, 4.5);
        }

        // Particles (swap-remove)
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

        // Floating numbers
        ctx.font = '800 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = floatTexts.length - 1; i >= 0; i--) {
          const ft = floatTexts[i];
          ft.life -= dt;
          if (ft.life <= 0) { GFX.swapRemove(floatTexts, i); continue; }
          ft.y -= 28 * dt;
          ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, ft.x, ft.y);
        }
        ctx.globalAlpha = 1;

        // Floating Virtual Joystick ring (Mobile / Touch steering)
        if (joyActive && !over && !choosingUpgrade) {
          const jdx = joyCur.x - joyOrigin.x;
          const jdy = joyCur.y - joyOrigin.y;
          const jd = Math.sqrt(jdx * jdx + jdy * jdy) || 1;
          const clamp = Math.min(44, jd);
          const kx = joyOrigin.x + (jdx / jd) * clamp;
          const ky = joyOrigin.y + (jdy / jd) * clamp;

          ctx.strokeStyle = 'rgba(249, 115, 22, 0.5)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(joyOrigin.x, joyOrigin.y, 44, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
          ctx.beginPath();
          ctx.arc(kx, ky, 18, 0, Math.PI * 2);
          ctx.fill();
        }

        if (!started && !over) {
          ctx.fillStyle = 'rgba(7, 9, 20, 0.78)';
          ctx.fillRect(W / 2 - 190, H / 2 + 36, 380, 74);
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(W / 2 - 190, H / 2 + 36, 380, 74);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 17px sans-serif';
          ctx.fillText('WASD / 방향키 또는 클릭으로 출격!', W / 2, H / 2 + 68);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('공격은 자동! 적을 피하며 파란 보석을 모아 레벨업하세요', W / 2, H / 2 + 94);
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

      function onKeyDown(e) {
        if (over) return;
        if (choosingUpgrade) {
          if (e.code === 'Digit1') { e.preventDefault(); applyUpgradeChoice(0); }
          else if (e.code === 'Digit2') { e.preventDefault(); applyUpgradeChoice(1); }
          else if (e.code === 'Digit3') { e.preventDefault(); applyUpgradeChoice(2); }
          return;
        }
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); keys.up = true; beginRun(); }
        else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); keys.down = true; beginRun(); }
        else if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); keys.left = true; beginRun(); }
        else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); keys.right = true; beginRun(); }
        else if (c === 'Space' && !started) { e.preventDefault(); beginRun(); }
      }

      function onKeyUp(e) {
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') keys.up = false;
        else if (c === 'ArrowDown' || c === 'KeyS') keys.down = false;
        else if (c === 'ArrowLeft' || c === 'KeyA') keys.left = false;
        else if (c === 'ArrowRight' || c === 'KeyD') keys.right = false;
      }

      function toArenaPos(e) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width) return null;
        return {
          x: ((e.clientX - rect.left) / rect.width) * W,
          y: ((e.clientY - rect.top) / rect.height) * H
        };
      }

      function onPointerMove(e) {
        const p = toArenaPos(e);
        if (!p) return;
        mousePos = p;
        if (joyActive) {
          joyCur.x = p.x;
          joyCur.y = p.y;
        }
      }

      function onCanvasDown(e) {
        const p = toArenaPos(e);
        if (!p) return;
        mousePos = p;
        if (isMob || e.pointerType === 'touch') {
          joyActive = true;
          joyOrigin.x = p.x; joyOrigin.y = p.y;
          joyCur.x = p.x; joyCur.y = p.y;
        }
        if (!started && !over) beginRun();
      }

      function onPointerUp() {
        joyActive = false;
      }

      function onStageClick(e) {
        const modeBtn = e.target.closest('[data-smode]');
        if (modeBtn) {
          inputMode = modeBtn.dataset.smode;
          stageEl.querySelectorAll('[data-smode]').forEach(function (b) {
            b.classList.toggle('active', b === modeBtn);
          });
          Arcade.Audio.playClick();
          return;
        }
        const cardBtn = e.target.closest('[data-choice]');
        if (cardBtn) {
          applyUpgradeChoice(Number(cardBtn.dataset.choice));
        }
      }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onCanvasDown);
      window.addEventListener('pointerup', onPointerUp);
      stageEl.addEventListener('click', onStageClick);

      resetGame();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetGame(); },
        togglePause: function () {
          if (over || !started || choosingUpgrade) return;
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
          canvas.removeEventListener('pointerdown', onCanvasDown);
          window.removeEventListener('pointerup', onPointerUp);
          stageEl.removeEventListener('click', onStageClick);
        }
      };
    }
  };
})();
