// 精准倒水核心规则、10 关调饮配置、液面物理与 Canvas 2D 绘制（Feed 与详情页共用）
// 仅使用标准 source-over 混合模式，不逐帧创建离屏画布，严格遵循抖音小站容器规范。
import { drawFittedText } from './safe-layout.js';

export const LEVELS = [
  { id: 1, name: '冰镇苏打水', target: 0.72, tol: 0.06, speed: 0.36, mode: 'steady', colorTop: '#56e8ff', colorBot: '#1572d6', foam: '#dff9ff', bgA: '#081629', bgB: '#102b4c' },
  { id: 2, name: '焦糖冰美式', target: 0.78, tol: 0.05, speed: 0.42, mode: 'accel', colorTop: '#d48642', colorBot: '#4d230e', foam: '#f5d9b8', bgA: '#170f0c', bgB: '#2d1c15' },
  { id: 3, name: '宇治抹茶拿铁', target: 0.68, tol: 0.045, speed: 0.45, mode: 'steady', colorTop: '#7be06b', colorBot: '#216e39', foam: '#e6f9df', bgA: '#0a1c14', bgB: '#163828' },
  { id: 4, name: '暴打柠檬茶', target: 0.82, tol: 0.04, speed: 0.48, mode: 'pulse', colorTop: '#ffe45e', colorBot: '#d48b11', foam: '#fff8cf', bgA: '#1b1608', bgB: '#33290e' },
  { id: 5, name: '玫瑰起泡香槟', target: 0.75, tol: 0.036, speed: 0.50, mode: 'pulse', colorTop: '#ff8bb5', colorBot: '#b5285b', foam: '#ffe3ee', bgA: '#1f0c18', bgB: '#3b152d' },
  { id: 6, name: '黑糖波霸厚乳', target: 0.85, tol: 0.032, speed: 0.52, mode: 'accel', colorTop: '#e6a86a', colorBot: '#5c3114', foam: '#fff0dc', bgA: '#18100b', bgB: '#312015' },
  { id: 7, name: '血橙日落特调', target: 0.64, tol: 0.030, speed: 0.58, mode: 'steady', colorTop: '#ff7d47', colorBot: '#b82525', foam: '#ffe2d1', bgA: '#1e0d0c', bgB: '#3b1815' },
  { id: 8, name: '午夜蓝柑莫吉托', target: 0.88, tol: 0.026, speed: 0.55, mode: 'pulse', colorTop: '#3be4ff', colorBot: '#1b3bb8', foam: '#d6f8ff', bgA: '#081129', bgB: '#122452' },
  { id: 9, name: '熔岩黑巧脏脏杯', target: 0.79, tol: 0.022, speed: 0.60, mode: 'wave', colorTop: '#c46c49', colorBot: '#331510', foam: '#f2d3c2', bgA: '#160c0a', bgB: '#2e1612' },
  { id: 10, name: '极光星尘终极杯', target: 0.91, tol: 0.018, speed: 0.62, mode: 'wave', colorTop: '#b77dff', colorBot: '#29d9b4', foam: '#f1e6ff', bgA: '#0e0b24', bgB: '#1e1747' },
];

export const FEED_DRINKS = [LEVELS[0], LEVELS[1], LEVELS[2], LEVELS[4]];

export const game = {
  // Feed 速玩状态
  feedDrinkIdx: 0,
  feedPhase: 'pouring', // 'pouring' | 'stopped'
  feedLevel: 0.08,
  feedElapsed: 0,
  feedResult: null,
  feedStreak: 0,

  // 详情页 10 关闯关状态
  detailLevelIdx: 0,
  detailPhase: 'pouring', // 'pouring' | 'stopped' | 'summary'
  detailFill: 0.05,
  detailElapsed: 0,
  detailResult: null,
  detailErrors: [], // 每关误差百分比
  detailSCount: 0,

  // 视觉波纹与水花粒子（固定上限防内存增长）
  time: 0,
  waveAmp: 0,
  wavePhase: 0,
  drops: [],
  bubbles: Array.from({ length: 18 }, (_, i) => ({
    rx: ((i * 73 + 17) % 86) / 100 + 0.07,
    ry: ((i * 41 + 11) % 90) / 100,
    r: 3 + (i % 4) * 2.2,
    vy: 0.14 + (i % 5) * 0.05,
  })),

  // 云存档持久化数据
  archive: {
    bestLevel: 1,
    bestError: null, // 历史最小误差百分比（如 0.12）
    perfectCount: 0,
    clearedRuns: 0,
  },
};

