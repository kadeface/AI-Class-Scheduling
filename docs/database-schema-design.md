# 智能排课排场室系�?- PostgreSQL 数据库架构设�?
## 📋 项目概述

**数据库名�?*: `education_management`  
**设计目标**: 支持 K-12 教育管理的统一数据库，集成排课系统和成绩管理系�? 
**技术栈**: PostgreSQL 15+ + TypeORM + TypeScript  

## 🏗�?数据库架构总览

```
education_management
├── 基础管理模块
�?  ├── regions (区域管理)
�?  ├── education_bureaus (教育局)
�?  ├── schools (学校)
�?  └── campuses (校区)
├── 用户管理模块
�?  ├── users (用户)
�?  └── teachers (教师)
├── 教学管理模块
�?  ├── classes (班级)
�?  ├── students (学生)
�?  ├── courses (课程)
�?  └── rooms (教室)
├── 排课管理模块
�?  ├── schedules (排课记录)
�?  ├── scheduling_rules (排课规则)
�?  └── grade_templates (年级模板)
└── 成绩管理模块
    └── grades (成绩记录)
```

## 📊 表结构详细设�?
### 1. 基础管理模块

#### 1.1 区域管理�?(regions)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(100) | 区域名称 | NOT NULL |
| code | VARCHAR(20) | 区域代码 | UNIQUE, NOT NULL |
| level | INTEGER | 区域级别 | 1:省级, 2:市级, 3:区县�?|
| parent_id | UUID | 父级区域ID | FOREIGN KEY |
| description | TEXT | 描述信息 | |
| is_active | BOOLEAN | 是否激�?| DEFAULT true |

#### 1.2 教育局�?(education_bureaus)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(200) | 教育局名称 | NOT NULL |
| code | VARCHAR(50) | 教育局代码 | UNIQUE, NOT NULL |
| region_id | UUID | 所属区域ID | FOREIGN KEY, NOT NULL |
| address | TEXT | 地址 | |
| contact_phone | VARCHAR(20) | 联系电话 | |
| contact_email | VARCHAR(100) | 联系邮箱 | |
| director_name | VARCHAR(50) | 局长姓�?| |

#### 1.3 学校�?(schools)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(200) | 学校名称 | NOT NULL |
| code | VARCHAR(50) | 学校代码 | UNIQUE, NOT NULL |
| education_bureau_id | UUID | 所属教育局ID | FOREIGN KEY, NOT NULL |
| school_type | VARCHAR(20) | 学校类型 | 'primary', 'middle', 'high', 'combined' |
| address | TEXT | 学校地址 | |
| principal_name | VARCHAR(50) | 校长姓名 | |
| established_year | INTEGER | 建校年份 | |

#### 1.4 校区�?(campuses)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(200) | 校区名称 | NOT NULL |
| code | VARCHAR(50) | 校区代码 | NOT NULL |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |
| address | TEXT | 校区地址 | |
| campus_director | VARCHAR(50) | 校区主任 | |
| is_main_campus | BOOLEAN | 是否主校�?| DEFAULT false |

### 2. 用户管理模块

#### 2.1 用户�?(users)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| username | VARCHAR(50) | 用户�?| UNIQUE, NOT NULL |
| password_hash | VARCHAR(255) | 密码哈希 | NOT NULL |
| email | VARCHAR(100) | 邮箱 | UNIQUE, NOT NULL |
| name | VARCHAR(50) | 真实姓名 | NOT NULL |
| role | VARCHAR(20) | 用户角色 | 'admin', 'academic', 'teacher', 'student' |
| avatar_url | VARCHAR(500) | 头像URL | |
| phone | VARCHAR(20) | 手机�?| |
| status | VARCHAR(20) | 用户状�?| 'active', 'inactive', 'suspended' |
| school_id | UUID | 所属学校ID | FOREIGN KEY |

