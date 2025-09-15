-- =====================================================
-- 智能排课排场室系统 (K-12版) - PostgreSQL 数据库架构
-- 数据库名称: education_management
-- 创建时间: 2024-01-15
-- 版本: 1.0.0
-- =====================================================

-- 设置数据库参数
SET client_encoding = 'UTF8';
SET timezone = 'Asia/Shanghai';

-- =====================================================
-- 1. 基础管理模块
-- =====================================================

-- 区域管理表
CREATE TABLE regions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    level INTEGER NOT NULL DEFAULT 1, -- 1: 省级, 2: 市级, 3: 区县级
    parent_id UUID REFERENCES regions(id),
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 教育局表
CREATE TABLE education_bureaus (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    region_id UUID NOT NULL REFERENCES regions(id),
    address TEXT,
    contact_phone VARCHAR(20),
    contact_email VARCHAR(100),
    director_name VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 学校表
CREATE TABLE schools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    education_bureau_id UUID NOT NULL REFERENCES education_bureaus(id),
    school_type VARCHAR(20) NOT NULL, -- 'primary', 'middle', 'high', 'combined'
    address TEXT,
    contact_phone VARCHAR(20),
    contact_email VARCHAR(100),
    principal_name VARCHAR(50),
    established_year INTEGER,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 校区表
CREATE TABLE campuses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    code VARCHAR(50) NOT NULL,
    school_id UUID NOT NULL REFERENCES schools(id),
    address TEXT,
    contact_phone VARCHAR(20),
    campus_director VARCHAR(50),
    is_main_campus BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(school_id, code)
);

-- =====================================================
-- 2. 用户管理模块
-- =====================================================

-- 用户表
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(50) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'academic', 'teacher', 'student')),
    avatar_url VARCHAR(500),
    phone VARCHAR(20),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    last_login_at TIMESTAMP WITH TIME ZONE,
    school_id UUID REFERENCES schools(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 教师表
CREATE TABLE teachers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    employee_id VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(50) NOT NULL,
    gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    birth_date DATE,
    phone VARCHAR(20),
    email VARCHAR(100),
    department VARCHAR(100),
    position VARCHAR(100), -- 职位
    title VARCHAR(100), -- 职称
    hire_date DATE,
    max_weekly_hours INTEGER DEFAULT 20, -- 周课时上限
    unavailable_times JSONB, -- 不可排课时间
    preferences JSONB, -- 排课偏好
    school_id UUID NOT NULL REFERENCES schools(id),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 3. 教学管理模块
-- =====================================================

-- 班级表
CREATE TABLE classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    grade VARCHAR(20) NOT NULL, -- 年级
    class_number INTEGER NOT NULL, -- 班级号
    student_count INTEGER DEFAULT 0,
    head_teacher_id UUID REFERENCES teachers(id),
    school_id UUID NOT NULL REFERENCES schools(id),
    campus_id UUID REFERENCES campuses(id),
    academic_year VARCHAR(20) NOT NULL,
    semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(school_id, code, academic_year, semester)
);

-- 学生表
CREATE TABLE students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(50) NOT NULL,
    gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    birth_date DATE,
    phone VARCHAR(20),
    email VARCHAR(100),
    class_id UUID NOT NULL REFERENCES classes(id),
    school_id UUID NOT NULL REFERENCES schools(id),
    enrollment_date DATE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 课程表
CREATE TABLE courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    subject VARCHAR(50) NOT NULL, -- 学科
    grade VARCHAR(20) NOT NULL, -- 适用年级
    weekly_hours INTEGER NOT NULL, -- 周课时数
    priority VARCHAR(20) DEFAULT 'core' CHECK (priority IN ('core', 'elective', 'activity')),
    requires_continuous BOOLEAN DEFAULT false, -- 是否需要连续排课
    continuous_hours INTEGER, -- 连续课时数
    preferred_time_slots JSONB, -- 偏好时间段
    avoid_time_slots JSONB, -- 避免时间段
    description TEXT,
    school_id UUID NOT NULL REFERENCES schools(id),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(school_id, code)
);

