# 多平台商店高清素材提取器 v1.3.0

[简体中文](README.md) · [English](docs/en.md) · [日本語](docs/ja.md) · [繁體中文](docs/zh-TW.md) · [한국어](docs/ko.md) · [Русский](docs/ru.md) · [Español](docs/es.md)

## 界面语言

默认按浏览器界面语言匹配，其次尝试浏览器的偏好语言，找不到支持的语言时使用英语。弹窗顶部可即时切换语言，选择会保存在本机。选择「自动（浏览器语言）」可恢复自动匹配。

## 授权

JasenYan 将原创插件源码和说明书按 [CC0 1.0 通用](LICENSE.md) 贡献至公有领域。可复制、修改、再分发和商用，无需署名。[Creative Commons 官方说明](https://creativecommons.org/publicdomain/zero/1.0/) · [官方法律文本](https://creativecommons.org/publicdomain/zero/1.0/legalcode)

支持平台：
- PlayStation Store
- Nintendo eShop（Nintendo 官网商店搜索结果）
- Xbox Store

支持能力：
- 扫描当前已加载页面中的游戏封面素材
- 按游戏名称筛选
- 复制高清图片链接
- 单张 / 批量下载
- 下载原始格式 / JPG / PNG
- PlayStation 支持宽度切换（512 / 1024 / 2048）

---

## 安装（Chrome / Edge Chromium）
1. 解压 ZIP，得到 `PSStoreImageExtractor` 文件夹。
2. Chrome 地址栏输入 `chrome://extensions/`（Edge 为 `edge://extensions/`）。
3. 开启「开发者模式」，点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。
4. 建议将扩展固定到浏览器工具栏。

---

## 使用
1. 打开支持的平台页面：
   - PlayStation 示例：`https://store.playstation.com/en-us/search/silver%20palace`
   - Nintendo 示例：`https://www.nintendo.com/us/search/#q=Aeruta&p=1&cat=shp&sort=df`
   - Xbox 示例：`https://www.xbox.com/en-US/games/store/-/9N6H2HHKDVNK`
2. 等待页面内容加载完成后点击扩展图标，插件会自动扫描当前页面。
3. 可以输入游戏名筛选结果。
4. 可选择下载格式：
   - **原始格式**：尽量保留服务器返回的真实格式（例如 AVIF / PNG / JPG / WebP）
   - **JPG**：插件解码原图后转为 JPEG；透明区域会填充白底
   - **PNG**：插件解码原图后转为 PNG；如原图含透明通道则尽量保留
5. 点击「原图」打开高清素材地址，点击「复制链接」复制高清链接，点击格式按钮下载单张；也可勾选多张后批量下载。
6. 下载过程中尽量保持插件弹窗打开。

---

## 各平台高清规则

### PlayStation Store
原始缩略图：
`https://image.api.playstation.com/...png?w=54&thumb=true`

处理后的高清图：
`https://image.api.playstation.com/...png?w=1024`

处理逻辑：清空旧查询参数，只保留 `w=指定宽度`。

### Nintendo eShop
原始缩略图：
`https://assets.nintendo.com/image/upload/c_scale,w_260/dpr_2.0/q_auto/f_auto/store/software/switch/...`

处理后的高清图：
`https://assets.nintendo.com/image/upload/dpr_2.0/q_auto/f_auto/store/software/switch/...`

处理逻辑：移除 `c_scale,w_260/` 这一段缩略图参数链。

### Xbox Store
原始缩略图：
`https://store-images.s-microsoft.com/image/apps...?...&w=64&h=64`

处理后的高清图：
`https://store-images.s-microsoft.com/image/apps...`

处理逻辑：移除 `q / w / h` 等缩略参数，保留原始主图地址。

---

## 权限说明
- `activeTab` / `scripting`：在用户主动点击扩展时读取当前页面 DOM。
- `downloads`：保存图片。
- `clipboardWrite`：复制高清链接。
- 访问的图片 CDN：
  - `image.api.playstation.com`
  - `assets.nintendo.com`
  - `store-images.s-microsoft.com`

插件不上传账号信息，不包含远程代码。

---

## 限制与说明
- 仅提取当前页面**已经加载到 DOM 中**的素材，不自动翻页，不自动进入详情页抓更多截图。
- Nintendo 和 Xbox 页面结构可能随官网调整而变化，未来可能需要再适配。
- 本插件主要按当前公开页面中的商品卡片 / 详情图来识别，不保证 100% 覆盖所有页面模板。
- JPG、PNG 都是浏览器端重新编码得到的导出格式，并不是服务器原始格式。
- 原始格式下载会尽量保留服务器真实返回格式，但具体格式仍取决于 CDN 实际响应。
- 由于当前环境无法替你在真实浏览器里逐页点击验证所有站点，因此最终仍建议你在本机 Chrome / Edge 实测一次。
- 商店素材可能受到版权与使用条款约束，请自行确认后续用途。

---

## 源码结构
- `manifest.json`：扩展配置
- `scanner.js`：页面识别与封面提取
- `popup.html` / `popup.css`：界面
- `popup.js`：筛选、复制、转码、下载逻辑

## v1.2.1 Nintendo 兼容修复
- 从商品链接定位卡片，支持旧版 CDN 路径、含逗号 srcset、CSS 背景图和懒加载属性。
- 不再要求图片路径必须含 `/store/software/`；仅在商品卡片内放宽条件。
- 清理 Cloudinary 尺寸、裁切参数，保留 DPR、质量和格式参数；按高清 URL 去重。
- 如无法扫描，展开 Nintendo 诊断区，粘贴从游戏封面右键复制的图片地址手动添加，或复制诊断信息用于排查。
- Nintendo 搜索结果为客户端动态加载，未能在当前环境获取 BRAVOMAN 搜索页的完整实时 DOM，因此需在实际页面验证。

## v1.2.2 Nintendo fetch 接口修复
- 修复此前仅允许 `/image/upload/` 而拒绝 `/image/fetch/` 的明确缺陷。
- 自动扫描、srcset/CSS、资源诊断、手动导入、高清链接转换同时支持两种接口。
- 例如 `https://assets.nintendo.com/image/fetch/c_scale,w_260/dpr_2.0/q_auto/f_auto/https://atum-img-jp1.cdn.nintendo.net/i/c/示例_1024` 转换时仅移除前置尺寸变换，保留 fetch 接口及完整嵌套 URL。
- 不承诺 CDN 返回固定分辨率，不将缩略图插值放大。
- 更新时替换原扩展目录全部文件，点击 chrome://extensions/ 的重新加载按钮，确认版本为 1.2.2，然后刷新 Nintendo 页面。
- 本次使用截图所示结构的模拟 DOM 验证，截图中真实资源 ID 被截断，未验证该 CDN 的实际响应。
