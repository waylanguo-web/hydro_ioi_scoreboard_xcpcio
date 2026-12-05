# Hydro XCPCIO 排行榜（ACM / IOI）

基于 [Hydro 官方 `scoreboard-xcpcio`](https://github.com/hydro-dev/Hydro/tree/master/packages/scoreboard-xcpcio) 扩展，使用**原版 XCPCIO（`@xcpcio/board-app`）相同样式与交互界面**同时支持 `ACM`、普通 `IOI` 和 `IOI + 罚时` 赛制排行榜。

## 功能特性

- **原版 XCPCIO 排行榜样式与完整能力**：保留 XCPCIO 原版表格布局、组织排名（Organization）、进度条拖动回放、正式/打星队伍分组筛选、提交列表（含 IOI 单次提交得分）、统计图表以及 Excel / 图片导出。
- **总分与罚时列**：
  - IOI 赛制下将 `Solved` 列展示为 `Score`（按比赛配分加权后的总分）。
  - 开启「启用 IOI 罚时」（`tdoc.ioiPenalty`）时显示 `Penalty` 列，罚时计算规则与 [hydro-ioi-realboard](https://github.com/waylanguo-web/hydro-ioi-realboard/tree/feature/ioi-penalty-realboard) 核心补丁完全一致（仅统计最高分大于 0 的题目，取最后一次有效提交距开赛的整分钟数，加上这些题目非满分有效提交次数 × 20 分钟）；未开启罚时时自动隐藏 `Penalty` 列。
- **题目单元格双行展示与配色**：
  - 上行显示该题最高得分，下行显示「尝试次数/分钟」（未开启罚时则仅显示尝试次数）。
  - 配色区分：首杀满分（深绿 `#3db03d`）、普通满分（浅绿 `#e1ffb5`）、部分分（浅黄 `#ffeeaa`）、0 分（浅粉 `#ffd0d0`）、封榜待测（浅紫蓝 `#c8d6fa`）。
  - 封榜期间，若封榜前未满分且封榜后有新提交，采用封榜浅紫蓝背景并同时保留封榜前最高分与待测数（如 `60 + ?2`）；封榜前已满分的题目保持绿色不变。
- **奖牌（金 / 银 / 铜）与打星规则**：
  - 读取比赛编辑页配置的 `tdoc.ioiMedals`（`gold`、`silver`、`bronze`）名额（也支持通过 URL 参数 `?gold=&silver=&bronze=` 覆盖）。
  - 按正式选手名次渲染金（`#fff566`）、银（`#ffadd2`）、铜（`#f0c0a0`）底色，同分同罚时并列同牌，总分需大于 `0` 才可获奖牌，不额外渲染浅蓝色优胜奖（Honorable）。
  - 打星选手名次显示 `*`，不占正式名次、组织名次与奖牌名额。
- **统计指标兼容**：表头题号下方满分人数、右侧 `Dirt` / `SE` 列以及底部汇总统计行均以「获得该题满分」视为通过计算。

## 安装与部署

需要 Node.js 22+ 以及提供 `scoreboard.addView` 的 Hydro（配合罚时与比赛奖牌配置请先应用 [hydro-ioi-realboard 核心补丁](https://github.com/waylanguo-web/hydro-ioi-realboard/tree/feature/ioi-penalty-realboard#安装核心补丁)）。若已安装官方 `@hydrooj/scoreboard-xcpcio`，请先移除以避免重复注册 `xcpcio` 视图。

```sh
cd /path/to/hydro_ioi_scoreboard_xcpcio
npm install
hydrooj addon add /path/to/hydro_ioi_scoreboard_xcpcio
pm2 restart hydrooj
```

`npm install` 会自动通过 `postinstall`（`install.ts`）复制并构建带 IOI 支持的 `@xcpcio/board-app` 前端静态资源至 `public/assets`。

开启 `asDefault` 后，ACM 和 IOI 比赛的默认榜单会将没有该场比赛编辑权限的用户跳转到 XCPCIO。拥有该场比赛编辑权限的管理员仍从默认入口进入 Hydro 榜单，并可从那里打开 Realboard 或 XCPCIO。权限判定沿用 Hydro 的比赛编辑页。

运行测试：

```sh
npm test
```

## 许可

基于 [Hydro `scoreboard-xcpcio`](https://github.com/hydro-dev/Hydro/tree/master/packages/scoreboard-xcpcio)，采用 [AGPL-3.0-or-later](LICENSE) 许可证。
