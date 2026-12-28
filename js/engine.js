(function () {
  window.Arcade = window.Arcade || {};

  // Shared high-performance canvas & pooling utilities.
  // Eliminates expensive per-frame ctx.shadowBlur calls and static background redraws.
  const dotCache = new Map();
  const rectCache = new Map();
  const MAX_CACHE = 180;

  function makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function setupHiDPICanvas(canvas, logicalW, logicalH, cssMaxWidth) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    canvas.style.setProperty('--canvas-ratio', String(logicalW / logicalH));
    canvas.style.setProperty('--canvas-max-w', cssMaxWidth || (logicalW + 'px'));
    if (cssMaxWidth) {
      canvas.style.width = cssMaxWidth;
      canvas.style.height = 'auto';
    }
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // Pre-rendered radial glow dot sprite (zero shadowBlur during game loop!)
  function getGlowDot(color, radius, withCore) {
    const r = Math.max(2, Math.round(radius * 2) / 2);
    const key = color + '|' + r + '|' + (withCore ? '1' : '0');
    let entry = dotCache.get(key);
    if (entry) return entry;

    if (dotCache.size >= MAX_CACHE) {
      const firstKey = dotCache.keys().next().value;
      dotCache.delete(firstKey);
    }

    const pad = Math.ceil(r * 1.4 + 4);
    const size = (r + pad) * 2;
    const half = size / 2;
    const off = makeOffscreen(size, size);
    const octx = off.getContext('2d');

    // Soft outer halo using radial gradient (10x faster than shadowBlur)
    const grad = octx.createRadialGradient(half, half, r * 0.35, half, half, r + pad);
    grad.addColorStop(0, color);
    grad.addColorStop(0.45, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    octx.globalAlpha = 0.55;
    octx.fillStyle = grad;
    octx.beginPath();
    octx.arc(half, half, r + pad, 0, Math.PI * 2);
    octx.fill();

    // Crisp solid body
    octx.globalAlpha = 1;
    octx.fillStyle = color;
    octx.beginPath();
    octx.arc(half, half, r, 0, Math.PI * 2);
    octx.fill();

    if (withCore) {
      octx.fillStyle = '#ffffff';
      octx.beginPath();
      octx.arc(half, half, r * 0.42, 0, Math.PI * 2);
      octx.fill();
    }

    entry = { canvas: off, half: half };
    dotCache.set(key, entry);
    return entry;
  }

  // Pre-rendered glowing rounded bar sprite (great for rhythm notes, lasers, paddles)
  function getGlowBar(color, w, h, radius) {
    const key = color + '|' + w + 'x' + h + '|' + (radius || 4);
    let entry = rectCache.get(key);
    if (entry) return entry;

    if (rectCache.size >= MAX_CACHE) {
      const firstKey = rectCache.keys().next().value;
      rectCache.delete(firstKey);
    }

    const pad = 10;
    const off = makeOffscreen(w + pad * 2, h + pad * 2);
    const octx = off.getContext('2d');
    const r = radius || 6;

    // Layered soft neon aura baked once onto offscreen sprite (zero shadowBlur!)
    octx.fillStyle = color;
    octx.globalAlpha = 0.14;
    drawRoundRectPath(octx, pad - 6, pad - 5, w + 12, h + 10, r + 5);
    octx.fill();
    octx.globalAlpha = 0.28;
    drawRoundRectPath(octx, pad - 3, pad - 2.5, w + 6, h + 5, r + 2.5);
    octx.fill();

    octx.globalAlpha = 1;
    drawRoundRectPath(octx, pad, pad, w, h, r);
    octx.fill();

    octx.fillStyle = 'rgba(255,255,255,0.55)';
    octx.fillRect(pad + 6, pad + 3, Math.max(2, w - 12), Math.max(2, Math.floor(h * 0.24)));

    entry = { canvas: off, pad: pad };
    rectCache.set(key, entry);
    return entry;
  }

  function drawRoundRectPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  // Fast O(1) swap-and-pop removal for unordered arrays (particles, bullets, etc.)
  function swapRemove(arr, index) {
    const last = arr.length - 1;
    if (index !== last) {
      arr[index] = arr[last];
    }
    arr.pop();
  }

  // Bake static background layer once onto an offscreen canvas (opaque)
  function createLayer(w, h, drawFn) {
    const off = makeOffscreen(w, h);
    const octx = off.getContext('2d', { alpha: false });
    drawFn(octx, w, h);
    return off;
  }

  // Bake reusable transparent sprite / layer once onto an offscreen canvas
  function createSprite(w, h, drawFn) {
    const off = makeOffscreen(w, h);
    const octx = off.getContext('2d');
    drawFn(octx, w, h);
    return off;
  }

  window.Arcade.GFX = {
    setupCanvas: setupHiDPICanvas,
    createLayer: createLayer,
    createSprite: createSprite,
    roundRect: drawRoundRectPath,
    swapRemove: swapRemove,
    drawGlowDot: function (ctx, x, y, color, radius, withCore) {
      const sprite = getGlowDot(color, radius, withCore);
      ctx.drawImage(sprite.canvas, x - sprite.half, y - sprite.half);
    },
    drawGlowBar: function (ctx, x, y, w, h, color, radius) {
      const sprite = getGlowBar(color, w, h, radius);
      ctx.drawImage(sprite.canvas, x - sprite.pad, y - sprite.pad);
    },
    clearCaches: function () {
      dotCache.clear();
      rectCache.clear();
    }
  };
})();