-- 教室表
CREATE TABLE rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    room_type VARCHAR(50) NOT NULL, -- 'classroom', 'lab', 'gym', 'library', 'office'
    capacity INTEGER NOT NULL, -- 容量
    floor INTEGER,
    building VARCHAR(100),
    equipment JSONB, -- 设备信息
    special_requirements TEXT, -- 特殊要求
    school_id UUID NOT NULL REFERENCES schools(id),
    campus_id UUID REFERENCES campuses(id),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(school_id, code)
);

-- =====================================================
-- 4. 排课管理模块
-- =====================================================

-- 排课记录表
CREATE TABLE schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year VARCHAR(20) NOT NULL,
    semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
    class_id UUID NOT NULL REFERENCES classes(id),
    course_id UUID NOT NULL REFERENCES courses(id),
    teacher_id UUID NOT NULL REFERENCES teachers(id),
    room_id UUID NOT NULL REFERENCES rooms(id),
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 7), -- 1-7 (周一到周日)
    period INTEGER NOT NULL CHECK (period BETWEEN 1 AND 8), -- 第几节课
    week_type VARCHAR(20) DEFAULT 'all' CHECK (week_type IN ('all', 'odd', 'even')), -- 周次类型
    start_date DATE, -- 开始日期
    end_date DATE, -- 结束日期
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'cancelled')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 排课规则表
CREATE TABLE scheduling_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    rule_type VARCHAR(50) NOT NULL, -- 'time', 'teacher', 'room', 'course'
    conditions JSONB NOT NULL, -- 规则条件
    priority INTEGER DEFAULT 1, -- 优先级
    is_hard_constraint BOOLEAN DEFAULT true, -- 是否硬约束
    is_active BOOLEAN DEFAULT true,
    school_id UUID NOT NULL REFERENCES schools(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 年级课程模板表
CREATE TABLE grade_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grade VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    courses JSONB NOT NULL, -- 课程配置
    is_default BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_by VARCHAR(50) NOT NULL,
    school_id UUID NOT NULL REFERENCES schools(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 5. 成绩管理模块 (为未来集成预留)
-- =====================================================

-- 成绩记录表
CREATE TABLE grades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id),
    course_id UUID NOT NULL REFERENCES courses(id),
    teacher_id UUID NOT NULL REFERENCES teachers(id),
    exam_type VARCHAR(50) NOT NULL, -- 'midterm', 'final', 'quiz', 'homework'
    score DECIMAL(5,2), -- 分数
    max_score DECIMAL(5,2) DEFAULT 100, -- 满分
    grade_level VARCHAR(10), -- 'A', 'B', 'C', 'D', 'F'
    exam_date DATE,
    semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
    academic_year VARCHAR(20) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 6. 索引创建
-- =====================================================

-- 用户表索引
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_school_id ON users(school_id);

-- 教师表索引
CREATE INDEX idx_teachers_employee_id ON teachers(employee_id);
CREATE INDEX idx_teachers_school_id ON teachers(school_id);
CREATE INDEX idx_teachers_user_id ON teachers(user_id);

-- 班级表索引
CREATE INDEX idx_classes_school_id ON classes(school_id);
CREATE INDEX idx_classes_grade ON classes(grade);
CREATE INDEX idx_classes_academic_year ON classes(academic_year);
CREATE INDEX idx_classes_head_teacher ON classes(head_teacher_id);

-- 学生表索引
CREATE INDEX idx_students_student_id ON students(student_id);
CREATE INDEX idx_students_class_id ON students(class_id);
CREATE INDEX idx_students_school_id ON students(school_id);

-- 课程表索引
CREATE INDEX idx_courses_school_id ON courses(school_id);
CREATE INDEX idx_courses_subject ON courses(subject);
CREATE INDEX idx_courses_grade ON courses(grade);

-- 教室表索引
CREATE INDEX idx_rooms_school_id ON rooms(school_id);
CREATE INDEX idx_rooms_room_type ON rooms(room_type);
CREATE INDEX idx_rooms_campus_id ON rooms(campus_id);

-- 排课表索引
CREATE INDEX idx_schedules_class_id ON schedules(class_id);
CREATE INDEX idx_schedules_teacher_id ON schedules(teacher_id);
CREATE INDEX idx_schedules_room_id ON schedules(room_id);
CREATE INDEX idx_schedules_academic_year ON schedules(academic_year);
CREATE INDEX idx_schedules_day_period ON schedules(day_of_week, period);
CREATE UNIQUE INDEX idx_schedules_unique ON schedules(class_id, course_id, day_of_week, period, academic_year, semester);

-- 排课规则表索引
CREATE INDEX idx_scheduling_rules_school_id ON scheduling_rules(school_id);
CREATE INDEX idx_scheduling_rules_type ON scheduling_rules(rule_type);

-- 年级模板表索引
CREATE INDEX idx_grade_templates_school_id ON grade_templates(school_id);
CREATE INDEX idx_grade_templates_grade ON grade_templates(grade);

-- 成绩表索引
CREATE INDEX idx_grades_student_id ON grades(student_id);
CREATE INDEX idx_grades_course_id ON grades(course_id);
CREATE INDEX idx_grades_teacher_id ON grades(teacher_id);
CREATE INDEX idx_grades_academic_year ON grades(academic_year);

-- =====================================================
-- 7. 触发器创建 (自动更新 updated_at)
-- =====================================================

-- 创建更新时间的触发器函数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为所有表添加更新时间触发器
CREATE TRIGGER update_regions_updated_at BEFORE UPDATE ON regions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_education_bureaus_updated_at BEFORE UPDATE ON education_bureaus FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON schools FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_campuses_updated_at BEFORE UPDATE ON campuses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_teachers_updated_at BEFORE UPDATE ON teachers FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_classes_updated_at BEFORE UPDATE ON classes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_students_updated_at BEFORE UPDATE ON students FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_courses_updated_at BEFORE UPDATE ON courses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_rooms_updated_at BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_schedules_updated_at BEFORE UPDATE ON schedules FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_scheduling_rules_updated_at BEFORE UPDATE ON scheduling_rules FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_grade_templates_updated_at BEFORE UPDATE ON grade_templates FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_grades_updated_at BEFORE UPDATE ON grades FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 8. 初始数据插入
-- =====================================================

-- 插入默认区域数据
INSERT INTO regions (name, code, level) VALUES 
('中国', 'CN', 0),
('北京市', 'BJ', 1),
('上海市', 'SH', 1),
('广东省', 'GD', 1),
('深圳市', 'SZ', 2),
('广州市', 'GZ', 2);

-- 插入示例教育局
INSERT INTO education_bureaus (name, code, region_id) 
SELECT '深圳市教育局', 'SZ-EDU', id FROM regions WHERE code = 'SZ';

-- 插入示例学校
INSERT INTO schools (name, code, education_bureau_id, school_type, principal_name) 
SELECT '深圳市第一中学', 'SZ-001', id, 'high', '张校长' 
FROM education_bureaus WHERE code = 'SZ-EDU';

-- 插入示例校区
INSERT INTO campuses (name, code, school_id, is_main_campus) 
SELECT '主校区', 'MAIN', id, true FROM schools WHERE code = 'SZ-001';

-- =====================================================
-- 9. 权限设置
-- =====================================================

-- 创建应用用户（如果需要）
-- CREATE USER app_user WITH PASSWORD 'your_password';
-- GRANT CONNECT ON DATABASE education_management TO app_user;
-- GRANT USAGE ON SCHEMA public TO app_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- =====================================================
-- 数据库架构创建完成
-- =====================================================

COMMENT ON DATABASE education_management IS '智能排课排场室系统数据库 - 支持K-12教育管理';
COMMENT ON TABLE regions IS '区域管理表 - 支持多级区域结构';
COMMENT ON TABLE education_bureaus IS '教育局表 - 管理教育机构';
COMMENT ON TABLE schools IS '学校表 - 管理学校信息';
COMMENT ON TABLE campuses IS '校区表 - 管理学校校区';
COMMENT ON TABLE users IS '用户表 - 系统用户管理';
COMMENT ON TABLE teachers IS '教师表 - 教师信息管理';
COMMENT ON TABLE classes IS '班级表 - 班级信息管理';
COMMENT ON TABLE students IS '学生表 - 学生信息管理';
COMMENT ON TABLE courses IS '课程表 - 课程信息管理';
COMMENT ON TABLE rooms IS '教室表 - 教室资源管理';
COMMENT ON TABLE schedules IS '排课表 - 排课记录管理';
COMMENT ON TABLE scheduling_rules IS '排课规则表 - 排课约束规则';
COMMENT ON TABLE grade_templates IS '年级模板表 - 年级课程模板';
COMMENT ON TABLE grades IS '成绩表 - 学生成绩管理';