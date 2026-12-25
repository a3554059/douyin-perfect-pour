# 精准倒水挑战（抖音小站互动内容）

按抖音小站 CLI（`douyin-interact-bridge-cli` v1.3.0 / SDK 3.0.0）竖屏 Canvas 2D 规范构建，零外链、零文本输入、离线可用、Feed 与详情页双场景拆分。

## 目录结构

- `pour-app/`：抖音小站互动内容工程根目录（直接对其执行 `check` / `preview` / `pack` / `upload`）
  - `scenes/feed.js`：Feed 推荐流场景（首帧即在倒水，纯单击停水报误差与击败百分比 + 换杯再倒 + 自绘按钮调 `dy.enterDetail()`）
  - `scenes/detail.js`：详情页 10 关递增调饮挑战（匀速/加速/脉冲/波动变速，S/A/B 评级，通关段位证书 + `dy.loadArchive` / `dy.saveArchive` 云存档最佳精度）
  - `fonts/NotoSansSC-Subset.ttf` + `OFL.txt`：内置精准中文字体子集
- `cover-pour.png`：1080×1920 竖版封面（放在工程目录外，不打进主包）

## Muse 侧一键校验与上传步骤

```bash
# 1. 静态校验与转换
douyin-interact-bridge-cli check ./pour-app --json

# 2. 双 DPR 无头模拟器自检
douyin-interact-bridge-cli preview ./pour-app --json --no-open --port 0 --selftest-browser auto --dpr both

# 3. 上传草稿（确认首屏截图与标题/封面后再发布）
douyin-interact-bridge-cli upload ./pour-app --title "精准倒水挑战" --cover ./cover-pour.png --json

# 4. 确认无误后打开发布页投稿（每个互动内容仅投稿一次，不可覆盖更新）
douyin-interact-bridge-cli publish ./pour-app --json
```
