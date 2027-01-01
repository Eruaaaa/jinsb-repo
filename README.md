# Eruaaaa 的 jinsb 插件源

在 [jinsb](https://github.com/34306/jinsb) 的 **Sources** 中添加下面的地址，刷新后选择 **角落小窗 · CornerFloat**。

```text
https://eruaaaa.github.io/jinsb-repo/repo.json
```

[插件源主页](https://eruaaaa.github.io/jinsb-repo/) · [插件清单](https://eruaaaa.github.io/jinsb-repo/repo.json)

## 角落小窗

从左下角或右下角向内斜滑，在扇形菜单的应用图标上松手打开小窗。滑回角落松手可取消。小窗底部只有一条横条。

### 0.2.1

- 针对只能在桌面拉出菜单的问题，切换 App、解锁和转回竖屏后会重新检查窗口及两侧触发区。触发范围与 0.2.0 相同。
- 更新后请完全退出 jinsb，重新打开并注入。已添加源的用户可直接刷新更新。
- 测试时可打开「显示底角触发区」。竖屏打开系统「设置」，从蓝色区域向屏幕中心斜滑。识别到拖动时该侧会变绿。测完可关闭此选项。

### 0.2.0

- 按住横条上滑关闭小窗，下滑将当前应用切到全屏。短距离慢拖后松手会回弹，点窗外仍可关闭。
- 双侧触发区按屏幕尺寸扩大并向内移动。大圆角机型可从距屏幕侧边约 52 pt、距底边约 44 pt 处起手。
- 如果底角挡到原应用的按钮，可在插件设置打开「缩小底角触发区」，改用较窄的底部横带。

### 使用说明

- 面向普通直板 iPhone 竖屏，使用 jinsb 2.3.2 的脚本格式。
- 默认快捷项为信息、备忘录、日历、时钟和计算器。可按自己的顺序填写最多五个桌面名称或 Bundle ID，用逗号隔开。

## 构建与发布

使用 Node.js 18 或以上版本运行 `node tools/build-source.js` 和 `node tools/check-source.js`。更新插件时请修改 `src/package.json` 的版本号并保留原 ID。推送到 main 后，由 GitHub Actions 构建、检查并自动发布到 GitHub Pages。

## 许可与来源

按 [GPL-3.0](LICENSE) 分发。窗口、键盘和手势回调部分改编自 [Jond_ie 的 PullOver Pro 1.1.2](https://github.com/Jond-ie/jinsb-repo/tree/2cc159660f6ba7f12e52a61f31c660c9ec861c8b/tweaks/PullOverPro)。原作版权归 c1d3r（Will Smillie），移植及脚本改编由 Jond_ie 完成。2027-01-01 加入双底角扇形选取、居中小窗和底部横条手势。手势参考[魅族小窗设计历程](https://mwx-page.meizu.com/xiaochuangmoshi02.html)。
