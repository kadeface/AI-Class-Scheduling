# 智能排课排场室系�?(K-12�?

## 项目简�?
本项目是一款面向小学、初中、高中（K-12）场景的智能排课与场室管理系统，旨在通过自动化与可视化手段，极大提升教务管理效率�?

## 技术栈
- **前端**: Next.js + React + TypeScript + Radix UI + Tailwind CSS + Framer Motion
- **后端**: Node.js + Express.js + TypeScript
- **API**: RESTful 风格
- **数据�?*: MongoDB
- **算法**: 约束满足问题(CSP) + 智能启发式优�?

## 核心功能

### 🎯 智能排课算法
- **混合算法策略**: 约束传播 + 回溯搜索 + 局部优�?
- **硬约束处�?*: 教师/班级/教室时间冲突检�?
- **软约束优�?*: 教师偏好、课程分布、连续排课优�?
- **性能保证**: 支持大规模排课（30+班级），执行时间 < 5分钟

### 📊 管理功能
- **基础数据管理**: 用户、教师、班级、课程、教室管�?
- **教学计划配置**: 班级课程安排、教师分配、时间偏好设�?
- **排课规则设置**: 时间约束、教师约束、教室约束、课程规�?
- **课表生成与调�?*: 一键自动排课、手动调整、冲突检�?

### 🔧 技术特�?
- **实时进度反馈**: 排课过程可视�?
- **异步任务处理**: 支持长时间运行的排课任务
- **结果验证**: 自动冲突检测和质量评估
- **多种配置**: 快�?均衡/精细三种排课模式

## 项目结构
```
/
├── frontend/              # Next.js前端应用
�?  ├── src/app/          # App Router页面
�?  ├── src/components/   # UI组件�?
�?  └── src/lib/         # 工具函数
├── backend/               # Express.js后端应用
�?  ├── src/models/       # 数据模型
�?  ├── src/controllers/  # 控制�?
�?  ├── src/services/     # 业务服务
�?  �?  └── scheduling/   # 排课算法核心
�?  └── src/routes/      # API路由
├── docs/                 # 项目文档
├── README.md             # 项目说明
└── .cursorrules         # Cursor开发规�?
```

## 🚀 快速开�?

### 📋 系统要求
- Node.js >= 18.0.0
- npm >= 8.0.0  
- MongoDB >= 6.0

### 🛠�?安装指南
详细的安装说明请查看：[完整安装指南](./INSTALL.md)

### �?快速安装（macOS�?
```bash
# 1. 克隆项目
git clone <your-repository-url>
cd AI-Class-Scheduling

# 2. 运行快速安装脚�?
chmod +x quick-install.sh
./quick-install.sh
```

### 🔧 手动安装
```bash
# 1. 安装依赖
npm install

# 2. 启动开发环�?
npm run dev

# 3. 访问应用
# 前端: http://localhost:3000
# 后端: http://localhost:3001
```

### 📊 数据库初始化（首次使用）
```bash
npm run init-db --workspace=backend
npm run create-default-rules --workspace=backend
npm run create-test-data --workspace=backend
```

## 排课算法使用

### API 接口

#### 启动排课任务
```http
POST /api/scheduling/start
Content-Type: application/json

{
  "academicYear": "2024-2025",
  "semester": 1,
  "classIds": ["班级ID1", "班级ID2"],
  "algorithmConfig": {
    "maxIterations": 10000,
    "timeLimit": 300
  }
}
```

#### 查询任务状�?
```http
GET /api/scheduling/tasks/{taskId}
```

#### 验证排课结果
```http
POST /api/scheduling/validate
Content-Type: application/json

{
  "academicYear": "2024-2025",
  "semester": 1
}
```

### 性能指标
- **小规模排�?*(2-5个班�?: < 10�? 成功�?> 95%
- **中等规模排课**(6-15个班�?: < 60�? 成功�?> 90%
- **大规模排�?*(16-30个班�?: < 300�? 成功�?> 85%

## 开发规�?
请严格遵�?`.cursorrules` 中定义的开发规范�?

## 项目文档
- [PRD 产品需求文档](./docs/PRD.md)
- [任务列表](./docs/task-list.json)
- [技术栈规范](./docs/tech-stack.md)
