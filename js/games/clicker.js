(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const UPGRADES = [
    { id: 'amp', icon: '⚡', name: '클릭 증폭기', baseCost: 15, scale: 1.55, desc: '클릭당 에너지 +2' },
    { id: 'drone', icon: '🤖', name: '미니 드론', baseCost: 30, scale: 1.48, desc: '자동 생산 +3/초' },
    { id: 'reactor', icon: '🔋', name: '플라즈마 반응로', baseCost: 140, scale: 1.52, desc: '자동 생산 +14/초' },
    { id: 'crit', icon: '🎯', name: '크리티컬 모듈', baseCost: 180, scale: 1.75, maxLv: 8, desc: '클릭 3배 치명타 +10%' },
    { id: 'quantum', icon: '🛰️', name: '퀀텀 발전망', baseCost: 620, scale: 1.55, desc: '자동 생산 +65/초' },
    { id: 'overclock', icon: '🌌', name: '오버클럭 코어', baseCost: 1500, scale: 2.0, maxLv: 6, desc: '전체 생산량 +35% 배율' }
  ];

  const FLOAT_POOL_SIZE = 12;

  window.Arcade.Games.clicker = {
    meta: {
      id: 'clicker',
      title: '사이버 코어 타이쿤',
      subtitle: 'CYBER CORE TYCOON',
      tag: '클리커',
      accent: '#fb7185',
      accentRgb: '251, 113, 133',
      description: '네온 원자로를 클릭해 에너지를 생산하고, 드론과 퀀텀 발전망을 업그레이드해 오버드라이브 피버를 터뜨리세요!',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<circle cx="14" cy="14" r="9.5" stroke="currentColor" stroke-width="2" stroke-dasharray="5 3"/>' +
        '<path d="M15 6L9 15h5l-1 7 6-9h-5l1-7Z" fill="#fbbf24"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const cfg = Arcade.Configs
        ? Arcade.Configs.merge('clicker', config)
        : { mode: '90', startBoost: 'standard' };

      const isEndless = cfg.mode === 'endless';
      const totalSeconds = isEndless ? 0 : (Number(cfg.mode) || 90);
      const startEnergy = cfg.startBoost === 'boost' ? 120 : 0;

      const modeLbl = isEndless ? '무한 타이쿤' : totalSeconds + '초 타임어택';

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">모드: <b>' + modeLbl + '</b>' + (startEnergy > 0 ? ' · 스타터 팩 (+120⚡)' : '') + '</span>' +
          '</div>' +
          '<div class="toolbar-group">' +
            (isEndless
              ? '<button id="clk-finish" class="btn btn-primary btn-sm btn-pill" type="button">🏁 기록 정산 & 종료</button>'
              : '<span class="toolbar-label">키 <kbd>1</kbd>~<kbd>6</kbd> 업그레이드 빠른 구매</span>') +
          '</div>' +
        '</div>' +
        '<div class="clk-layout">' +
          '<div class="clk-core-panel">' +
            '<div class="clk-energy-readout">' +
              '<span class="clk-energy-label">보유 에너지</span>' +
              '<strong id="clk-energy" class="tabular">0 ⚡</strong>' +
              '<span id="clk-rates" class="clk-rates tabular">클릭 +1 · 초당 +0/s</span>' +
            '</div>' +
            '<div class="clk-core-stage">' +
              '<button id="clk-core-btn" class="clk-core-btn" type="button" aria-label="에너지 코어 클릭">' +
                '<span class="clk-core-ring"></span>' +
                '<span class="clk-core-inner">⚡</span>' +
              '</button>' +
              '<button id="clk-surge-btn" class="clk-surge-btn hidden" type="button">★ SURGE!</button>' +
              '<div id="clk-floats" class="clk-floats"></div>' +
            '</div>' +
            '<div class="clk-fever-box">' +
              '<div class="clk-fever-head">' +
                '<span id="clk-fever-label">OVERDRIVE CHARGE</span>' +
                '<strong id="clk-fever-pct" class="tabular">0%</strong>' +
              '</div>' +
              '<div class="clk-fever-track"><div id="clk-fever-bar" class="clk-fever-bar" style="width:0%"></div></div>' +
            '</div>' +
          '</div>' +
          '<div id="clk-shop" class="clk-shop"></div>' +
        '</div>';

      const energyEl = stageEl.querySelector('#clk-energy');
      const ratesEl = stageEl.querySelector('#clk-rates');
      const coreBtn = stageEl.querySelector('#clk-core-btn');
      const surgeBtn = stageEl.querySelector('#clk-surge-btn');
      const floatsEl = stageEl.querySelector('#clk-floats');
      const feverLabel = stageEl.querySelector('#clk-fever-label');
      const feverPct = stageEl.querySelector('#clk-fever-pct');
      const feverBar = stageEl.querySelector('#clk-fever-bar');
      const shopEl = stageEl.querySelector('#clk-shop');
      const finishBtn = stageEl.querySelector('#clk-finish');

      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      hud.setControlsHint(
        isMob
          ? '<span>원자로 코어를 빠르게 연타해 <b>FEVER x3</b> 발동!</span><span>아래 업그레이드 카드와 황금 <b>★ SURGE</b>를 터치하세요</span>'
          : '<span>코어 클릭 또는 <kbd>Space</kbd>로 에너지 생산 (연타 시 <b>FEVER x3</b> 발동!)</span>' +
            '<span>숫자 키 <kbd>1</kbd>~<kbd>6</kbd>으로 업그레이드 즉시 구매 · 황금 <b>SURGE</b> 버튼 포착!</span>'
      );

      // Pre-allocated DOM pool for floating numbers (zero createElement/remove/setTimeout during rapid clicks!)
      const floatPool = [];
      let floatCursor = 0;
      const floatFrag = document.createDocumentFragment();
      for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
        const sp = document.createElement('span');
        sp.className = 'clk-float-pooled';
        sp.style.opacity = '0';
        floatFrag.appendChild(sp);
        floatPool.push({ el: sp, life: 0, maxLife: 0.62 });
      }
      floatsEl.appendChild(floatFrag);

      // Build shop buttons once & cache memoization trackers
      const shopBtns = [];
      const shopCostEls = [];
      const shopLvEls = [];
      const prevCanBuy = new Array(UPGRADES.length).fill(null);
      const prevLvStr = new Array(UPGRADES.length).fill('');
      const prevCostStr = new Array(UPGRADES.length).fill('');

      UPGRADES.forEach(function (u, i) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'clk-upg-btn';
        btn.dataset.uid = u.id;
        btn.innerHTML =
          '<div class="clk-upg-left">' +
            '<span class="clk-upg-icon">' + u.icon + '</span>' +
            '<div class="clk-upg-info">' +
              '<div class="clk-upg-name"><span class="clk-upg-key">' + (i + 1) + '</span> ' + u.name + ' <span class="clk-upg-lv tabular">Lv.0</span></div>' +
              '<div class="clk-upg-desc">' + u.desc + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="clk-upg-cost tabular">15 ⚡</div>';
        shopEl.appendChild(btn);
        shopBtns.push(btn);
        shopCostEls.push(btn.querySelector('.clk-upg-cost'));
        shopLvEls.push(btn.querySelector('.clk-upg-lv'));
      });

      const numFmt = typeof Intl !== 'undefined' && Intl.NumberFormat ? new Intl.NumberFormat('ko-KR') : null;

      let energy = startEnergy;
      let totalEarned = startEnergy;
      let levels = { amp: 0, drone: 0, reactor: 0, crit: 0, quantum: 0, overclock: 0 };
      let clicks = 0;
      let upgradesBought = 0;
      let feverCharge = 0;
      let feverTime = 0;
      let timeLeft = totalSeconds;
      let elapsed = 0;
      let surgeActive = false;
      let surgeTtl = 0;
      let nextSurgeIn = 10;
      let coreBump = 0;

      let uiDirty = true;
      let lastEnergyStr = '';
      let lastRatesStr = '';
      let lastInFever = null;
      let lastFeverPctStr = '';
      let lastFeverBarW = '';

      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let rafId = 0;
      let lastTs = 0;
      let uiSyncAcc = 0;

      function getCost(u) {
        const lv = levels[u.id] || 0;
        if (u.maxLv && lv >= u.maxLv) return Infinity;
        return Math.round(u.baseCost * Math.pow(u.scale, lv));
      }

      function getGlobalMult() {
        return Math.pow(1.35, levels.overclock) * (feverTime > 0 ? 3 : 1);
      }

      function getClickPower() {
        return (1 + levels.amp * 2) * getGlobalMult();
      }

      function getEps() {
        return (levels.drone * 3 + levels.reactor * 14 + levels.quantum * 65) * getGlobalMult();
      }

      function fmt(n) {
        if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
        if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
        const f = Math.floor(n);
        return numFmt ? numFmt.format(f) : String(f);
      }

      function spawnFloat(text, color) {
        const slot = floatPool[floatCursor];
        floatCursor = (floatCursor + 1) % FLOAT_POOL_SIZE;
        slot.life = slot.maxLife;
        slot.el.textContent = text;
        slot.el.style.color = color || '#fde68a';
        slot.el.style.left = (34 + Math.random() * 32).toFixed(1) + '%';
        slot.el.style.top = (30 + Math.random() * 20).toFixed(1) + '%';
        slot.el.style.opacity = '1';
        slot.el.style.transform = 'translate3d(0,0,0)';
      }

      function syncUI() {
        uiDirty = false;
        const eStr = fmt(energy) + ' ⚡';
        if (eStr !== lastEnergyStr) {
          lastEnergyStr = eStr;
          energyEl.textContent = eStr;
        }

        const rStr = '클릭 +' + fmt(getClickPower()) + ' · 초당 +' + fmt(getEps()) + '/s';
        if (rStr !== lastRatesStr) {
          lastRatesStr = rStr;
          ratesEl.textContent = rStr;
        }

        const inFever = feverTime > 0;
        if (inFever !== lastInFever) {
          lastInFever = inFever;
          coreBtn.classList.toggle('is-fever', inFever);
          feverBar.classList.toggle('is-fever', inFever);
          feverLabel.textContent = inFever ? '🔥 FEVER OVERDRIVE x3!' : 'OVERDRIVE CHARGE';
        }

        const fPct = inFever ? feverTime.toFixed(1) + 's' : Math.floor(feverCharge) + '%';
        if (fPct !== lastFeverPctStr) {
          lastFeverPctStr = fPct;
          feverPct.textContent = fPct;
        }
        const fW = (inFever ? (feverTime / 8) * 100 : Math.min(100, feverCharge)).toFixed(0) + '%';
        if (fW !== lastFeverBarW) {
          lastFeverBarW = fW;
          feverBar.style.width = fW;
        }

        for (let i = 0; i < UPGRADES.length; i++) {
          const u = UPGRADES[i];
          const lv = levels[u.id] || 0;
          const cost = getCost(u);
          const maxed = cost === Infinity;
          const lvStr = maxed ? 'MAX' : 'Lv.' + lv;
          if (prevLvStr[i] !== lvStr) {
            prevLvStr[i] = lvStr;
            shopLvEls[i].textContent = lvStr;
          }
          const cStr = maxed ? 'MAX' : fmt(cost) + ' ⚡';
          if (prevCostStr[i] !== cStr) {
            prevCostStr[i] = cStr;
            shopCostEls[i].textContent = cStr;
          }
          const canBuy = !maxed && energy >= cost && !over;
          if (prevCanBuy[i] !== canBuy) {
            prevCanBuy[i] = canBuy;
            shopBtns[i].classList.toggle('can-buy', canBuy);
            shopBtns[i].disabled = !canBuy;
          }
        }

        hud.setScore(totalEarned);
        hud.setExtra(isEndless ? 'TIME' : 'LEFT', isEndless ? Math.floor(elapsed) + 's' : Math.max(0, timeLeft).toFixed(1) + 's');
        hud.setExtra2('EPS', '+' + fmt(getEps()) + '/s');
      }

      function beginIfNeeded() {
        if (!started && !over) {
          started = true;
          Arcade.Audio.playStart();
          hud.notifyStart();
        }
      }

      function handleCoreClick() {
        if (paused || over) return;
        beginIfNeeded();
        clicks++;

        const isCrit = Math.random() < levels.crit * 0.1;
        const gain = getClickPower() * (isCrit ? 3 : 1);
        energy += gain;
        totalEarned += gain;

        if (feverTime <= 0) {
          feverCharge = Math.min(100, feverCharge + 5.5);
          if (feverCharge >= 100) {
            feverCharge = 0;
            feverTime = 8.0;
            Arcade.Audio.playNova();
            spawnFloat('🔥 FEVER x3!', '#fb7185');
          }
        }

        // Layout-free spring pulse (zero offsetWidth reflow!)
        coreBump = 1;

        if (isCrit) {
          Arcade.Audio.playBonus();
          spawnFloat('CRIT +' + fmt(gain) + '!', '#38bdf8');
        } else {
          Arcade.Audio.playClick();
          spawnFloat('+' + fmt(gain), feverTime > 0 ? '#fb7185' : '#fde68a');
        }
        uiDirty = true;
      }

      function buyUpgrade(uid) {
        if (paused || over) return;
        const u = UPGRADES.find(function (x) { return x.id === uid; });
        if (!u) return;
        const cost = getCost(u);
        if (energy < cost || cost === Infinity) return;
        beginIfNeeded();
        energy -= cost;
        levels[uid] = (levels[uid] || 0) + 1;
        upgradesBought++;
        Arcade.Audio.playPowerup();
        spawnFloat(u.icon + ' LV.' + levels[uid], '#34d399');
        uiDirty = true;
      }

      function catchSurge() {
        if (!surgeActive || paused || over) return;
        surgeActive = false;
        surgeBtn.classList.add('hidden');
        const bonus = Math.max(40, Math.round(getClickPower() * 14 + getEps() * 5));
        energy += bonus;
        totalEarned += bonus;
        Arcade.Audio.playBonus();
        spawnFloat('★ SURGE +' + fmt(bonus) + '!', '#fbbf24');
        uiDirty = true;
      }

      function finishRun() {
        if (over) return;
        over = true;
        surgeActive = false;
        surgeBtn.classList.add('hidden');
        syncUI();
        Arcade.Audio.playWin();
        hud.onGameOver({
          score: Math.floor(totalEarned),
          won: true,
          title: isEndless ? '타이쿤 정산 완료!' : 'REACTOR COMPLETE!',
          subtitle: '총 ' + fmt(totalEarned) + ' 에너지를 생산했습니다!',
          meta: { totalEnergy: Math.floor(totalEarned), upgrades: upgradesBought, clicks: clicks },
          stats: [
            { label: '총 클릭 수', value: clicks },
            { label: '구매 업그레이드', value: upgradesBought },
            { label: '최종 초당 생산', value: fmt(getEps()) + '/s' }
          ]
        });
      }

      function resetGame() {
        energy = startEnergy;
        totalEarned = startEnergy;
        levels = { amp: 0, drone: 0, reactor: 0, crit: 0, quantum: 0, overclock: 0 };
        clicks = 0;
        upgradesBought = 0;
        feverCharge = 0;
        feverTime = 0;
        timeLeft = totalSeconds;
        elapsed = 0;
        surgeActive = false;
        surgeTtl = 0;
        nextSurgeIn = 10;
        coreBump = 0;
        coreBtn.style.transform = '';
        surgeBtn.classList.add('hidden');
        for (let i = 0; i < floatPool.length; i++) {
          floatPool[i].life = 0;
          floatPool[i].el.style.opacity = '0';
        }
        started = false;
        paused = false;
        over = false;
        hud.onPauseChange(false);
        syncUI();
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;

        if (!paused) {
          // Smooth GPU-composited core bounce
          if (coreBump > 0) {
            coreBump = Math.max(0, coreBump - dt * 9);
            const scale = 1 - coreBump * 0.07;
            coreBtn.style.transform = coreBump > 0 ? 'scale(' + scale.toFixed(3) + ')' : '';
          }

          // Update pooled floating numbers via pure transform/opacity
          for (let i = 0; i < floatPool.length; i++) {
            const fp = floatPool[i];
            if (fp.life <= 0) continue;
            fp.life -= dt;
            if (fp.life <= 0) {
              fp.life = 0;
              fp.el.style.opacity = '0';
            } else {
              const p = 1 - fp.life / fp.maxLife;
              fp.el.style.transform = 'translate3d(0,' + (-44 * p).toFixed(1) + 'px,0)';
              fp.el.style.opacity = (1 - p).toFixed(2);
            }
          }
        }

        if (started && !paused && !over) {
          elapsed += dt;
          const autoGain = getEps() * dt;
          if (autoGain > 0) {
            energy += autoGain;
            totalEarned += autoGain;
          }

          if (feverTime > 0) feverTime = Math.max(0, feverTime - dt);
          else if (feverCharge > 0) feverCharge = Math.max(0, feverCharge - 8.5 * dt);

          if (surgeActive) {
            surgeTtl -= dt;
            if (surgeTtl <= 0) {
              surgeActive = false;
              surgeBtn.classList.add('hidden');
            }
          } else {
            nextSurgeIn -= dt;
            if (nextSurgeIn <= 0) {
              surgeActive = true;
              surgeTtl = 4.2;
              nextSurgeIn = 12 + Math.random() * 6;
              surgeBtn.style.left = (12 + Math.random() * 62) + '%';
              surgeBtn.style.top = (10 + Math.random() * 62) + '%';
              surgeBtn.classList.remove('hidden');
            }
          }

          if (!isEndless) {
            timeLeft -= dt;
            if (timeLeft <= 0) {
              timeLeft = 0;
              finishRun();
            }
          }

          uiSyncAcc += dt;
          if (uiDirty || uiSyncAcc >= 0.1) {
            uiSyncAcc = 0;
            syncUI();
          }
        } else if (uiDirty) {
          syncUI();
        }

        rafId = requestAnimationFrame(loop);
      }

      function onShopClick(e) {
        const btn = e.target.closest('.clk-upg-btn');
        if (btn && btn.dataset.uid) buyUpgrade(btn.dataset.uid);
      }

      function onKeyDown(e) {
        if (over || paused) return;
        if (e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) handleCoreClick();
          return;
        }
        const m = /^Digit([1-6])$/.exec(e.code);
        if (m && !e.repeat) {
          e.preventDefault();
          const u = UPGRADES[Number(m[1]) - 1];
          if (u) buyUpgrade(u.id);
        }
      }

      coreBtn.addEventListener('click', handleCoreClick);
      surgeBtn.addEventListener('click', catchSurge);
      shopEl.addEventListener('click', onShopClick);
      if (finishBtn) finishBtn.addEventListener('click', finishRun);
      window.addEventListener('keydown', onKeyDown);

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
          coreBtn.removeEventListener('click', handleCoreClick);
          surgeBtn.removeEventListener('click', catchSurge);
          shopEl.removeEventListener('click', onShopClick);
          if (finishBtn) finishBtn.removeEventListener('click', finishRun);
          window.removeEventListener('keydown', onKeyDown);
        }
      };
    }
  };
})();
