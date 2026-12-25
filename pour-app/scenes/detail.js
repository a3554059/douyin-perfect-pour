// 详情页场景：10 关递增调饮挑战 + 毫秒级停水判定 + 云存档最高精度记录 + 通关段位证书
import {
  LEVELS,
  game,
  currentDetailDrink,
  startDetailLevel,
  restartDetailCampaign,
  stepDetailPour,
  stopDetailPour,
  advanceDetailAfterWin,
  spawnSplash,
  drawBackdrop,
  drawPill,
  drawActionButton,
  drawPourStage,
  roundedRect,
  hitRect,
  hexToRgba,
} from '../pour-core.js';

export function createScene() {
  let app = null;
  let pressedKey = null;
  let layout = null;

  function computeLayout() {
    if (!app || !app.box || !app.regions) return null;
    const top = app.box.top;
    const bottom = app.box.bottom;
    const availH = Math.max(740, bottom - top);

    const pillY = top + 30;
    const titleY = top + 90;
    const metaY = top + 140;

    const cupTop = top + 276;
    const cupH = Math.min(440, Math.max(340, Math.round(availH * 0.40)));
    const cupW = Math.min(280, Math.round(cupH * 0.62));
    const cupCx = app.regions.cx;

    const btnStop = app.placeCenteredHitbox({
      width: 500,
      height: 112,
      hardMinWidth: 280,
      preferredY: cupTop + cupH + 54,
      avoidGap: 16,
    });

    const resY = cupTop + cupH + 24;
    const resH = 144;
    const resBand = app.centeredBand(resY, resY + resH, 16);
    const resW = Math.min(560, Math.max(340, resBand.width));
    const resRect = { x: resBand.cx - resW / 2, y: resY, w: resW, h: resH };

    const btnPrimary = app.placeCenteredHitbox({
      width: 500,
      height: 100,
      hardMinWidth: 260,
      preferredY: resY + resH + 22,
      avoidGap: 16,
    });
    const btnSecondary = app.placeCenteredHitbox({
      width: 360,
      height: 88,
      hardMinWidth: 220,
      preferredY: Math.min(bottom - 90, btnPrimary.y + btnPrimary.h + 16),
      avoidGap: 16,
    });

    // 通关总结卡
    const sumTop = top + 130;
    const sumH = Math.min(560, Math.max(440, availH - 290));
    const sumBand = app.centeredBand(sumTop, sumTop + sumH, 16);
    const sumW = Math.min(560, Math.max(340, sumBand.width));
    const sumRect = { x: sumBand.cx - sumW / 2, y: sumTop, w: sumW, h: sumH };

    const btnReplayAll = app.placeCenteredHitbox({
      width: 480,
      height: 102,
      hardMinWidth: 260,
      preferredY: Math.min(bottom - 108, sumTop + sumH + 34),
      avoidGap: 16,
    });

    return { pillY, titleY, metaY, cupTop, cupH, cupW, cupCx, btnStop, resRect, btnPrimary, btnSecondary, sumRect, btnReplayAll };
  }

  return {
    prepareScene() { return Promise.resolve(); },
    mount(hostApp) {
      app = hostApp;
      pressedKey = null;
      if (game.detailPhase === 'pouring' && game.detailFill <= 0.06) {
        startDetailLevel(game.detailLevelIdx);
      }
      layout = computeLayout();
    },
    unmount() {
      app = null;
      pressedKey = null;
      layout = null;
    },
    onLayout() {
      pressedKey = null;
      layout = computeLayout();
    },
    update(dt) {
      stepDetailPour(dt, app ? app.cloud : null);
    },
    onPointer(type, p) {
      if (!app || !layout) return;
      if (type === 'pointerdown') {
        const drink = currentDetailDrink();
        if (game.detailPhase === 'pouring') {
          if (hitRect(p, layout.btnStop) || app.isPointInteractive(p, 8)) {
            pressedKey = 'stop';
            const res = stopDetailPour(app.cloud);
            app.vibrate();
            spawnSplash(layout.cupCx, layout.cupTop + layout.cupH * (1 - game.detailFill), res && res.passed ? drink.colorTop : '#ff5268');
            app.invalidate();
          }
          return;
        }
        if (game.detailPhase === 'stopped') {
          if (hitRect(p, layout.btnPrimary)) {
            pressedKey = 'primary';
            app.vibrate();
            if (game.detailResult && game.detailResult.passed) {
              advanceDetailAfterWin(app.cloud);
            } else {
              startDetailLevel(game.detailLevelIdx);
            }
            app.invalidate();
            return;
          }
          if (hitRect(p, layout.btnSecondary)) {
            pressedKey = 'secondary';
            app.vibrate();
            if (game.detailResult && game.detailResult.passed) {
              startDetailLevel(game.detailLevelIdx);
            } else {
              restartDetailCampaign();
            }
            app.invalidate();
            return;
          }
        }
        if (game.detailPhase === 'summary' && hitRect(p, layout.btnReplayAll)) {
          pressedKey = 'replay';
          app.vibrate();
          restartDetailCampaign();
          app.invalidate();
        }
      } else if (type === 'pointerup' || type === 'pointercancel') {
        if (pressedKey !== null) {
          pressedKey = null;
          app.invalidate();
        }
      }
    },
    render(ctx) {
      if (!app) return;
      if (!layout) layout = computeLayout();
      const drink = currentDetailDrink();

      drawBackdrop(ctx, app.canvas, drink);
      app.applyDesignTransform(ctx);
      if (!layout) return;

      const font = app.font;
      const headBand = app.centeredBand(layout.pillY - 26, layout.metaY + 26, 16);

      if (game.detailPhase === 'summary') {
        renderSummary(ctx, font, headBand, drink);
        return;
      }

      const bestText = game.archive.bestError !== null
        ? `第 ${drink.id} / ${LEVELS.length} 关 · 最佳误差 ${game.archive.bestError.toFixed(2)}%`
        : `第 ${drink.id} / ${LEVELS.length} 关 · 容差 ±${(drink.tol * 100).toFixed(1)}%`;

      drawPill(ctx, font, bestText, headBand.cx, layout.pillY, 44, drink.colorTop);
      app.drawFittedText(ctx, drink.name, headBand.cx, layout.titleY, headBand.width, 56, {
        maxSize: 44,
        minSize: 30,
        weight: '800',
        color: '#ffffff',
      });

      const modeHint = drink.mode === 'steady'
        ? '匀速注水 · 盯紧红线'
        : drink.mode === 'accel'
          ? '注意：越接近杯口流速越快！'
          : drink.mode === 'pulse'
            ? '注意：脉冲变速水流！'
            : '终极挑战：不规则波动变速！';
      app.drawFittedText(ctx, modeHint, headBand.cx, layout.metaY, headBand.width, 36, {
        maxSize: 25,
        minSize: 20,
        weight: '600',
        color: 'rgba(255,255,255,0.78)',
      });

      drawPourStage(
        ctx,
        font,
        layout.cupCx,
        layout.cupTop,
        layout.cupW,
        layout.cupH,
        game.detailFill,
        drink,
        game.detailPhase === 'pouring'
      );

      if (game.detailPhase === 'pouring') {
        drawActionButton(ctx, font, '点击立即停水！', layout.btnStop, drink.colorTop, pressedKey === 'stop', false);
      } else if (game.detailResult) {
        const r = game.detailResult;
        const rc = layout.resRect;
        roundedRect(ctx, rc.x, rc.y, rc.w, rc.h, 28);
        ctx.fillStyle = 'rgba(255,255,255,0.095)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = hexToRgba(r.accent, 0.78);
        ctx.stroke();

        // 左侧评级圆章
        const bx = rc.x + 62;
        const by = rc.y + rc.h / 2;
        ctx.beginPath();
        ctx.arc(bx, by, 38, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(r.accent, 0.25);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = r.accent;
        ctx.stroke();

        app.drawFittedText(ctx, r.grade, bx, by + 2, 64, 52, {
          maxSize: 40,
          minSize: 28,
          weight: '900',
          color: r.accent,
        });

        app.drawFittedText(ctx, r.headline, rc.x + 116, rc.y + 48, rc.w - 138, 46, {
          maxSize: 32,
          minSize: 22,
          weight: '800',
          color: '#ffffff',
          align: 'left',
        });
        app.drawFittedText(ctx, r.subline, rc.x + 116, rc.y + 98, rc.w - 138, 42, {
          maxSize: 24,
          minSize: 19,
          weight: '500',
          color: 'rgba(255,255,255,0.82)',
          align: 'left',
        });

        const primaryLabel = r.passed
          ? (game.detailLevelIdx + 1 < LEVELS.length ? `下一关：${LEVELS[game.detailLevelIdx + 1].name} →` : '查看 10 关终极段位证书 →')
          : '再试一次本关';
        const secLabel = r.passed ? '刷本关更高 S 级精度' : '从第 1 关重新挑战';

        drawActionButton(ctx, font, primaryLabel, layout.btnPrimary, r.accent, pressedKey === 'primary', false);
        drawActionButton(ctx, font, secLabel, layout.btnSecondary, drink.colorTop, pressedKey === 'secondary', true);
      }
    },
  };

  function renderSummary(ctx, font, headBand, drink) {
    const valid = game.detailErrors.filter((v) => Number.isFinite(v));
    const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
    const rank = avg <= 1.2
      ? '微米级调酒大师'
      : avg <= 2.4
        ? '黄金稳手大师'
        : '灵魂控水达人';

    drawPill(ctx, font, '10 关全通认证', headBand.cx, layout.pillY + 12, 46, '#3be8b0');
    app.drawFittedText(ctx, '极限调酒段位证书', headBand.cx, layout.titleY + 14, headBand.width, 56, {
      maxSize: 44,
      minSize: 30,
      weight: '800',
      color: '#ffffff',
    });

    const s = layout.sumRect;
    roundedRect(ctx, s.x, s.y, s.w, s.h, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = hexToRgba('#b77dff', 0.72);
    ctx.stroke();

    app.drawFittedText(ctx, rank, s.x + s.w / 2, s.y + 84, s.w - 44, 62, {
      maxSize: 48,
      minSize: 32,
      weight: '900',
      color: '#3be8b0',
    });

    const stats = [
      `10 关平均误差：${avg.toFixed(2)}%`,
      `本轮完美 S 级：${game.detailSCount} / 10 关`,
      `历史最佳单杯误差：${game.archive.bestError !== null ? game.archive.bestError.toFixed(2) + '%' : '--'}`,
      `累计完美 S 级次数：${game.archive.perfectCount} 次`,
    ];
    for (let i = 0; i < stats.length; i++) {
      app.drawFittedText(ctx, stats[i], s.x + s.w / 2, s.y + 186 + i * 64, s.w - 60, 46, {
        maxSize: 30,
        minSize: 22,
        weight: '600',
        color: '#f2f5ff',
      });
    }

    drawActionButton(ctx, font, '再冲一轮刷新纪录', layout.btnReplayAll, drink.colorTop, pressedKey === 'replay', false);
  }
}
