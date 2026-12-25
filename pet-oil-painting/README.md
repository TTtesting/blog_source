# 宠物油画（MVP）

用户上传宠物照片，生成古典油画风格肖像，确认后选择尺寸与装框并下单。核心交付是实物油画，而不是单张 AI 图片。

本仓库在 `pet-oil-painting/` 下落地 MVP：

- `miniprogram/`：微信原生小程序
- `server/`：Node.js + Express 后端（上传、AI 生成、订单、演示支付、管理后台）
- `h5/`：同一套接口的浏览器预览，方便在没有微信开发者工具时走通主流程

## 已实现主流程

上传照片 → 选择风格 → AI 生成（含等待态）→ 预览 → 选择尺寸/装框 → 填写地址 → 支付 → 订单列表/详情。管理后台可查看订单、导出 CSV、填写物流单号。

未配置外部密钥时：

- AI 使用本地油画滤镜（伦勃朗光、文艺复兴暖调、简约笔触）
- 支付走演示支付，确认后订单进入「制作中」

配置 `DASHSCOPE_API_KEY` 后，后端会调用通义万相 `wanx2.1-imageedit` 做指令编辑；调用失败时回退到本地滤镜。配置微信商户号后，支付接口会返回 JSAPI 字段结构，真实统一下单仍需接入商户证书。

## 启动

```bash
cd pet-oil-painting/server
npm install
npm run seed-assets
npm start
```

- 浏览器预览：http://127.0.0.1:3780
- 管理后台：http://127.0.0.1:3780/admin/ （默认 Token：`dev-admin`）
- 接口健康检查：http://127.0.0.1:3780/api/health

微信开发者工具打开 `pet-oil-painting/miniprogram`，勾选「不校验合法域名」。真机调试时把 `miniprogram/utils/config.js` 里的 `API_BASE` 改成可访问的后端地址。

## 主要接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/session` | H5 演示登录 |
| POST | `/api/auth/wechat` | 小程序登录（未配置 AppSecret 时走本地会话） |
| POST | `/api/upload` | 上传宠物照片 |
| POST | `/api/generations` | 提交生成任务，每天免费 3 次 |
| GET | `/api/generations/:id` | 查询生成进度 |
| POST | `/api/orders` | 创建订单 |
| POST | `/api/orders/:id/pay` | 拉起支付 |
| POST | `/api/orders/:id/mock-pay` | 演示支付成功 |
| GET | `/api/orders` | 我的订单 |
| GET | `/admin/api/orders` | 后台订单列表 |
| POST | `/admin/api/orders/:id/ship` | 标记发货并填写物流单号 |

## 环境变量

- `PORT`：默认 `3780`
- `ADMIN_TOKEN`：后台口令，默认 `dev-admin`
- `DASHSCOPE_API_KEY`：通义万相 API Key
- `WECHAT_APPID` / `WECHAT_APP_SECRET`：小程序登录
- `WECHAT_MCH_ID` / `WECHAT_PAY_API_KEY`：微信支付

用户照片仅用于本次生成与订单制作。隐私政策与用户协议见小程序「我的」页。
