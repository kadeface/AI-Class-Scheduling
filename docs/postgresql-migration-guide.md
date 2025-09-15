# PostgreSQL 统一数据库迁移指�?
## 📋 项目概述

### 迁移目标
将智能排课系统从 MongoDB 迁移�?PostgreSQL，实现与成绩管理系统的数据库统一�?
### 迁移范围
- 数据模型迁移（Mongoose �?TypeORM�?- 数据库连接配置更�?- 排课算法代码适配
- API 控制器代码更�?- 依赖包清理和更新

### 迁移优势
- 与成绩管理系统共享同一数据�?- 提高数据一致性和系统集成�?- 降低系统维护成本
- 支持复杂的关系型查询

## 🏗�?技术架�?
### 数据库架�?```
PostgreSQL (education_management)
├── 基础管理
�?  ├── regions (区域管理)
�?  ├── education_bureaus (教育局)
�?  ├── schools (学校)
�?  └── campuses (校区)
├── 用户管理
�?  ├── users (用户)
�?  └── teachers (教师)
├── 教学管理
�?  ├── classes (班级)
�?  ├── students (学生)
�?  ├── courses (课程)
�?  └── rooms (教室)
├── 排课管理
�?  └── schedules (排课记录)
└── 成绩管理
    └── grades (成绩记录)
```

### 技术栈
- **数据�?*: PostgreSQL 15+
- **ORM**: TypeORM
- **语言**: TypeScript
- **框架**: Express.js

## 📝 迁移步骤

### 阶段1: 数据库配置和实体创建
- [ ] 1.1 创建 PostgreSQL 数据库配�?- [ ] 1.2 设计数据库表结构
- [ ] 1.3 创建 TypeORM 实体
- [ ] 1.4 配置数据库连�?- [ ] 1.5 测试数据库连�?
### 阶段2: 排课算法代码迁移
- [ ] 2.1 迁移排课服务�?- [ ] 2.2 更新排课引擎
- [ ] 2.3 迁移约束检查器
- [ ] 2.4 更新评分优化�?- [ ] 2.5 测试排课算法

### 阶段3: API 控制器迁�?- [ ] 3.1 迁移用户管理 API
- [ ] 3.2 迁移班级管理 API
- [ ] 3.3 迁移课程管理 API
- [ ] 3.4 迁移排课管理 API
- [ ] 3.5 迁移统计查询 API

### 阶段4: 代码清理和优�?- [ ] 4.1 移除 MongoDB 依赖
- [ ] 4.2 清理 Mongoose 相关代码
- [ ] 4.3 更新 package.json
- [ ] 4.4 优化数据库查�?- [ ] 4.5 更新文档和注�?
## 🔧 详细实施指南

### 1. 数据库配�?
#### 1.1 创建数据库配�?```typescript
// backend/src/config/database.ts
import { DataSource } from 'typeorm';
import dotenv from 'dotenv';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  username: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'password',
  database: process.env.POSTGRES_DB || 'education_management',
  synchronize: process.env.NODE_ENV === 'development',
  logging: process.env.NODE_ENV === 'development',
  entities: [__dirname + '/../entities/*.ts'],
  migrations: [__dirname + '/../migrations/*.ts'],
  subscribers: [__dirname + '/../subscribers/*.ts'],
});

export const connectDatabase = async (): Promise<void> => {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    console.log('�?PostgreSQL数据库连接成�?);
  } catch (error) {
    console.error('�?PostgreSQL数据库连接失�?', error);
    process.exit(1);
  }
};
```

#### 1.2 环境变量配置
```env
# .env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=password
POSTGRES_DB=education_management
NODE_ENV=development
```

### 2. 实体模型创建

#### 2.1 基础实体示例
```typescript
// backend/src/entities/User.ts
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { School } from './School';

export enum UserRole {
  ADMIN = 'admin',
  ACADEMIC = 'academic',
  TEACHER = 'teacher'
}

@Entity('users')
@Index(['schoolId', 'username'], { unique: true })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 50 })
  username: string;

  @Column({ length: 255 })
  password: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.TEACHER
  })
  role: UserRole;

  @Column({ length: 50 })
  name: string;

  @Column({ length: 20, nullable: true })
  employeeId?: string;

  @Column({ length: 100, nullable: true })
  email?: string;

  @Column({ length: 20, nullable: true })
  phone?: string;

  @Column({ length: 100, nullable: true })
  department?: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  lastLogin?: Date;

  @Column({ nullable: true })
  schoolId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => School, { nullable: true })
  @JoinColumn({ name: 'schoolId' })
  school?: School;
}
```

### 3. 服务层迁�?
#### 3.1 排课服务迁移
```typescript
// backend/src/services/scheduling/scheduling-service.ts
import { AppDataSource } from '../../config/database';
import { Schedule } from '../../entities/Schedule';
import { Class } from '../../entities/Class';
import { Course } from '../../entities/Course';
import { Teacher } from '../../entities/Teacher';
import { Room } from '../../entities/Room';

