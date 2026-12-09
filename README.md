# PhotoMind AI

PhotoMind AI 是一个面向摄影工作流的智能分析与后期辅助 Web 应用。本仓库当前为 **V0.1.0 / Phase 5 Lightroom 智能后期参数建议**，包含响应式摄影工作台、内存图片处理、OpenCV 客观指标、EXIF 提取、Gemini Provider 架构，以及完全离线的规则参数建议引擎。Gemini 真实调用、照片效果渲染、持久化历史和 XMP 文件导出尚未启用。

## 技术栈

- 前端：React、TypeScript、Vite、Tailwind CSS、React Router、Lucide、ESLint
- 后端：Python、FastAPI、Pydantic、Uvicorn、Pillow、OpenCV、NumPy、Google Gen AI SDK
- 在线 AI：Google Gemini Developer API；默认 `gemini-3.8-flash`
- 测试：Pytest、FastAPI TestClient（HTTPX2）
- 开发工具：Git、npm、Python venv

## 项目目录

```text
photomind-ai/
├── frontend/
│   ├── src/
│   │   ├── components/       # 可复用 UI 组件
│   │   ├── hooks/            # React hooks
│   │   ├── layouts/          # 页面布局
│   │   ├── pages/            # 页面组件
│   │   ├── services/         # 统一 API 请求服务
│   │   ├── types/            # TypeScript 类型
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── api/routes/       # API 路由
│   │   ├── core/             # 配置和异常处理
│   │   ├── models/           # 领域/持久化模型（后续使用）
│   │   ├── schemas/          # Pydantic 请求/响应模型
│   │   ├── services/         # 后端服务层（后续使用）
│   │   └── main.py
│   ├── tests/
│   ├── .env.example
│   ├── pytest.ini
│   └── requirements.txt
├── docs/
├── .gitignore
└── README.md
```

## 环境要求

- Python 3.11 或更高版本
- Node.js 20.19.x，或 22.12 及更高版本
- npm 10+
- Git

本项目不需要全局安装前端或 Python 依赖。所有 Python 包安装在 `backend/.venv`，前端包安装在 `frontend/node_modules`。

## 前端安装和启动

先启动后端，再在另一个终端执行：

```bash
cd frontend
npm install
npm run dev
```

访问 <http://localhost:5173>。Vite 会将浏览器发往 `/api/*` 的请求代理到 `http://127.0.0.1:8000`，因此前端无需保存后端密钥或直接跨域访问后端。

当前前端页面：

- `/#/`：Dashboard
- `/#/analysis`：照片上传、预览、Gemini 摄影点评、OpenCV 指标与 EXIF 元数据
- `/#/studio`：基于 OpenCV/EXIF 的规则建议、15 项 Lightroom 参数与手动调整工作台
- `/#/history`：历史搜索、日期筛选和真实空状态
- `/#/settings`：应用信息、外观和真实 API 连接状态

常用命令：

```bash
npm run lint
npm run build
npm run preview
```

## GitHub Pages 部署

仓库包含 `.github/workflows/deploy-pages.yml`。推送到 `main` 后，GitHub Actions 会构建 `frontend` 并将静态文件发布到 GitHub Pages。前端使用 Hash Router，因此各页面可通过 `/#/analysis`、`/#/studio` 等地址直接访问和刷新。