#### 2.2 教师�?(teachers)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| user_id | UUID | 关联用户ID | FOREIGN KEY |
| employee_id | VARCHAR(20) | 工号 | UNIQUE, NOT NULL |
| name | VARCHAR(50) | 教师姓名 | NOT NULL |
| gender | VARCHAR(10) | 性别 | 'male', 'female', 'other' |
| department | VARCHAR(100) | 所属部�?| |
| position | VARCHAR(100) | 职位 | |
| title | VARCHAR(100) | 职称 | |
| max_weekly_hours | INTEGER | 周课时上�?| DEFAULT 20 |
| unavailable_times | JSONB | 不可排课时间 | |
| preferences | JSONB | 排课偏好 | |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |

### 3. 教学管理模块

#### 3.1 班级�?(classes)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(100) | 班级名称 | NOT NULL |
| code | VARCHAR(50) | 班级代码 | NOT NULL |
| grade | VARCHAR(20) | 年级 | NOT NULL |
| class_number | INTEGER | 班级�?| NOT NULL |
| student_count | INTEGER | 学生人数 | DEFAULT 0 |
| head_teacher_id | UUID | 班主任ID | FOREIGN KEY |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |
| academic_year | VARCHAR(20) | 学年 | NOT NULL |
| semester | INTEGER | 学期 | 1, 2 |

#### 3.2 学生�?(students)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| student_id | VARCHAR(20) | 学号 | UNIQUE, NOT NULL |
| name | VARCHAR(50) | 学生姓名 | NOT NULL |
| gender | VARCHAR(10) | 性别 | 'male', 'female', 'other' |
| birth_date | DATE | 出生日期 | |
| class_id | UUID | 所属班级ID | FOREIGN KEY, NOT NULL |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |
| enrollment_date | DATE | 入学日期 | |

#### 3.3 课程�?(courses)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(100) | 课程名称 | NOT NULL |
| code | VARCHAR(50) | 课程代码 | UNIQUE, NOT NULL |
| subject | VARCHAR(50) | 学科 | NOT NULL |
| grade | VARCHAR(20) | 适用年级 | NOT NULL |
| weekly_hours | INTEGER | 周课时数 | NOT NULL |
| priority | VARCHAR(20) | 课程优先�?| 'core', 'elective', 'activity' |
| requires_continuous | BOOLEAN | 是否需要连续排�?| DEFAULT false |
| continuous_hours | INTEGER | 连续课时�?| |
| preferred_time_slots | JSONB | 偏好时间�?| |
| avoid_time_slots | JSONB | 避免时间�?| |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |

#### 3.4 教室�?(rooms)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(100) | 教室名称 | NOT NULL |
| code | VARCHAR(50) | 教室代码 | UNIQUE, NOT NULL |
| room_type | VARCHAR(50) | 教室类型 | 'classroom', 'lab', 'gym', 'library' |
| capacity | INTEGER | 容量 | NOT NULL |
| floor | INTEGER | 楼层 | |
| building | VARCHAR(100) | 建筑名称 | |
| equipment | JSONB | 设备信息 | |
| special_requirements | TEXT | 特殊要求 | |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |

### 4. 排课管理模块