export function currentFeedDrink() {
  return FEED_DRINKS[game.feedDrinkIdx % FEED_DRINKS.length];
}

export function currentDetailDrink() {
  return LEVELS[Math.min(LEVELS.length - 1, Math.max(0, game.detailLevelIdx))];
}

function calcFlowRate(drink, level, elapsed) {
  if (drink.mode === 'accel') {
    return drink.speed * (0.72 + level * 0.85);
  }
  if (drink.mode === 'pulse') {
    return drink.speed * (0.85 + 0.42 * Math.sin(elapsed * 5.2));
  }
  if (drink.mode === 'wave') {
    return drink.speed * (0.9 + 0.5 * Math.sin(elapsed * 6.4 + level * 4));
  }
  return drink.speed;
}

export function evaluatePour(level, drink) {
  if (level >= 0.995) {
    return {
      overflow: true,
      passed: false,
      grade: '溢',
      errPct: Number(((level - drink.target) * 100).toFixed(2)),
      beatPct: 12,
      headline: '洒出来了！手慢半拍',
      subline: '满杯溢出，差一点就稳住',
      accent: '#ff5268',
    };
  }
  const diff = Math.abs(level - drink.target);
  const errPct = Number((diff * 100).toFixed(2));
  const beatPct = Math.max(15, Math.min(99, Math.round(99 - errPct * 4.6)));

  if (diff <= Math.min(0.014, drink.tol * 0.45)) {
    return {
      overflow: false,
      passed: true,
      grade: 'S',
      errPct,
      beatPct: Math.max(94, beatPct),
      headline: `微米级神手！误差 ${errPct.toFixed(2)}%`,
      subline: `超过 ${Math.max(94, beatPct)}% 的玩家，强迫症极度舒适`,
      accent: '#3be8b0',
    };
  }
  if (diff <= drink.tol) {
    return {
      overflow: false,
      passed: true,
      grade: 'A',
      errPct,
      beatPct,
      headline: `稳稳过关！误差 ${errPct.toFixed(2)}%`,
      subline: level < drink.target ? `离红线只差一点点（击败 ${beatPct}%）` : `刚刚踩稳红线（击败 ${beatPct}%）`,
      accent: '#59b8ff',
    };
  }
  if (diff <= drink.tol * 1.8) {
    return {
      overflow: false,
      passed: false,
      grade: 'B',
      errPct,
      beatPct,
      headline: level < drink.target ? `差一点点！少倒了 ${errPct.toFixed(1)}%` : `手抖过头！多倒了 ${errPct.toFixed(1)}%`,
      subline: `目标误差需在 ±${(drink.tol * 100).toFixed(1)}% 内`,
      accent: '#ffb74d',
    };
  }
  return {
    overflow: false,
    passed: false,
    grade: 'C',
    errPct,
    beatPct,
    headline: level < drink.target ? `太早松手啦！还差 ${errPct.toFixed(1)}%` : `倒猛了！超出 ${errPct.toFixed(1)}%`,
    subline: '盯住发光红线，预判提前 0.1 秒点击',
    accent: '#ff6e7f',
  };
}

export function stepFeedPour(dt) {
  if (game.feedPhase !== 'pouring') return;
  const drink = currentFeedDrink();
  game.feedElapsed += dt;
  const rate = calcFlowRate(drink, game.feedLevel, game.feedElapsed);
  game.feedLevel += rate * dt;
  game.waveAmp = Math.min(10, game.waveAmp + dt * 18);
  // Feed 未点击时满杯自动重置循环，保证路人随时点屏都能接住水流
  if (game.feedLevel >= 1.02) {
    game.feedLevel = 0.06;
    game.feedElapsed = 0;
  }
}

export function stopFeedPour(cloud) {
  if (game.feedPhase !== 'pouring') return null;
  const drink = currentFeedDrink();
  game.feedPhase = 'stopped';
  const res = evaluatePour(game.feedLevel, drink);
  game.feedResult = res;
  game.waveAmp = 18;
  if (res.passed) {
    game.feedStreak += 1;
    recordArchiveMetric(1, res, cloud);
  } else {
    game.feedStreak = 0;
  }
  return res;
}

