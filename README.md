# Telegraph-Image 图床上传（flyMD 扩展）

为 flyMD 提供粘贴/拖拽图片自动上传到 Telegraph-Image 的能力，并将返回的外链以 Markdown 形式插入光标处。协议来自官方 Issue #263：`POST /upload`，表单字段 `file`，响应示例 `[{ "src": "/file/xxx.png" }]`，将 `src` 与域名拼接即可访问图片。

## ✨ 功能
- 粘贴/拖拽图片自动拦截上传，完成后插入 `![]()`
- 支持菜单触发的本地文件选择上传
- 可配置域名、上传路径、表单字段名；支持环境变量 `TELEGRAPH_IMAGE_BASE_URL`
- 上传状态/错误以飞书气泡通知提示

## 🚀 安装
1. 打开 flyMD → 扩展 → 输入本插件的仓库地址或 `manifest.json` 直链，然后安装。
2. 安装完成后，菜单栏会出现“Telegraph 图床”入口。

## ⚙️ 配置
- 推荐：点击菜单“Telegraph 图床” → “配置域名/路径/字段名”，按提示填入你的 Telegraph-Image 域名（含协议）。默认上传路径 `/upload`、字段名 `file`。
- 亦可通过环境变量或全局变量注入域名：
  - 环境变量：`TELEGRAPH_IMAGE_BASE_URL=https://你的域名`
  - 浏览器全局：`window.TELEGRAPH_IMAGE_BASE_URL="https://你的域名"`

## 💡 使用
- **自动上传**：在编辑区粘贴/拖拽图片，即会自动上传并插入外链 Markdown。
- **手动上传**：菜单“Telegraph 图床” → “上传本地图片并插入链接”，选择图片后自动插入。

## 🔌 接口约定
- 请求：`POST https://你的域名/upload`（可自定义路径）
- 表单：`multipart/form-data`，字段名 `file`（可自定义）
- 响应：`[{ "src": "/file/AgACAeEAAXkDAAM...xyz.png" }]`
- 拼接完整链接：`https://你的域名` + `src`

## ⚠️ 注意事项
- 请确认域名可访问 Telegraph-Image 服务，否则上传会失败。
- 上传需 `fetch` + `FormData` 能力，flyMD 运行环境已内置。
- 粘贴/拖拽时会阻止默认插入，避免落地为本地数据 URI。

## 📄 许可证
MIT