#### 4.1 排课记录�?(schedules)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| academic_year | VARCHAR(20) | 学年 | NOT NULL |
| semester | INTEGER | 学期 | 1, 2 |
| class_id | UUID | 班级ID | FOREIGN KEY, NOT NULL |
| course_id | UUID | 课程ID | FOREIGN KEY, NOT NULL |
| teacher_id | UUID | 教师ID | FOREIGN KEY, NOT NULL |
| room_id | UUID | 教室ID | FOREIGN KEY, NOT NULL |
| day_of_week | INTEGER | 星期�?| 1-7 (周一到周�? |
| period | INTEGER | 第几节课 | 1-8 |
| week_type | VARCHAR(20) | 周次类型 | 'all', 'odd', 'even' |
| start_date | DATE | 开始日�?| |
| end_date | DATE | 结束日期 | |
| status | VARCHAR(20) | 状�?| 'active', 'inactive', 'cancelled' |

#### 4.2 排课规则�?(scheduling_rules)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| name | VARCHAR(100) | 规则名称 | NOT NULL |
| rule_type | VARCHAR(50) | 规则类型 | 'time', 'teacher', 'room', 'course' |
| conditions | JSONB | 规则条件 | NOT NULL |
| priority | INTEGER | 优先�?| DEFAULT 1 |
| is_hard_constraint | BOOLEAN | 是否硬约�?| DEFAULT true |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |

#### 4.3 年级模板�?(grade_templates)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| grade | VARCHAR(20) | 年级 | NOT NULL |
| name | VARCHAR(100) | 模板名称 | NOT NULL |
| description | TEXT | 描述 | |
| courses | JSONB | 课程配置 | NOT NULL |
| is_default | BOOLEAN | 是否默认模板 | DEFAULT false |
| created_by | VARCHAR(50) | 创建�?| NOT NULL |
| school_id | UUID | 所属学校ID | FOREIGN KEY, NOT NULL |

### 5. 成绩管理模块

#### 5.1 成绩记录�?(grades)
| 字段 | 类型 | 说明 | 约束 |
|------|------|------|------|
| id | UUID | 主键 | PRIMARY KEY |
| student_id | UUID | 学生ID | FOREIGN KEY, NOT NULL |
| course_id | UUID | 课程ID | FOREIGN KEY, NOT NULL |
| teacher_id | UUID | 教师ID | FOREIGN KEY, NOT NULL |
| exam_type | VARCHAR(50) | 考试类型 | 'midterm', 'final', 'quiz', 'homework' |
| score | DECIMAL(5,2) | 分数 | |
| max_score | DECIMAL(5,2) | 满分 | DEFAULT 100 |
| grade_level | VARCHAR(10) | 等级 | 'A', 'B', 'C', 'D', 'F' |
| exam_date | DATE | 考试日期 | |
| semester | INTEGER | 学期 | 1, 2 |
| academic_year | VARCHAR(20) | 学年 | NOT NULL |

## 🔗 表关系图

```mermaid
erDiagram
    regions ||--o{ education_bureaus : "belongs to"
    education_bureaus ||--o{ schools : "manages"
    schools ||--o{ campuses : "has"
    schools ||--o{ users : "employs"
    schools ||--o{ teachers : "employs"
    schools ||--o{ classes : "has"
    schools ||--o{ courses : "offers"
    schools ||--o{ rooms : "has"
    
    users ||--o| teachers : "is"
    teachers ||--o{ classes : "teaches"
    classes ||--o{ students : "contains"
    
    classes ||--o{ schedules : "has"
    courses ||--o{ schedules : "scheduled"
    teachers ||--o{ schedules : "teaches"
    rooms ||--o{ schedules : "used by"
    
    students ||--o{ grades : "receives"
    courses ||--o{ grades : "graded for"
    teachers ||--o{ grades : "grades"
```

## 📈 性能优化设计

### 索引策略
- **主键索引**: 所有表使用 UUID 主键
- **唯一索引**: 用户名、邮箱、工号等唯一字段
- **复合索引**: 多字段查询优�?- **外键索引**: 所有外键字段建立索�?
### 查询优化
- **分区策略**: 按学�?学期分区排课�?- **JSONB 字段**: 灵活存储配置和偏好数�?- **触发�?*: 自动维护更新时间�?
## 🔒 安全设计

### 数据完整�?- **外键约束**: 确保数据引用完整�?- **检查约�?*: 枚举值和范围验证
- **唯一约束**: 防止重复数据

### 权限控制
- **行级安全**: 基于学校的数据隔�?- **角色权限**: 不同角色的数据访问控�?- **审计日志**: 关键操作记录

## 🚀 扩展性设�?
### 多租户支�?- **学校隔离**: 所有数据按学校隔离
- **校区支持**: 支持多校区管�?- **学年管理**: 支持多学年数据并�?
### 未来扩展
- **成绩分析**: 预留成绩管理模块
- **家长�?*: 预留家长相关功能
- **移动�?*: 支持移动设备访问

## 📝 使用说明

### 数据库初始化
```sql
-- 执行完整的数据库架构
\i database-schema-postgresql.sql
```

### 数据迁移
```bash
# �?MongoDB 迁移数据
npm run migrate-to-postgres
```

### 连接测试
```bash
# 测试数据库连�?npm run test-simple
```

---

**设计完成时间**: 2024-01-15  
**版本**: 1.0.0  
**状�?*: �?已完�
