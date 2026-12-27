(function () {
  window.Arcade = window.Arcade || {};
  window.Arcade.Games = window.Arcade.Games || {};

  const W = 440;
  const H = 500;
  const LANES = 4;
  const LANE_W = 86;
  const BOARD_X = (W - LANES * LANE_W) / 2;
  const HIT_Y = 432;
  const APPROACH_TIME = 1.45;
  const MAX_PARTICLES = 90;

  const LANE_COLORS = ['#38bdf8', '#a855f7', '#ff3b9a', '#10f5a0'];
  const LANE_KEYS = ['D', 'F', 'J', 'K'];

  const NOTE_FREQ = {
    A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0,
    A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0,
    A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0
  };

  const TRACKS = [
    {
      id: 'chill',
      name: 'Midnight Chill',
      difficulty: '쉬움 ★☆☆',
      bpm: 108,
      bars: 14,
      bass: ['A2', 'A2', 'F3', 'F3', 'C3', 'C3', 'G3', 'G3'],
      melody: [
        'A4', null, 'C5', null, 'E5', null, 'C5', null,
        'F4', null, 'A4', null, 'C5', null, 'A4', null,
        'G4', null, 'C5', null, 'E5', null, 'D5', null,
        'G4', null, 'B4', null, 'D5', null, 'B4', null
      ],
      density: 'easy'
    },
    {
      id: 'pulse',
      name: 'Arcade Pulse',
      difficulty: '보통 ★★☆',
      bpm: 128,
      bars: 16,
      bass: ['C3', 'C3', 'G3', 'G3', 'A2', 'A2', 'F3', 'G3'],
      melody: [
        'E5', null, 'G5', 'E5', 'C5', null, 'D5', 'E5',
        'D5', null, 'G5', 'D5', 'B4', null, 'C5', 'D5',
        'C5', null, 'E5', 'C5', 'A4', null, 'B4', 'C5',
        'A4', 'C5', 'F5', 'E5', 'D5', null, 'B4', null
      ],
      density: 'normal'
    },
    {
      id: 'cyber',
      name: 'Cyber Overdrive',
      difficulty: '어려움 ★★★',
      bpm: 148,
      bars: 18,
      bass: ['E3', 'E3', 'C3', 'C3', 'D3', 'D3', 'B2', 'E3'],
      melody: [
        'E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'E5', null,
        'C5', 'E5', 'G5', 'E5', 'C5', 'B4', 'C5', 'D5',
        'D5', 'F5', 'A5', 'F5', 'D5', 'C5', 'D5', null,
        'B4', 'D5', 'E5', 'G5', 'F5', 'E5', 'D5', 'B4'
      ],
      density: 'hard'
    }
  ];

  function buildChart(track) {
    const stepSec = 60 / track.bpm / 2;
    const leadInSteps = 8;
    const totalSteps = leadInSteps + track.bars * 8;
    const notes = [];
    const musicEvents = [];
    let lastLane = 1;

    function pickLane(step, salt) {
      const v = (step * 7 + salt * 13 + track.bpm) % 4;
      return v === lastLane ? (v + 1) % 4 : v;
    }

    for (let s = 0; s < totalSteps; s++) {
      const time = s * stepSec;
      const beatInBar = s % 8;

      const drums = [];
      if (beatInBar === 0 || beatInBar === 4) drums.push('kick');
      if (beatInBar === 2 || beatInBar === 6) drums.push('snare');
      if (track.density !== 'easy' || beatInBar % 2 === 1) drums.push('hat');

      const chordIdx = Math.floor(s / 4) % track.bass.length;
      const bassNote = beatInBar % 2 === 0 ? track.bass[chordIdx] : null;
      const melNote = s >= leadInSteps ? track.melody[(s - leadInSteps) % track.melody.length] : null;

      musicEvents.push({ time: time, drums: drums, bass: bassNote, melody: melNote });

      if (s < leadInSteps) continue;
      const idx = s - leadInSteps;

      if (track.density === 'easy') {
        if (idx % 2 === 0) {
          const lane = pickLane(idx, 1);
          lastLane = lane;
          notes.push({ time: time, lane: lane, hit: false, missed: false });
        }
      } else if (track.density === 'normal') {
        if (idx % 2 === 0 || (melNote && idx % 4 === 3)) {
          const lane = pickLane(idx, 2);
          lastLane = lane;
          notes.push({ time: time, lane: lane, hit: false, missed: false });
          if (idx > 0 && idx % 16 === 0) {
            notes.push({ time: time, lane: (lane + 2) % 4, hit: false, missed: false });
          }
        }
      } else {
        if (melNote || idx % 2 === 0) {
          const lane = pickLane(idx, 3);
          lastLane = lane;
          notes.push({ time: time, lane: lane, hit: false, missed: false });
          if (idx > 0 && idx % 8 === 0) {
            notes.push({ time: time, lane: (lane + 2) % 4, hit: false, missed: false });
          }
        }
      }
    }

    return {
      notes: notes,
      musicEvents: musicEvents,
      stepSec: stepSec,
      leadInTime: leadInSteps * stepSec,
      duration: totalSteps * stepSec + 1.4
    };
  }

  window.Arcade.Games.rhythm = {
    meta: {
      id: 'rhythm',
      title: '비트 드롭',
      subtitle: 'BEAT DROP 4K',
      tag: '리듬',
      accent: '#a855f7',
      accentRgb: '168, 85, 247',
      description: 'D·F·J·K 4키로 신스웨이브 비트에 맞춰 노트를 치세요! 3곡의 실시간 합성 트랙과 피버 콤보 지원.',
      iconSvg:
        '<svg width="28" height="28" viewBox="0 0 28 28" fill="none">' +
        '<path d="M11 20V7l11-2v13" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="8.5" cy="20.5" r="3" fill="#38bdf8"/>' +
        '<circle cx="19.5" cy="18.5" r="3" fill="#ff3b9a"/>' +
        '</svg>'
    },

    mount: function (stageEl, hud, config) {
      const GFX = Arcade.GFX;
      const cfg = Arcade.Configs ? Arcade.Configs.merge('rhythm', config) : { track: '0', noteSpeed: 'normal', judge: 'normal' };
      let selectedTrackIdx = Math.max(0, Math.min(TRACKS.length - 1, Number(cfg.track) || 0));
      const approachTime = cfg.noteSpeed === 'slow' ? 1.82 : cfg.noteSpeed === 'fast' ? 1.12 : APPROACH_TIME;
      const isMob = Boolean(Arcade.isMobileMode && Arcade.isMobileMode());
      const judgeScale = (cfg.judge === 'relaxed' ? 1.3 : cfg.judge === 'strict' ? 0.76 : 1.0) * (isMob ? 1.12 : 1.0);
      const scoreMult = cfg.judge === 'strict' ? 1.3 : cfg.judge === 'relaxed' ? 0.9 : 1.0;

      const trackBtnsHtml = TRACKS.map(function (t, i) {
        return (
          '<button class="btn btn-ghost btn-sm btn-pill btn-toggle' + (i === selectedTrackIdx ? ' active' : '') +
          '" data-track="' + i + '" type="button">' + t.name + ' · ' + t.bpm + 'BPM</button>'
        );
      }).join('');

      stageEl.innerHTML =
        '<div class="game-toolbar">' +
          '<div class="toolbar-group">' +
            '<span class="toolbar-label">트랙</span>' +
            trackBtnsHtml +
          '</div>' +
        '</div>' +
        '<canvas class="game-canvas" width="440" height="500"></canvas>' +
        '<div class="rhythm-keys-bar">' +
          '<button class="rhythm-key-btn" data-lane="0" type="button">D</button>' +
          '<button class="rhythm-key-btn" data-lane="1" type="button">F</button>' +
          '<button class="rhythm-key-btn" data-lane="2" type="button">J</button>' +
          '<button class="rhythm-key-btn" data-lane="3" type="button">K</button>' +
        '</div>';

      const canvas = stageEl.querySelector('canvas');
      const ctx = GFX.setupCanvas(canvas, W, H, 'min(100%, 440px)');

      // Pre-create reusable lane flash gradients (zero per-frame gradient allocations!)
      const laneGrads = LANE_COLORS.map(function (col) {
        const g = ctx.createLinearGradient(0, HIT_Y - 220, 0, HIT_Y + 40);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, col);
        return g;
      });

      const laneBtns = Array.from(stageEl.querySelectorAll('.rhythm-key-btn'));

      hud.setControlsHint(
        isMob
          ? '<span>하단 <b>4개 컬러 레인 패드</b>를 비트에 맞춰 터치하세요! (동시 멀티터치 지원)</span><span>20콤보 달성 시 <b>FEVER x2</b> 보너스!</span>'
          : '<span><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd> 또는 <kbd>←</kbd><kbd>↓</kbd><kbd>↑</kbd><kbd>→</kbd> 노트 입력</span>' +
            '<span><kbd>Space</kbd> / 캔버스 클릭으로 곡 시작</span>' +
            '<span>20콤보 달성 시 <b>FEVER x2</b> 보너스!</span>'
      );

      let chart = null;
      let musicCursor = 0;
      let noteCursor = 0;
      let songTime = 0;
      let started = false;
      let paused = false;
      let over = false;
      let destroyed = false;
      let score = 0;
      let combo = 0;
      let maxCombo = 0;
      let hp = 100;
      let counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
      let laneFlash = [0, 0, 0, 0];
      let lanePressed = [false, false, false, false];
      let judgementPopup = { text: '', color: '#f8fafc', ttl: 0, scale: 1 };
      let particles = [];
      let rafId = 0;
      let lastTs = 0;

      function currentTrack() { return TRACKS[selectedTrackIdx]; }

      function computeAccuracy() {
        const total = counts.PERFECT + counts.GREAT + counts.GOOD + counts.MISS;
        if (total === 0) return 100;
        const weighted = counts.PERFECT + counts.GREAT * 0.75 + counts.GOOD * 0.45;
        return Math.round((weighted / total) * 100);
      }

      function computeGrade(acc) {
        if (acc >= 97 && counts.MISS === 0) return 'S+';
        if (acc >= 92) return 'S';
        if (acc >= 84) return 'A';
        if (acc >= 72) return 'B';
        return 'C';
      }

      function updateHud() {
        hud.setScore(score);
        hud.setExtra('COMBO', combo + (combo >= 20 ? ' 🔥' : ''));
        hud.setExtra2('ACCURACY', computeAccuracy() + '%');
      }

      function resetTrack() {
        chart = buildChart(currentTrack());
        musicCursor = 0;
        noteCursor = 0;
        songTime = 0;
        started = false;
        paused = false;
        over = false;
        score = 0;
        combo = 0;
        maxCombo = 0;
        hp = 100;
        counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
        laneFlash = [0, 0, 0, 0];
        lanePressed = [false, false, false, false];
        judgementPopup = { text: '', color: '#f8fafc', ttl: 0, scale: 1 };
        particles = [];
        hud.onPauseChange(false);
        updateHud();
      }

      function startTrack() {
        if (started || over) return;
        Arcade.Audio.unlock();
        started = true;
        hud.notifyStart();
      }

      function spawnHitParticles(lane, color) {
        const n = Math.min(10, MAX_PARTICLES - particles.length);
        const cx = BOARD_X + (lane + 0.5) * LANE_W;
        for (let i = 0; i < n; i++) {
          const a = -Math.PI + Math.random() * Math.PI;
          const spd = 70 + Math.random() * 170;
          particles.push({
            x: cx + (Math.random() - 0.5) * 32,
            y: HIT_Y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.3 + Math.random() * 0.2,
            maxLife: 0.5,
            size: 2.5 + Math.random() * 2.5,
            color: color
          });
        }
      }

      function registerJudgement(kind, lane) {
        counts[kind]++;
        const fever = combo >= 20 ? 2 : 1;

        if (kind === 'MISS') {
          combo = 0;
          hp = Math.max(0, hp - 10);
          judgementPopup = { text: 'MISS', color: '#fb7185', ttl: 0.55, scale: 1.05 };
          Arcade.Audio.playHit('MISS', lane);
        } else {
          combo++;
          if (combo > maxCombo) maxCombo = combo;
          const basePts = kind === 'PERFECT' ? 300 : kind === 'GREAT' ? 200 : 100;
          const comboBonus = Math.min(200, combo * 5);
          score += Math.round((basePts + comboBonus) * fever * scoreMult);
          hp = Math.min(100, hp + (kind === 'PERFECT' ? 2.5 : 1.2));

          const colors = { PERFECT: '#38bdf8', GREAT: '#34d399', GOOD: '#fbbf24' };
          judgementPopup = { text: kind, color: colors[kind], ttl: 0.55, scale: 1.25 };
          Arcade.Audio.playHit(kind, lane);
          spawnHitParticles(lane, LANE_COLORS[lane]);
        }

        updateHud();

        if (hp <= 0 && !over) finishSong(false);
      }

      function triggerLane(lane) {
        if (over || paused) return;
        if (!started) { startTrack(); return; }
        laneFlash[lane] = 1;
        lanePressed[lane] = true;
        if (laneBtns[lane]) laneBtns[lane].classList.add('pressed');

        // Scan only from active noteCursor forward!
        let bestNote = null;
        const maxWin = 0.2 * judgeScale;
        let bestDiff = maxWin;
        const notes = chart.notes;
        for (let i = noteCursor; i < notes.length; i++) {
          const n = notes[i];
          if (n.time - songTime > maxWin + 0.03) break;
          if (n.hit || n.missed || n.lane !== lane) continue;
          const diff = Math.abs(n.time - songTime);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestNote = n;
          }
        }

        if (!bestNote) return;

        bestNote.hit = true;
        if (bestDiff <= 0.068 * judgeScale) registerJudgement('PERFECT', lane);
        else if (bestDiff <= 0.128 * judgeScale) registerJudgement('GREAT', lane);
        else registerJudgement('GOOD', lane);
      }

      function releaseLane(lane) {
        lanePressed[lane] = false;
        if (laneBtns[lane]) laneBtns[lane].classList.remove('pressed');
      }

      function finishSong(completed) {
        over = true;
        const acc = computeAccuracy();
        const grade = computeGrade(acc);
        if (completed) Arcade.Audio.playWin();
        else Arcade.Audio.playGameOver();

        hud.onGameOver({
          score: score,
          won: completed,
          title: completed ? 'TRACK CLEAR! [' + grade + ']' : 'TRACK FAILED',
          subtitle: currentTrack().name + ' (' + currentTrack().difficulty + ')',
          meta: { maxCombo: maxCombo, accuracy: acc, completed: completed },
          stats: [
            { label: '정확도', value: acc + '%' },
            { label: '최대 콤보', value: maxCombo },
            { label: 'PERFECT', value: counts.PERFECT },
            { label: 'MISS', value: counts.MISS }
          ]
        });
      }

      function update(dt) {
        for (let i = 0; i < LANES; i++) {
          if (laneFlash[i] > 0) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 4.5);
        }
        if (judgementPopup.ttl > 0) {
          judgementPopup.ttl = Math.max(0, judgementPopup.ttl - dt);
          judgementPopup.scale += (1 - judgementPopup.scale) * Math.min(1, dt * 16);
        }

        if (!started || paused || over) return;

        songTime += dt;

        // O(1) cursor-based audio event triggering
        const ac = Arcade.Audio.getContext();
        const nowAc = ac ? ac.currentTime : 0;
        const evs = chart.musicEvents;
        while (musicCursor < evs.length && evs[musicCursor].time <= songTime) {
          const ev = evs[musicCursor++];
          for (let d = 0; d < ev.drums.length; d++) {
            const dk = ev.drums[d];
            Arcade.Audio.playDrumAt(dk, nowAc, dk === 'kick' ? 0.72 : 0.45);
          }
          if (ev.bass && NOTE_FREQ[ev.bass]) {
            Arcade.Audio.playNoteAt(NOTE_FREQ[ev.bass], chart.stepSec * 1.8, 'sawtooth', 0.22, nowAc);
          }
          if (ev.melody && NOTE_FREQ[ev.melody]) {
            Arcade.Audio.playNoteAt(NOTE_FREQ[ev.melody], chart.stepSec * 1.4, 'triangle', 0.34, nowAc);
          }
        }

        // Advance noteCursor & mark missed notes in O(passed)
        const notes = chart.notes;
        while (noteCursor < notes.length) {
          const n = notes[noteCursor];
          if (n.hit || n.missed) {
            noteCursor++;
            continue;
          }
          if (songTime - n.time > 0.195 * judgeScale) {
            n.missed = true;
            noteCursor++;
            registerJudgement('MISS', n.lane);
            if (over) return;
          } else {
            break;
          }
        }

        if (songTime >= chart.duration) finishSong(true);
      }

      function draw(dt) {
        ctx.fillStyle = '#060814';
        ctx.fillRect(0, 0, W, H);

        const isFever = combo >= 20;

        ctx.fillStyle = isFever ? 'rgba(30, 18, 56, 0.94)' : 'rgba(13, 18, 36, 0.96)';
        ctx.fillRect(BOARD_X, 0, LANES * LANE_W, H);

        ctx.fillStyle = isFever ? '#c084fc' : 'rgba(168, 85, 247, 0.45)';
        ctx.fillRect(BOARD_X - 3, 0, 3, H);
        ctx.fillRect(BOARD_X + LANES * LANE_W, 0, 3, H);

        // Cached lane flash gradients & lane dividers
        for (let l = 0; l < LANES; l++) {
          const lx = BOARD_X + l * LANE_W;
          if (laneFlash[l] > 0 || lanePressed[l]) {
            ctx.globalAlpha = Math.max(laneFlash[l] * 0.28, lanePressed[l] ? 0.18 : 0);
            ctx.fillStyle = laneGrads[l];
            ctx.fillRect(lx, HIT_Y - 220, LANE_W, 260);
            ctx.globalAlpha = 1;
          }
          if (l > 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lx, 0); ctx.lineTo(lx, H);
            ctx.stroke();
          }
        }

        // Scrolling beat guide lines
        if (chart) {
          const beatSec = chart.stepSec * 2;
          const firstBeat = Math.max(0, Math.floor((songTime - 0.2) / beatSec));
          const lastBeat = Math.ceil((songTime + approachTime) / beatSec);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let b = firstBeat; b <= lastBeat; b++) {
            const y = HIT_Y - ((b * beatSec - songTime) / approachTime) * HIT_Y;
            if (y >= 0 && y <= H) {
              ctx.moveTo(BOARD_X, y);
              ctx.lineTo(BOARD_X + LANES * LANE_W, y);
            }
          }
          ctx.stroke();
        }

        // Judgement line & receptors (zero shadowBlur)
        ctx.strokeStyle = isFever ? '#e879f9' : 'rgba(248, 250, 252, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(BOARD_X, HIT_Y);
        ctx.lineTo(BOARD_X + LANES * LANE_W, HIT_Y);
        ctx.stroke();

        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let l = 0; l < LANES; l++) {
          const lx = BOARD_X + l * LANE_W;
          const active = lanePressed[l] || laneFlash[l] > 0.35;
          if (active) {
            GFX.drawGlowBar(ctx, lx + 9, HIT_Y - 11, LANE_W - 18, 22, LANE_COLORS[l], 7);
          } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.strokeStyle = LANE_COLORS[l];
            ctx.lineWidth = 2;
            GFX.roundRect(ctx, lx + 9, HIT_Y - 11, LANE_W - 18, 22, 7);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = active ? '#050814' : '#cbd5e1';
          ctx.fillText(LANE_KEYS[l], lx + LANE_W * 0.5, HIT_Y + 4);
        }

        // Falling Notes — scan ONLY from noteCursor until offscreen top!
        if (chart) {
          const notes = chart.notes;
          for (let i = noteCursor; i < notes.length; i++) {
            const n = notes[i];
            const dtNote = n.time - songTime;
            if (dtNote > approachTime + 0.08) break;
            if (n.hit || n.missed || dtNote < -0.22) continue;

            const y = HIT_Y - (dtNote / approachTime) * HIT_Y;
            const lx = BOARD_X + n.lane * LANE_W;
            GFX.drawGlowBar(ctx, lx + 10, y - 9, LANE_W - 20, 18, LANE_COLORS[n.lane], 6);
          }
        }

        // Particles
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

        // Song progress bar
        if (chart) {
          const prog = Math.min(1, songTime / chart.duration);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.fillRect(0, 0, W, 4);
          ctx.fillStyle = isFever ? '#e879f9' : '#a855f7';
          ctx.fillRect(0, 0, W * prog, 4);
        }

        // Vertical HP bar
        const hpX = 16;
        const hpY = 90;
        const hpH = 300;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
        GFX.roundRect(ctx, hpX, hpY, 12, hpH, 6);
        ctx.fill();
        const fillH = (hp / 100) * hpH;
        ctx.fillStyle = hp > 35 ? '#34d399' : '#fb7185';
        GFX.roundRect(ctx, hpX, hpY + hpH - fillH, 12, fillH, 6);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HP', hpX + 6, hpY - 8);

        if (started && !over) {
          if (combo >= 2) {
            ctx.textAlign = 'center';
            ctx.fillStyle = isFever ? '#f0abfc' : '#f8fafc';
            ctx.font = '900 40px "JetBrains Mono", monospace';
            ctx.globalAlpha = 0.9;
            ctx.fillText(String(combo), W / 2, 168);
            ctx.font = '800 11px "JetBrains Mono", monospace';
            ctx.fillStyle = isFever ? '#fbbf24' : '#94a3b8';
            ctx.fillText(isFever ? 'FEVER COMBO x2' : 'COMBO', W / 2, 186);
            ctx.globalAlpha = 1;
          }

          if (judgementPopup.ttl > 0) {
            ctx.save();
            ctx.translate(W / 2, 232);
            ctx.scale(judgementPopup.scale, judgementPopup.scale);
            ctx.globalAlpha = Math.min(1, judgementPopup.ttl * 2.5);
            ctx.font = '900 24px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = judgementPopup.color;
            ctx.fillText(judgementPopup.text, 0, 0);
            ctx.restore();
          }

          if (chart && songTime < chart.leadInTime) {
            const beatsLeft = Math.ceil((chart.leadInTime - songTime) / (chart.stepSec * 2));
            ctx.fillStyle = '#f8fafc';
            ctx.font = '900 44px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(beatsLeft > 0 ? String(beatsLeft) : 'GO!', W / 2, 250);
          }
        }

        if (!started && !over) {
          ctx.fillStyle = 'rgba(6, 8, 20, 0.78)';
          ctx.fillRect(BOARD_X + 12, 180, LANES * LANE_W - 24, 126);
          ctx.strokeStyle = 'rgba(168, 85, 247, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(BOARD_X + 12, 180, LANES * LANE_W - 24, 126);

          ctx.textAlign = 'center';
          ctx.fillStyle = '#c084fc';
          ctx.font = '800 12px "JetBrains Mono", monospace';
          ctx.fillText(currentTrack().difficulty + ' · ' + currentTrack().bpm + ' BPM', W / 2, 210);

          ctx.fillStyle = '#f8fafc';
          ctx.font = '900 22px sans-serif';
          ctx.fillText(currentTrack().name, W / 2, 242);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '600 13px sans-serif';
          ctx.fillText('클릭 또는 SPACE 키로 비트 시작!', W / 2, 278);
        }
      }

      function loop(ts) {
        if (destroyed) return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        update(dt);
        draw(dt);
        rafId = requestAnimationFrame(loop);
      }

      function mapCodeToLane(code) {
        if (code === 'KeyD' || code === 'ArrowLeft') return 0;
        if (code === 'KeyF' || code === 'ArrowDown') return 1;
        if (code === 'KeyJ' || code === 'ArrowUp') return 2;
        if (code === 'KeyK' || code === 'ArrowRight') return 3;
        return -1;
      }

      function onKeyDown(e) {
        if (over) return;
        if (e.code === 'Space' && !started) { e.preventDefault(); startTrack(); return; }
        if (e.repeat) return;
        const lane = mapCodeToLane(e.code);
        if (lane >= 0) { e.preventDefault(); triggerLane(lane); }
      }

      function onKeyUp(e) {
        const lane = mapCodeToLane(e.code);
        if (lane >= 0) releaseLane(lane);
      }

      function onStageClick(e) {
        const trackBtn = e.target.closest('[data-track]');
        if (trackBtn) {
          selectedTrackIdx = Number(trackBtn.dataset.track) || 0;
          stageEl.querySelectorAll('[data-track]').forEach(function (b) {
            b.classList.toggle('active', b === trackBtn);
          });
          Arcade.Audio.playClick();
          resetTrack();
        }
      }

      function onCanvasDown(e) {
        if (!started && !over) { startTrack(); return; }
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * W;
        const lane = Math.floor((x - BOARD_X) / LANE_W);
        if (lane >= 0 && lane < LANES) triggerLane(lane);
      }

      function onCanvasUp() {
        for (let i = 0; i < LANES; i++) releaseLane(i);
      }

      const btnHandlers = [];
      laneBtns.forEach(function (btn) {
        const lane = Number(btn.dataset.lane);
        const down = function (ev) { ev.preventDefault(); triggerLane(lane); };
        const up = function () { releaseLane(lane); };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointerleave', up);
        btnHandlers.push({ btn: btn, down: down, up: up });
      });

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      stageEl.addEventListener('click', onStageClick);
      canvas.addEventListener('pointerdown', onCanvasDown);
      window.addEventListener('pointerup', onCanvasUp);

      resetTrack();
      rafId = requestAnimationFrame(loop);

      return {
        restart: function () { resetTrack(); },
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
          stageEl.removeEventListener('click', onStageClick);
          canvas.removeEventListener('pointerdown', onCanvasDown);
          window.removeEventListener('pointerup', onCanvasUp);
          btnHandlers.forEach(function (h) {
            h.btn.removeEventListener('pointerdown', h.down);
            h.btn.removeEventListener('pointerup', h.up);
            h.btn.removeEventListener('pointerleave', h.up);
          });
        }
      };
    }
  };
})();
