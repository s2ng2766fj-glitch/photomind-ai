# PhotoMind AI

PhotoMind AI 是一个面向摄影工作流的智能分析与后期辅助 Web 应用。本仓库当前为 **V0.1.0 / Phase 3 图片处理与计算机视觉分析基础**，包含响应式摄影工作台、内存图片处理、OpenCV 客观指标、EXIF 提取和真实后端健康状态。AI 摄影点评、照片效果渲染、持久化历史和 XMP 导出等业务功能尚未实现。

## 技术栈

- 前端：React、TypeScript、Vite、Tailwind CSS、React Router、Lucide、ESLint
- 后端：Python、FastAPI、Pydantic、Uvicorn、Pillow、OpenCV、NumPy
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

- `/`：Dashboard
- `/analysis`：照片上传、预览、OpenCV 指标与 EXIF 元数据
- `/studio`：本地 Lightroom 风格参数交互工作台
- `/history`：历史搜索、日期筛选和真实空状态
- `/settings`：应用信息、外观和真实 API 连接状态

常用命令：

```bash
npm run lint
npm run build
npm run preview
```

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
| `AI_API_KEY` | 后续后端 AI 服务使用的密钥占位符 | `replace_with_your_api_key` |

`.env` 已被 Git 忽略；只有不含真实密钥的 `.env.example` 可以提交。任何后续 AI API 调用都应由后端执行，禁止将密钥写入前端、提交到 Git 或输出到日志。