export function nextFeedDrink() {
  game.feedDrinkIdx = (game.feedDrinkIdx + 1) % FEED_DRINKS.length;
  game.feedPhase = 'pouring';
  game.feedLevel = 0.08;
  game.feedElapsed = 0;
  game.feedResult = null;
  game.waveAmp = 6;
}

export function startDetailLevel(idx) {
  game.detailLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
  game.detailPhase = 'pouring';
  game.detailFill = 0.05;
  game.detailElapsed = 0;
  game.detailResult = null;
  game.waveAmp = 6;
}

export function restartDetailCampaign() {
  game.detailErrors = [];
  game.detailSCount = 0;
  startDetailLevel(0);
}

export function stepDetailPour(dt, cloud) {
  if (game.detailPhase !== 'pouring') return;
  const drink = currentDetailDrink();
  game.detailElapsed += dt;
  const rate = calcFlowRate(drink, game.detailFill, game.detailElapsed);
  game.detailFill += rate * dt;
  game.waveAmp = Math.min(11, game.waveAmp + dt * 20);
  if (game.detailFill >= 1.0) {
    game.detailFill = 1.0;
    stopDetailPour(cloud);
  }
}

export function stopDetailPour(cloud) {
  if (game.detailPhase !== 'pouring') return null;
  const drink = currentDetailDrink();
  game.detailPhase = 'stopped';
  const res = evaluatePour(game.detailFill, drink);
  game.detailResult = res;
  game.waveAmp = 20;
  if (res.passed) {
    game.detailErrors[game.detailLevelIdx] = res.errPct;
    if (res.grade === 'S') game.detailSCount += 1;
    recordArchiveMetric(game.detailLevelIdx + 1, res, cloud);
  }
  return res;
}

export function advanceDetailAfterWin(cloud) {
  if (game.detailLevelIdx + 1 < LEVELS.length) {
    startDetailLevel(game.detailLevelIdx + 1);
  } else {
    game.detailPhase = 'summary';
    game.archive.clearedRuns += 1;
    game.archive.bestLevel = LEVELS.length;
    if (cloud) cloud.changed();
  }
}

function recordArchiveMetric(levelNum, res, cloud) {
  let dirty = false;
  if (levelNum > (game.archive.bestLevel || 1)) {
    game.archive.bestLevel = levelNum;
    dirty = true;
  }
  if (!res.overflow && (game.archive.bestError === null || res.errPct < game.archive.bestError)) {
    game.archive.bestError = res.errPct;
    dirty = true;
  }
  if (res.grade === 'S') {
    game.archive.perfectCount = (game.archive.perfectCount || 0) + 1;
    dirty = true;
  }
  if (dirty && cloud) cloud.changed();
}

export function getArchiveSnapshot() {
  return {
    v: 1,
    bestLevel: game.archive.bestLevel,
    bestError: game.archive.bestError,
    perfectCount: game.archive.perfectCount,
    clearedRuns: game.archive.clearedRuns,
  };
}

export function mergeArchiveRestore(parsed) {
  if (!parsed || typeof parsed !== 'object') return;
  if (Number.isFinite(parsed.bestLevel)) {
    game.archive.bestLevel = Math.max(game.archive.bestLevel || 1, Math.min(LEVELS.length, Math.floor(parsed.bestLevel)));
  }
  if (Number.isFinite(parsed.bestError) && parsed.bestError >= 0) {
    game.archive.bestError = game.archive.bestError === null
      ? parsed.bestError
      : Math.min(game.archive.bestError, parsed.bestError);
  }
  if (Number.isFinite(parsed.perfectCount)) {
    game.archive.perfectCount = Math.max(game.archive.perfectCount || 0, Math.floor(parsed.perfectCount));
  }
  if (Number.isFinite(parsed.clearedRuns)) {
    game.archive.clearedRuns = Math.max(game.archive.clearedRuns || 0, Math.floor(parsed.clearedRuns));
  }
}

const MAX_DROPS = 34;

export function spawnSplash(x, y, color) {
  for (let i = 0; i < 14; i++) {
    if (game.drops.length >= MAX_DROPS) game.drops.shift();
    const angle = -Math.PI * (0.12 + Math.random() * 0.76);
    const speed = 130 + Math.random() * 240;
    game.drops.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 4 + Math.random() * 6,
      life: 0,
      maxLife: 0.5 + Math.random() * 0.25,
      color: color || '#56e8ff',
    });
  }
}

