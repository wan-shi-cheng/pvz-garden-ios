# 植物大战僵尸 · 花园保卫战（iOS 触屏版）

一个横版 5 路塔防小游戏，做成 **Capacitor iOS 工程**，由 GitHub Actions 的 macOS 云机构建出**未签名 `.ipa`**，在 Windows 上用 Sideloadly + 自己的 Apple ID 自签装机。

- 游戏本体：`www/`（HTML5 Canvas，纯矢量原创绘制，无版权素材、无外部资源、完全离线）
- 原生外壳：`ios/App/`（Capacitor 7 生成的 Xcode 工程，WKWebView 加载 `www/`）
- 云端构建：`.github/workflows/ios-ipa.yml`（`macos-15` runner → `xcodebuild` → 打包 Payload → 发布 Release）
- 图标/启动图：`tools/make_icons.py`（Pillow 程序化生成，CI 里自动运行）

## 游戏内容

- 10 波僵尸（含最后一波「一大波僵尸来袭」），5 路割草机，简单 / 普通 / 困难三档难度
- 6 种植物：向日葵、豌豆射手、寒冰射手、双发射手、坚果墙、樱桃炸弹；铲子可铲除植物
- 4 种僵尸：普通、路障、铁桶、撑杆跳；阳光点击收集、卡片冷却、波次进度、最佳纪录本地保存
- 横屏游玩、安全区适配、竖屏自动显示「请横屏」提示；WebAudio 合成音效（可静音）
- 支持 iPhone / iPad，最低 iOS 14.0

## 目录结构

```
www/                         前端（游戏本体，可直接当网页版跑）
  index.html  css/style.css  js/game.js
  icons/  manifest.webmanifest  sw.js
ios/App/                     Capacitor 生成的 Xcode 工程
  App/AppDelegate.swift  Info.plist  Assets.xcassets/...
  App.xcodeproj  App.xcworkspace  Podfile
tools/make_icons.py          生成图标和启动图
.github/workflows/ios-ipa.yml  macOS 云端构建 + 发 Release
capacitor.config.json        appId: com.wanshicheng.pvzios / appName: 花园保卫战
```

> `ios/App/App/public/`、`ios/App/Pods/`、`capacitor.config.json`（App 内副本）都是 `npx cap sync ios` 的生成物，已在 `.gitignore` 中忽略，CI 构建时自动重新生成。

## 本地开发

```bash
npm install
npm run serve        # http://localhost:8080 浏览器里直接玩（也可当 PWA）
npx cap sync ios     # 把 www/ 同步进 iOS 工程（改了前端后执行）
```

Windows 上没有 Xcode / CocoaPods，所以 **iOS 编译只能在云端 macOS（或你自己的 Mac）完成**。

## 云端构建（0 元路线）

推送到 `main` 分支即自动触发，也可以在仓库 Actions 页手动点 **Run workflow**：

1. `npm ci`
2. `python3 tools/make_icons.py` 生成 icon 与启动图
3. `npx cap sync ios` 同步前端资源
4. `pod install` 安装 Capacitor 本地 Pod
5. `xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -sdk iphoneos CODE_SIGNING_ALLOWED=NO build`
6. 把 `App.app` 放进 `Payload/` 压缩为 `GardenDefense-unsigned.ipa`，上传 Artifact，并发布到 Releases（tag `ios-v1.0.<run_number>`）

公开仓库的 macOS runner 免费；构建产物未签名、不含任何描述文件。

## Windows 自签装机（不需要付费开发者账号）

1. 安装 **Apple Devices**（微软商店，替代 iTunes）和 **Sideloadly**。
2. iPhone 数据线连电脑，手机上点「信任此电脑」。
3. 从仓库 Release（或 Actions → Artifact）下载 `GardenDefense-unsigned.ipa`，拖进 Sideloadly。
4. 填自己的 Apple ID（建议先在 appleid.apple.com 生成 App 专用密码），点 **Start**，按提示输密码。
5. iPhone 上：设置 → 隐私与安全性 → **开发者模式**，打开并按提示重启。
6. iPhone 上：设置 → 通用 → VPN 与设备管理 → 信任你的开发者证书。
7. 免费 Apple ID 签的包 **7 天过期**，到期重新用 Sideloadly 签一次；一台设备最多同时 3 个自签 App。

想长期免重签 / TestFlight / 上架，需要 $99/年 Apple Developer Program；不是自己玩的必要条件。

## 说明

- 本项目与任何官方《植物大战僵尸》无关，画面、音效、代码均为本仓库原创实现，仅用于个人学习与自用。
- 首次启动若提示未受信任的开发者，按上面第 6 步信任证书即可。
