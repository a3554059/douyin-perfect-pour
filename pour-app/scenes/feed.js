// Feed 推荐流场景：纯单击停水，一秒上手、零教程、零弹窗，支持直接进 10 关详情挑战
import {
  game,
  currentFeedDrink,
  stepFeedPour,
  stopFeedPour,
  nextFeedDrink,
  spawnSplash,
  drawBackdrop,
  drawPill,
  drawActionButton,
  drawPourStage,
  roundedRect,
  hitRect,
  hexToRgba,
} from '../pour-core.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;
  let pressedKey = null;
  let layout = null;

  function computeLayout() {
    if (!app || !app.box || !app.regions) return null;
    const top = app.box.top;
    const bottom = app.box.bottom;
    const availH = Math.max(660, bottom - top);

    const pillY = top + 30;
    const titleY = top + 90;
    const cupTop = top + 228;
    const cupH = Math.min(410, Math.max(320, Math.round(availH * 0.40)));
    const cupW = Math.min(264, Math.round(cupH * 0.62));
    const cupCx = app.regions.cx;

    const btnStopY = cupTop + cupH + 46;
    const btnStop = app.placeCenteredHitbox({
      width: 460,
      height: 108,
      hardMinWidth: 260,
      preferredY: btnStopY,
      avoidGap: 16,
    });

    const btnDetailY = Math.min(bottom - 94, btnStop.y + btnStop.h + 20);
    const btnDetail = app.placeCenteredHitbox({
      width: 460,
      height: 92,
      hardMinWidth: 260,
      preferredY: btnDetailY,
      avoidGap: 16,
    });

    // 停水后结果卡片
    const resY = cupTop + cupH + 22;
    const resH = 122;
    const resBand = app.centeredBand(resY, resY + resH, 16);
    const resW = Math.min(520, Math.max(320, resBand.width));
    const resRect = { x: resBand.cx - resW / 2, y: resY, w: resW, h: resH };

    const btnNextY = resY + resH + 18;
    const btnNext = app.placeCenteredHitbox({
      width: 480,
      height: 98,
      hardMinWidth: 260,
      preferredY: btnNextY,
      avoidGap: 16,
    });
    const btnAgain = app.placeCenteredHitbox({
      width: 340,
      height: 88,
      hardMinWidth: 220,
      preferredY: Math.min(bottom - 90, btnNext.y + btnNext.h + 14),
      avoidGap: 16,
    });

    return { pillY, titleY, cupTop, cupH, cupW, cupCx, btnStop, btnDetail, resRect, btnNext, btnAgain };
  }

  function resolveTarget(p) {
    if (!layout) return null;
    if (game.feedPhase === 'pouring') {
      if (hitRect(p, layout.btnDetail)) return 'detail';
      if (hitRect(p, layout.btnStop) || app.isPointInteractive(p, 8)) return 'stop';
      return null;
    }
    if (hitRect(p, layout.btnNext)) return 'detail';
    if (hitRect(p, layout.btnAgain)) return 'again';
    return null;
  }

  function trigger(target, p) {
    const drink = currentFeedDrink();
    if (target === 'stop' && game.feedPhase === 'pouring') {
      const res = stopFeedPour(app.cloud);
      app.vibrate();
      spawnSplash(layout.cupCx, layout.cupTop + layout.cupH * (1 - game.feedLevel), res && res.passed ? drink.colorTop : '#ff5268');
      app.invalidate();
      return;
    }
    if (target === 'again') {
      app.vibrate();
      nextFeedDrink();
      app.invalidate();
      return;
    }
    if (target === 'detail') {
      app.vibrate();
      app.enterDetail();
      app.invalidate();
    }
  }

  return {
    mount(hostApp) {
      app = hostApp;
      press = null;
      pressedKey = null;
      layout = computeLayout();
    },
    unmount() {
      app = null;
      press = null;
      pressedKey = null;
      layout = null;
    },
    onLayout() {
      press = null;
      pressedKey = null;
      layout = computeLayout();
    },
    update(dt) {
      stepFeedPour(dt);
    },
    onPointer(type, p, e) {
      if (!app || !layout) return;
      if (type === 'pointerdown') {
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          const target = resolveTarget(p);
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, target };
          pressedKey = target;
          if (pressedKey) app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (type === 'pointerup' && !moved && e.timeStamp - press.time <= TAP_TIME) {
        if (press.target) trigger(press.target, p);
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) {
        const had = pressedKey !== null;
        press = null;
        pressedKey = null;
        if (had) app.invalidate();
      }
    },
    render(ctx) {
      if (!app) return;
      if (!layout) layout = computeLayout();
      const drink = currentFeedDrink();

      drawBackdrop(ctx, app.canvas, drink);
      app.applyDesignTransform(ctx);
      if (!layout) return;

      const font = app.font;
      const headBand = app.centeredBand(layout.pillY - 26, layout.titleY + 34, 16);
      const badgeText = game.feedStreak > 0
        ? `${drink.name} · 连续稳手 ${game.feedStreak} 杯`
        : `${drink.name} · 盯红线点一下停`;

      drawPill(ctx, font, badgeText, headBand.cx, layout.pillY, 44, drink.colorTop);
      app.drawFittedText(ctx, '精准倒水 · 绝不洒出', headBand.cx, layout.titleY, headBand.width, 56, {
        maxSize: 44,
        minSize: 30,
        weight: '800',
        color: '#ffffff',
      });

      drawPourStage(
        ctx,
        font,
        layout.cupCx,
        layout.cupTop,
        layout.cupW,
        layout.cupH,
        game.feedLevel,
        drink,
        game.feedPhase === 'pouring'
      );

      if (game.feedPhase === 'pouring') {
        drawActionButton(ctx, font, '点一下停水！', layout.btnStop, drink.colorTop, pressedKey === 'stop', false);
        drawActionButton(ctx, font, '进入 10 关极限调酒挑战 →', layout.btnDetail, drink.colorTop, pressedKey === 'detail', true);
      } else if (game.feedResult) {
        const r = game.feedResult;
        const rc = layout.resRect;
        roundedRect(ctx, rc.x, rc.y, rc.w, rc.h, 26);
        ctx.fillStyle = 'rgba(255,255,255,0.095)';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = hexToRgba(r.accent, 0.72);
        ctx.stroke();

        app.drawFittedText(ctx, r.headline, rc.x + rc.w / 2, rc.y + 42, rc.w - 36, 46, {
          maxSize: 34,
          minSize: 24,
          weight: '800',
          color: r.accent,
        });
        app.drawFittedText(ctx, r.subline, rc.x + rc.w / 2, rc.y + 88, rc.w - 36, 38, {
          maxSize: 24,
          minSize: 20,
          weight: '500',
          color: 'rgba(255,255,255,0.86)',
        });

        drawActionButton(ctx, font, '挑战 10 关极限调酒 →', layout.btnNext, r.accent, pressedKey === 'detail', false);
        drawActionButton(ctx, font, '换一杯再倒', layout.btnAgain, drink.colorTop, pressedKey === 'again', true);
      }
    },
  };
}