公开入口为 [PhotoMind AI](https://s2ng2766fj-glitch.github.io/photomind-ai/)。GitHub Pages 托管前端，Render 免费实例运行 FastAPI，提供健康检查、OpenCV 与 EXIF 分析及后期规则建议。免费实例休眠后，首次请求可能需要约一分钟唤醒。

GitHub Actions 仓库变量 `VITE_API_BASE_URL` 的值为 `https://photomind-ai-backend.onrender.com/api`。Render 的 `CORS_ORIGINS` 设为 `https://s2ng2766fj-glitch.github.io`。工作流在前端构建时读取 API 地址，更改地址后需重新发布。`render.yaml` 记录了后端部署配置。

公开站点默认使用 `/api/analysis`，展示客观测量。Gemini 实时分析处于关闭状态。

## 后端安装和启动

macOS / Linux：

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --env-file .env
```

Windows PowerShell 激活虚拟环境时使用：

```powershell
.venv\Scripts\Activate.ps1
```

后端默认运行在 <http://127.0.0.1:8000>，交互式 API 文档位于 <http://127.0.0.1:8000/docs>。

## API 接口

### `GET /api/health`

用于服务存活检查，不需要鉴权。

```json
{
  "status": "ok",
  "service": "PhotoMind AI Backend",
  "version": "0.1.0"
}
```

直接访问后端：

```bash
curl http://127.0.0.1:8000/api/health
```

### `POST /api/analysis`

使用 `multipart/form-data` 上传字段名为 `file` 的 JPG、JPEG、PNG 或 WEBP 图片。最大文件大小默认 20MB；图片仅在内存中处理，不会保存到永久目录。

```bash
curl -X POST http://127.0.0.1:8000/api/analysis \
  -F "file=@/path/to/photo.jpg"
```

响应包含 `image_info`、`exposure`、`contrast`、`sharpness`、`color`、`exif` 和 `warnings`。亮度直方图为 256 个 bin；Laplacian variance 仅作为相对边缘细节参考，不是绝对画质评分。GPS 元数据不会被提取或返回。

### `POST /api/analysis/ai`

接收与 `/api/analysis` 相同的 `multipart/form-data` 图片。后端先运行原有 OpenCV/EXIF 分析，再生成最长边不超过 2048px、已校正 EXIF 方向的 JPEG 内存副本，以官方 SDK 的 inline `Part.from_bytes` 方式提交给 Gemini。原始图片和缩放副本均不写入永久存储，也不使用 Gemini Files API。

```bash
curl -X POST http://127.0.0.1:8000/api/analysis/ai \
  -F "file=@/path/to/photo.jpg"
```

响应在客观分析字段之外增加：

- `ai_analysis`：场景、构图、光线、色彩、摄影风格和综合点评；所有自然语言内容为中文
- `model`：本次实际调用的模型 ID
- `analysis_status`：结构化输出完成后为 `complete`
- `elapsed_ms`：Gemini 请求耗时

Gemini 返回值必须通过 Pydantic 结构校验；普通文本、不完整输出、拒绝响应和无效 JSON 不会被当作成功结果。应用不会在主模型失败时自动调用备用模型，避免产生未确认的额外调用或费用。

### `POST /api/analysis/recommendations`

使用 `multipart/form-data` 上传字段名为 `file` 的支持图片。接口复用 Phase 3 图片验证、OpenCV 与 EXIF 分析，只运行本地规则引擎，不读取 API Key，也不会调用 Gemini。

```bash
curl -X POST http://127.0.0.1:8000/api/analysis/recommendations \
  -F "file=@/path/to/photo.jpg"
```

响应固定标记 `recommendation_source=rule_based`，包含 `recommendation_id`、provider、整体策略、15 项参数、调整分组、限制说明与生成时间。每项参数记录稳定 `parameter_id`、XMP 字段名、原始值、推荐值、当前值、有效范围、单位、原因、方向、优先级和置信度。

参数范围：

- Exposure：`-5…+5 EV`
- Contrast、Highlights、Shadows、Whites、Blacks：`-100…+100`
- Temperature、Tint、Vibrance、Saturation：`-100…+100`
- Texture、Clarity、Dehaze：`-100…+100`
- Sharpening：`0…150`
- Noise Reduction：`0…100`

当前支持的 JPG、PNG、WEBP 都是已渲染图像，因此 Temperature 使用 `-100…+100` 的相对修正量，不代表 Kelvin。未来支持 RAW 时必须使用独立的绝对色温表示方式。XMP 字段映射已经包含在响应中，但本阶段不生成 XMP 文件。

前后端均启动后，也可验证 Vite 代理：

```bash
curl http://127.0.0.1:5173/api/health
```

## 测试方法

后端：

```bash
cd backend
source .venv/bin/activate
python -m pytest
```

前端静态检查和生产构建：

```bash
cd frontend
npm run lint
npm run build
```

## 环境变量

后端示例变量位于 `backend/.env.example`。本地开发时复制为 `backend/.env` 后修改：

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `APP_ENV` | 应用环境标识 | `development` |
| `CORS_ORIGINS` | 允许的前端来源，多个值用英文逗号分隔 | `http://localhost:5173` |
| `MAX_UPLOAD_SIZE_MB` | 单张分析图片最大上传大小 | `20` |
| `GEMINI_API_KEY` | Google AI Studio API Key，只能填写在本地 `backend/.env` | `replace_with_your_google_ai_studio_key` |
| `GEMINI_MODEL` | 当前调用的 Gemini 模型 | `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODEL` | 未来手动切换用的备用模型；当前不会自动调用 | `gemini-3.1-flash-lite` |
| `GEMINI_LIVE_API_ENABLED` | 真实 API 总开关；最终接入及费用验证前保持关闭 | `false` |
| `GEMINI_FREE_TIER_CONFIRMED` | 确认当前 AI Studio 项目显示为 Free tier 后才设为 `true` | `false` |
| `GEMINI_TIMEOUT_SECONDS` | 单次 Gemini 请求超时 | `60` |
| `GEMINI_MAX_OUTPUT_TOKENS` | 结构化点评输出上限 | `4096` |

`.env` 已被 Git 忽略；只有不含真实密钥的 `.env.example` 可以提交。任何后续 AI API 调用都应由后端执行，禁止将密钥写入前端、提交到 Git 或输出到日志。

## Gemini 免费层与隐私

2026-12-08 核对 Google 官方模型文档时，`gemini-3.8-flash` 和 `gemini-3.1-flash-lite` 均为 Gemini Developer API 稳定模型，支持图像输入和 Structured Outputs，且官方定价页列有 Free tier。免费层仍有每分钟、每日和项目级配额，具体可用额度以 Google AI Studio 中当前项目显示为准；免费层不是无限量或永久免费承诺。API 调用成功也不能证明本次调用未计费。

当前开发阶段必须保持 `GEMINI_LIVE_API_ENABLED=false`。Mock 仅通过后端测试的依赖注入运行，不会向前端伪装为真实分析；没有真实服务时，API 会返回明确的禁用错误。最终启用真实调用前，请在 Google AI Studio 确认项目处于 Free tier，再在本地 `backend/.env` 中设置 `GEMINI_FREE_TIER_CONFIRMED=true`，完成费用验证后才允许将 `GEMINI_LIVE_API_ENABLED` 改为 `true`。应用本身不会启用结算、升级计费或调用 Grounding/Search。备用模型也不会被自动调用。

根据 Google 官方定价说明，免费层提交的内容可能用于改进 Google 产品。请勿上传敏感、私密或未经授权的照片。图片会作为完成视觉分析所必需的 inline 输入发送给 Google，但 PhotoMind AI 不会将图片保存到本地永久目录或额外上传到文件服务。

相关官方资料：[Gemini API 文档](https://ai.google.dev/gemini-api/docs)、[图片理解](https://ai.google.dev/gemini-api/docs/vision)、[Structured Outputs](https://ai.google.dev/gemini-api/docs/structured-output)、[定价](https://ai.google.dev/gemini-api/docs/pricing) 与 [速率限制](https://ai.google.dev/gemini-api/docs/rate-limits)。

