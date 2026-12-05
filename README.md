# Hydro XCPCIO 排行榜

这个 Hydro 插件从同一个 `XCPCIO` 入口显示 ACM、普通 IOI 和 IOI+罚时排行榜。IOI 榜显示名次、每题最高分、总分和单位为分钟的罚时（开启罚时时）。总分从高到低排列，开启罚时时同分再按罚时从少到多排列，分数与罚时都相同的选手并列。打星选手显示 `★`，不占名次。

IOI+罚时沿用 Hydro 核心的计分。从最高分大于零的题目中取最后一次有效提交的时间，向下取整到分钟，再加上这些题目每次非满分有效提交的 20 分钟。题目得分按比赛配分折算。封榜后，公开榜显示截至封榜时间的成绩和封榜后的提交数，比赛所有者或有隐藏榜单权限的用户可打开实时榜。

## 安装

使用 Node.js 22 或更新版本和提供 `scoreboard.addView` 的 Hydro（此项目基于 Hydro 5.1.0）。如果已启用 `@hydrooj/scoreboard-xcpcio`，先禁用它，因为两个插件注册同一个 `xcpcio` 榜单。

```sh
cd /path/to/hydro_ioi_scoreboard_xcpcio
npm install
hydrooj addon add /path/to/hydro_ioi_scoreboard_xcpcio
```

按现有方式重启 Hydro，从比赛的「排行榜」打开 **XCPCIO**。插件配置 `asDefault: true` 可将 ACM 和 IOI 的默认排行榜入口设为 XCPCIO。

要使用罚时，先按 [Realboard 的核心补丁说明](https://github.com/waylanguo-web/hydro-ioi-realboard#安装核心补丁) 更新 Hydro，再在普通 IOI 比赛的编辑页勾选「启用 IOI 罚时」。普通 IOI 在未打补丁的 Hydro 上也可以使用。

## 数据接口

在比赛的 `/scoreboard/xcpcio` 后加 `?json=true` 可读取 JSON。ACM 返回上游 XCPCIO 的提交数据，IOI 返回 `contest`、`problems` 和已排名的 `standings`。IOI 题目列按比赛顺序排列，`score: null` 表示无可见得分，数字 `0` 表示实际得分为零。`rank: null` 表示打星，`penalty` 仅在开启罚时时返回。`?realtime=true&json=true` 需要实时榜权限。

`publish` 配置用于向兼容 XCPCIO 数据格式的服务发布 ACM 榜单。通过 Hydro 的 XCPCIO 页面或上述 JSON 接口查看 IOI 排行榜。

运行 `npm test` 可验证普通 IOI、IOI+罚时、封榜权限和 ACM 页面。

## 来源与许可

基于 [Hydro `b4638b5` 的 scoreboard-xcpcio 插件](https://github.com/hydro-dev/Hydro/tree/b4638b5f6b8e4361b41ca69bc3ce9ffae6128f29/packages/scoreboard-xcpcio)，采用 [AGPL-3.0-or-later](LICENSE) 许可证。