export function stepCommonVisuals(dt) {
  game.time += dt;
  game.wavePhase += dt * 7.2;
  game.waveAmp = Math.max(2.2, game.waveAmp * (1 - dt * 2.4));

  for (const b of game.bubbles) {
    b.ry -= b.vy * dt;
    if (b.ry < 0.04) b.ry = 0.96;
  }

  for (let i = game.drops.length - 1; i >= 0; i--) {
    const d = game.drops[i];
    d.life += dt;
    d.vy += 580 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.life >= d.maxLife) game.drops.splice(i, 1);
  }
}

// ---------- 绘制函数 ----------

export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function hitRect(p, r) {
  return Boolean(p && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
}

export function hexToRgba(hex, alpha) {
  const clean = String(hex || '#56e8ff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`;
}

export function drawBackdrop(ctx, canvas, drink) {
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const g = ctx.createLinearGradient(0, 0, cw * 0.25, ch);
  g.addColorStop(0, drink.bgA);
  g.addColorStop(0.55, drink.bgB);
  g.addColorStop(1, '#070b14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);

  const glow = ctx.createRadialGradient(cw * 0.5, ch * 0.48, 0, cw * 0.5, ch * 0.48, Math.max(cw, ch) * 0.45);
  glow.addColorStop(0, hexToRgba(drink.colorTop, 0.22));
  glow.addColorStop(0.6, hexToRgba(drink.colorBot, 0.08));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cw, ch);
}

export function drawPill(ctx, font, text, cx, cy, h, accent) {
  ctx.font = `600 24px ${font}`;
  const tw = ctx.measureText(text).width;
  const w = Math.max(130, tw + 48);
  const x = cx - w / 2;
  const y = cy - h / 2;
  roundedRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = hexToRgba(accent, 0.22);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = hexToRgba(accent, 0.55);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
}

export function drawActionButton(ctx, font, label, rect, accent, pressed, ghost = false) {
  const pad = pressed ? 4 : 0;
  const x = rect.x + pad;
  const y = rect.y + pad;
  const w = rect.w - pad * 2;
  const h = rect.h - pad * 2;

  ctx.save();
  roundedRect(ctx, x, y, w, h, h / 2);
  if (ghost) {
    ctx.fillStyle = pressed ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, accent || '#fe2c55');
    grad.addColorStop(1, '#ff5c8a');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.stroke();
  }

  drawFittedText(ctx, font, label, x + w / 2, y + h / 2 + 1, w - 36, h - 18, {
    maxSize: ghost ? 29 : 34,
    minSize: 22,
    weight: ghost ? '600' : '800',
    color: '#ffffff',
  });
  ctx.restore();
}

// 绘制透明渐变高脚/直筒玻璃杯、水柱、发光目标线与实时液面
export function drawPourStage(ctx, font, cx, cupTop, cupW, cupH, level, drink, isPouring) {
  const topHalf = cupW / 2;
  const botHalf = cupW * 0.42;
  const cupBottom = cupTop + cupH;
  const nozzleY = cupTop - 64;

  // 1. 顶部水龙头/滴管
  ctx.save();
  roundedRect(ctx, cx - 22, nozzleY - 26, 44, 30, 10);
  ctx.fillStyle = 'rgba(220, 232, 255, 0.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. 下落水柱（仅倒水中显示）
  const liquidSurfaceY = cupBottom - Math.max(0, Math.min(1, level)) * (cupH - 18) - 8;
  if (isPouring) {
    const streamW = 14 + Math.sin(game.time * 24) * 2.2;
    const sg = ctx.createLinearGradient(cx, nozzleY, cx, liquidSurfaceY);
    sg.addColorStop(0, drink.foam);
    sg.addColorStop(0.35, drink.colorTop);
    sg.addColorStop(1, drink.colorBot);
    ctx.fillStyle = sg;
    roundedRect(ctx, cx - streamW / 2, nozzleY + 2, streamW, Math.max(12, liquidSurfaceY - nozzleY), streamW / 2);
    ctx.fill();
  }

  // 3. 玻璃杯裁切区域内的液体
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - topHalf + 6, cupTop + 4);
  ctx.lineTo(cx + topHalf - 6, cupTop + 4);
  ctx.lineTo(cx + botHalf - 6, cupBottom - 8);
  ctx.quadraticCurveTo(cx + botHalf - 8, cupBottom, cx + botHalf - 24, cupBottom);
  ctx.lineTo(cx - botHalf + 24, cupBottom);
  ctx.quadraticCurveTo(cx - botHalf + 8, cupBottom, cx - botHalf + 6, cupBottom - 8);
  ctx.closePath();

  // 杯内微弱玻璃底色（直接填杯形路径）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.fill();
  const halfAt = (y) => {
    const u = Math.max(0, Math.min(1, (y - cupTop) / Math.max(1, cupH)));
    return (topHalf - 6) + ((botHalf - 6) - (topHalf - 6)) * u;
  };

  // 液体主体 + 波浪顶边
  const clamped = Math.max(0, Math.min(1, level));
  if (clamped > 0.005) {
    const lg = ctx.createLinearGradient(cx, liquidSurfaceY, cx, cupBottom);
    lg.addColorStop(0, drink.colorTop);
    lg.addColorStop(1, drink.colorBot);
    ctx.fillStyle = lg;

    const surfHalf = halfAt(liquidSurfaceY);
    ctx.beginPath();
    ctx.moveTo(cx - (botHalf - 8), cupBottom - 2);
    ctx.lineTo(cx - surfHalf, liquidSurfaceY);
    const segs = 18;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const wx = cx - surfHalf + u * surfHalf * 2;
      const wy = liquidSurfaceY + Math.sin(u * Math.PI * 2.4 + game.wavePhase) * game.waveAmp;
      ctx.lineTo(wx, wy);
    }
    ctx.lineTo(cx + (botHalf - 8), cupBottom - 2);
    ctx.closePath();
    ctx.fill();

    // 表面泡沫亮线
    ctx.strokeStyle = drink.foam;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const wx = cx - surfHalf + u * surfHalf * 2;
      const wy = liquidSurfaceY + Math.sin(u * Math.PI * 2.4 + game.wavePhase) * game.waveAmp;
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();

    // 气泡上升
    const liqH = cupBottom - liquidSurfaceY;
    for (const b of game.bubbles) {
      const by = liquidSurfaceY + 14 + b.ry * Math.max(10, liqH - 22);
      if (by < cupBottom - 10) {
        const bx = cx - botHalf + 16 + b.rx * (botHalf * 2 - 32);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // 4. 玻璃杯外轮廓与高光
  ctx.beginPath();
  ctx.moveTo(cx - topHalf, cupTop);
  ctx.lineTo(cx - botHalf, cupBottom - 8);
  ctx.quadraticCurveTo(cx - botHalf, cupBottom + 4, cx - botHalf + 22, cupBottom + 4);
  ctx.lineTo(cx + botHalf - 22, cupBottom + 4);
  ctx.quadraticCurveTo(cx + botHalf, cupBottom + 4, cx + botHalf, cupBottom - 8);
  ctx.lineTo(cx + topHalf, cupTop);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 左侧玻璃反光条
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - topHalf + 22, cupTop + 34);
  ctx.lineTo(cx - botHalf + 22, cupBottom - 36);
  ctx.stroke();

  // 5. 目标线 + 容差亮带
  const targetY = cupBottom - drink.target * (cupH - 18) - 8;
  const tolPx = Math.max(6, drink.tol * (cupH - 18));
  ctx.fillStyle = 'rgba(255, 92, 122, 0.22)';
  ctx.fillRect(cx - topHalf - 8, targetY - tolPx, cupW + 16, tolPx * 2);

  ctx.strokeStyle = '#ff4d6d';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(cx - topHalf - 16, targetY);
  ctx.lineTo(cx + topHalf + 16, targetY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 目标百分比标签（放左侧避开 Feed 右侧互动列）
  ctx.font = `700 24px ${font}`;
  ctx.fillStyle = '#ff7a93';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`目标 ${Math.round(drink.target * 100)}%`, cx - topHalf - 20, targetY);

  // 实时水位读数（放杯身内底部居中）
  ctx.font = `800 34px ${font}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.min(100, Math.round(clamped * 100))}%`, cx, cupBottom - 36);

  // 6. 水花粒子
  for (const d of game.drops) {
    const a = Math.max(0, 1 - d.life / d.maxLife);
    ctx.fillStyle = hexToRgba(d.color, a);
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r * a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return { surfaceY: liquidSurfaceY };
}
