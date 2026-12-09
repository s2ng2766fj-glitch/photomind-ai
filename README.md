# PhotoMind AI

PhotoMind AI 是一个面向摄影工作流的智能分析与后期辅助 Web 应用。本仓库当前为 **V0.1.0 / Phase 6 实时后期预览**，包含响应式摄影工作台、内存图片处理、OpenCV 客观指标、EXIF 提取、智谱视觉分析服务、离线规则参数建议和浏览器 Canvas 后期预览。实时视觉分析默认关闭。

## 功能冻结

Phase 6 验收后冻结功能范围。后续维护限于 Bug 修复、部署适配、安全检查和必要的 UI 兼容性修复。XMP 导出、新增 AI 能力、图像处理功能和业务模块均退出开发计划。

## 技术栈

- 前端：React、TypeScript、Vite、Tailwind CSS、React Router、Lucide、ESLint
- 后端：Python、FastAPI、Pydantic、Uvicorn、Pillow、OpenCV、NumPy、HTTPX2
- 在线 AI：智谱 Chat Completions API，模型 `glm-4.6v-flash`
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
- `/#/analysis`：照片上传、预览、智谱摄影点评、OpenCV 指标与 EXIF 元数据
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

公开入口为 [PhotoMind AI](https://s2ng2766fj-glitch.github.io/photomind-ai/)。GitHub Pages 托管前端，Render Starter 单实例运行 FastAPI，提供健康检查、OpenCV 与 EXIF 分析及后期规则建议。

GitHub Actions 仓库变量 `VITE_API_BASE_URL` 的值为 `https://photomind-ai-backend.onrender.com/api`。Render 的 `CORS_ORIGINS` 设为 `https://s2ng2766fj-glitch.github.io`。工作流在前端构建时读取 API 地址，更改地址后需重新发布。`render.yaml` 记录了后端部署配置。

公开站点默认使用 `/api/analysis`，展示客观测量。实时视觉分析默认关闭。

## 公共 API 防护

图片分析、规则建议和启用后的 AI 分析使用 Redis 共享限流；配置 `REDIS_URL` 才会启用服务。Redis 不可用时，受限端点会安全拒绝请求，不会跳过限额。AI 另有 IP/全局每日调用额度，且每日额度在发起智谱请求前原子预留，失败尝试也计入额度。

默认限制为：图片分析每 IP 10 次/分钟、30 次/小时；规则建议每 IP 6 次/分钟、20 次/小时；AI 每 IP 2 次/分钟、10 次/小时、10 次/UTC 自然日，所有用户合计 20 次/UTC 自然日。图片分析与规则建议共用最多 2 个并发槽，AI 最多 1 个并发槽。上传仍限制 20 MB/张、50 MP 解码像素，AI 视觉输入仍限制为 3.5 MB JPEG。分析请求端到端上限为 90 秒；不自动重试智谱请求。

在 Render 设置 `REDIS_URL` 为受控 Redis 实例提供的私密连接 URL。客户端 IP 默认使用 TCP 直连对端地址；`X-Forwarded-For` 默认不可信。只有核实 Render 实际代理来源 IP/CIDR 后，才能通过 `TRUSTED_PROXY_CIDRS` 显式配置受信代理网络；不要使用 `0.0.0.0/0` 或 `*`。在可信代理 CIDR 未配置前，服务可能将代理地址作为客户端身份，因此各访问者可能共享同一限额，但不会因此绕过限额。

Render Blueprint 明确以一个 Uvicorn Worker 运行，进程内并发槽只保护该实例。部署多个实例时，每个实例仍各自有 2/1 并发槽；Redis 限流与 AI 每日额度保持共享，但并发上限将按实例数放大。若将来扩容，需增加跨实例并发协调或相应容量规划。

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

接收与 `/api/analysis` 相同的 `multipart/form-data` 图片，默认上传上限 20 MB。后端沿用 OpenCV 和 EXIF 分析，校正方向后生成最长边 2048 px、编码前最大 3.5 MB 的 JPEG 内存副本。启用后，后端将图片的 Base64、OpenCV 指标和 EXIF 发送给智谱。
```bash
curl -X POST http://127.0.0.1:8000/api/analysis/ai \
  -F "file=@/path/to/photo.jpg"
```

响应在客观分析字段之外增加：

- `ai_analysis`：场景、构图、光线、色彩、摄影风格和综合点评；所有自然语言内容为中文
- `model`：本次实际调用的模型 ID
- `analysis_status`：结构化输出完成后为 `complete`
- `elapsed_ms`：智谱请求耗时

模型输出通过严格的 Pydantic 校验后才成为摄影点评。不完整输出、拒绝响应和不符合 Schema 的 JSON 会返回明确错误。

### `POST /api/analysis/recommendations`

使用 `multipart/form-data` 上传字段名为 `file` 的支持图片。接口复用 Phase 3 图片验证、OpenCV 与 EXIF 分析，只运行本地规则引擎，不读取 API Key，也不会调用在线视觉模型。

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
npm run test:render
npm exec -- tsc -b
npm run build
```

Studio 浏览器回归测试使用独立目录安装 Playwright，需启动本地 FastAPI 和 Vite。Vite 测试端口默认为 5178，可通过 `STUDIO_URL` 覆盖。

```bash
# 在仓库根目录执行。另开终端运行后端和 npm run dev -- --port 5178
qa_dir="$(mktemp -d)"
backend/.venv/bin/python frontend/tests/preview_fixtures.py "$qa_dir"
npm install --prefix "$qa_dir" --no-save playwright
"$qa_dir/node_modules/.bin/playwright" install chromium webkit
cd frontend
PLAYWRIGHT_MODULE="$qa_dir/node_modules/playwright" PREVIEW_FIXTURES="$qa_dir" npm run test:browser
```

## 环境变量

后端示例变量位于 `backend/.env.example`。本地开发时复制为 `backend/.env` 后修改：

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `APP_ENV` | 应用环境标识 | `development` |
| `CORS_ORIGINS` | 允许的前端来源，多个值用英文逗号分隔 | `http://localhost:5173` |
| `MAX_UPLOAD_SIZE_MB` | 单张分析图片最大上传大小 | `20` |
| `REDIS_URL` | 共享限流 Redis 私密连接 URL；受限 API 必需 | `redis://replace_with_managed_redis_url` |
| `TRUSTED_PROXY_CIDRS` | 明确核实后的可信反向代理网段；留空则忽略转发头 | 留空 |
| `ANALYSIS_MAX_CONCURRENT` | 单 Worker 内图片分析/规则建议共享并发上限 | `2` |
| `AI_MAX_CONCURRENT` | 单 Worker 内 AI 分析并发上限 | `1` |
| `ANALYSIS_REQUEST_TIMEOUT_SECONDS` | 图片分析端到端处理时限 | `90` |
| `ANALYSIS_IP_PER_MINUTE` / `ANALYSIS_IP_PER_HOUR` | 普通图片分析每 IP 频率限制 | `10` / `30` |
| `RECOMMENDATIONS_IP_PER_MINUTE` / `RECOMMENDATIONS_IP_PER_HOUR` | 规则建议每 IP 频率限制 | `6` / `20` |
| `AI_IP_PER_MINUTE` / `AI_IP_PER_HOUR` | AI 接口每 IP 频率限制 | `2` / `10` |
| `AI_IP_PER_DAY` / `AI_GLOBAL_PER_DAY` | AI 每 IP / 全局 UTC 自然日调用上限 | `10` / `20` |
| `ZHIPU_API_KEY` | 后端智谱平台 API Key | `replace_with_your_zhipu_api_key` |
| `ZHIPU_MODEL` | 智谱视觉模型 ID | `glm-4.6v-flash` |
| `ZHIPU_BASE_URL` | 官方 API 基础地址，也兼容完整 Chat Completions 地址 | `https://open.bigmodel.cn/api/paas/v4` |
| `ZHIPU_LIVE_API_ENABLED` | 后端真实请求总开关 | `false` |
| `ZHIPU_TIMEOUT_SECONDS` | 单次请求时间上限 | `60` |
| `ZHIPU_MAX_OUTPUT_TOKENS` | 单条点评的输出上限 | `4096` |
| `VITE_ENABLE_AI_ANALYSIS` | 前端构建时选用 AI 分析接口 | `false` |

### 启用智谱视觉分析

- 本地在已被 Git 忽略的 `backend/.env` 填写 `ZHIPU_API_KEY`。授权启用时设 `ZHIPU_LIVE_API_ENABLED=true`，用上面的 `--env-file .env` 命令重启后端。设置 `VITE_ENABLE_AI_ANALYSIS=true npm run dev` 启动前端。密钥只配置在后端。
- 生产环境在 Render 后端服务的 **Environment** 页面配置 `ZHIPU_API_KEY`。授权启用后再设 `ZHIPU_LIVE_API_ENABLED=true` 并重新部署后端。需要在公开网页开启入口时，在 GitHub Actions 仓库 **Variables** 设 `VITE_ENABLE_AI_ANALYSIS=true`，随后重新运行 Pages 工作流。
- 公开 API 启用后，能访问后端的访客可以触发视觉分析。浏览器会提示照片副本与分析数据将发送给智谱。测试桩仅在自动化测试中使用。服务禁用或 Key 缺失时，接口返回明确错误。

智谱官方文档说明 `response_format` 仅支持 GLM-5.3 系列及以上。GLM-4.6V-Flash 使用 Prompt 提供 JSON Schema，后端验证返回 JSON。旧 Gemini 实现与回归测试保留为历史参考，应用路由只实例化智谱服务。 [GLM-4.6V-Flash](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.6v-flash) · [GLM-4.6V 图片输入](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-4.6v)