export class SchedulingService {
  private scheduleRepository = AppDataSource.getRepository(Schedule);
  private classRepository = AppDataSource.getRepository(Class);
  private courseRepository = AppDataSource.getRepository(Course);
  private teacherRepository = AppDataSource.getRepository(Teacher);
  private roomRepository = AppDataSource.getRepository(Room);

  async createSchedule(scheduleData: any) {
    const schedule = this.scheduleRepository.create(scheduleData);
    return await this.scheduleRepository.save(schedule);
  }

  async getSchedulesByClass(classId: string) {
    return await this.scheduleRepository.find({
      where: { classId },
      relations: ['course', 'teacher', 'room']
    });
  }

  async getAvailableTeachers(courseId: string, timeSlot: any) {
    return await this.teacherRepository
      .createQueryBuilder('teacher')
      .where('teacher.subjects @> :subject', { subject: `["${courseId}"]` })
      .andWhere('teacher.isActive = :isActive', { isActive: true })
      .getMany();
  }
}
```

### 4. API 控制器迁�?
#### 4.1 控制器示�?```typescript
// backend/src/controllers/scheduling-controller.ts
import { Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Schedule } from '../entities/Schedule';

export class SchedulingController {
  private scheduleRepository = AppDataSource.getRepository(Schedule);

  async createSchedule(req: Request, res: Response) {
    try {
      const schedule = this.scheduleRepository.create(req.body);
      const result = await this.scheduleRepository.save(schedule);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getSchedules(req: Request, res: Response) {
    try {
      const { classId, teacherId, courseId } = req.query;
      const where: any = {};
      
      if (classId) where.classId = classId;
      if (teacherId) where.teacherId = teacherId;
      if (courseId) where.courseId = courseId;

      const schedules = await this.scheduleRepository.find({
        where,
        relations: ['class', 'teacher', 'course', 'room']
      });

      res.json({ success: true, data: schedules });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}
```

## 🧪 测试策略

### 单元测试
- 实体模型测试
- 服务层测�?- 控制器测�?
### 集成测试
- 数据库连接测�?- API 接口测试
- 排课算法测试

### 性能测试
- 数据库查询性能测试
- 并发访问测试
- 内存使用测试

## 📦 依赖管理

### 新增依赖
```json
{
  "dependencies": {
    "typeorm": "^0.3.17",
    "pg": "^8.11.3"
  },
  "devDependencies": {
    "@types/pg": "^8.10.9"
  }
}
```

### 移除依赖
- mongoose
- @types/mongoose
- mongodb

## 🚀 部署指南

### 开发环�?1. 安装 PostgreSQL 15+
2. 创建数据�?`education_management`
3. 配置环境变量
4. 运行数据库迁�?5. 启动应用服务

### 生产环境
1. 配置 PostgreSQL 集群
2. 设置数据库备�?3. 配置监控告警
4. 部署应用服务

## 📊 监控和维�?
### 性能监控
- 数据库连接池监控
- 查询性能监控
- 内存使用监控

### 日志管理
- 应用日志记录
- 数据库日志记�?- 错误日志分析

### 备份策略
- 定期数据备份
- 增量备份
- 灾难恢复计划

## 🔍 故障排除

### 常见问题
1. **数据库连接失�?*
   - 检�?PostgreSQL 服务状�?   - 验证连接参数
   - 检查防火墙设置

2. **实体映射错误**
   - 检查实体装饰器
   - 验证字段类型
   - 检查关联关�?
3. **查询性能问题**
   - 添加数据库索�?   - 优化查询语句
   - 检查数据量

### 调试工具
- PostgreSQL 查询分析�?- TypeORM 日志
- 应用性能监控

## 📚 参考资�?
- [TypeORM 官方文档](https://typeorm.io/)
- [PostgreSQL 官方文档](https://www.postgresql.org/docs/)
- [Node.js PostgreSQL 驱动](https://node-postgres.com/)

---

**注意**: 本迁移指南基于现有代码结构，实际实施时请根据具体情况进行调整�
