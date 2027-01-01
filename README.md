# Eruaaaa 的 jinsb 插件源

在 [jinsb](https://github.com/34306/jinsb) 的 **Sources** 中添加下面的地址，刷新后选择 **角落小窗 · CornerFloat**。

```text
https://eruaaaa.github.io/jinsb-repo/repo.json
```

[插件源主页](https://eruaaaa.github.io/jinsb-repo/) · [插件清单](https://eruaaaa.github.io/jinsb-repo/repo.json)

## 角落小窗

从左下角或右下角向内斜滑，在扇形菜单的应用图标上松手打开小窗。滑回角落松手可取消。拖动顶栏可以移动小窗，点窗外或 × 关闭。

- 面向普通直板 iPhone 竖屏，使用 jinsb 2.3.2 的脚本格式，尚待真机验证。
- 默认快捷项为信息、备忘录、日历、时钟和计算器。可按自己的顺序填写最多五个桌面名称或 Bundle ID，用逗号隔开。
- 两个底角的透明手势区域可能影响其他应用的边缘操作。遇到冲突可在 jinsb 中停用此插件。

## 构建与发布

使用 Node.js 18 或以上版本运行 `node tools/build-source.js` 和 `node tools/check-source.js`。更新插件时请修改 `src/package.json` 的版本号并保留原 ID。推送到 main 后，由 GitHub Actions 构建、检查并自动发布到 GitHub Pages。

## 许可与来源

按 [GPL-3.0](LICENSE) 分发。窗口、键盘和手势回调部分改编自 [Jond_ie 的 PullOver Pro 1.1.2](https://github.com/Jond-ie/jinsb-repo/tree/2cc159660f6ba7f12e52a61f31c660c9ec861c8b/tweaks/PullOverPro)。原作版权归 c1d3r（Will Smillie），移植及脚本改编由 Jond_ie 完成。2027-01-01 改为双底角扇形选取和居中可拖动小窗。手势参考[魅族小窗设计历程](https://mwx-page.meizu.com/xiaochuangmoshi02.html)。
