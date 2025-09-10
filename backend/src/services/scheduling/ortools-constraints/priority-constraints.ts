// 临时类型声明，等待 OR-Tools 兼容性问题解决
interface CpModel {
  newIntVar(min: number, max: number, name: string): IntVar;
  addLessOrEqual(expr: LinearExpr, value: number): void;
}

interface IntVar {
  // 临时接口定义
}

interface LinearExpr {
  // 临时接口定义
}

interface LinearConstraint {
  // 临时接口定义
}

// 临时静态方法
const LinearExprStatic = {
  constant: (value: number): LinearExpr => ({} as LinearExpr),
  sum: (...exprs: LinearExpr[]): LinearExpr => ({} as LinearExpr),
  prod: (expr1: LinearExpr, expr2: LinearExpr): LinearExpr => ({} as LinearExpr)
};

/**
 * 优先级和权重系统 - OR-Tools实现
 * 
 * 将现有的优先级系统集成到OR-Tools目标函数中
 * 包括课程类型优先级、教师重要性、班级重要性等
 */
export class PriorityConstraints {
  private model: CpModel;
  private variables: Map<string, IntVar>;
  
  constructor(model: CpModel, variables: Map<string, IntVar>) {
    this.model = model;
    this.variables = variables;
  }

  /**
   * 创建课程类型优先级约束
   * 
   * 根据课程类型给予不同的优先级评分：
   * - 核心课程（语文、数学、英语）：高优先级，适合优质时间段
   * - 副科课程（音体美、信息技术）：中等优先级，填充剩余时间段
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   *   periodTimeConfigs: 课程时间配置
   * 
   * Returns:
   *   LinearExpr: 课程类型优先级优化目标函数
   */
  createCourseTypePriorityConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>,
    periodTimeConfigs: Array<{period: number, startTime: string}>
  ): LinearExpr {
    let priorityScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const subject = courseSubjects.get(courseId) || '';
      
      // 判断课程类型
      const courseType = this.getCourseType(subject);
      
      for (const timeSlot of timeSlots) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        const period = timeSlot.period;
        
        // 获取时间段配置
        const periodConfig = periodTimeConfigs.find(c => c.period === period);
        if (!periodConfig) continue;
        
        // 计算课程类型优先级评分
        const typePriorityScore = this.calculateCourseTypePriorityScore(
          courseType, 
          period, 
          periodConfig.startTime
        );
        
        // 添加到目标函数
        priorityScore = LinearExprStatic.sum(priorityScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(typePriorityScore))
        );
      }
    }
    
    return priorityScore;
  }

  /**
   * 创建教师重要性权重约束
   * 
   * 根据教师职称、经验等给予不同的权重
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   teacherInfo: 教师信息映射
   * 
   * Returns:
   *   LinearExpr: 教师重要性权重优化目标函数
   */
  createTeacherImportanceConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    teacherInfo: Map<string, {title: string, experience: number, isHomeroom: boolean}>
  ): LinearExpr {
    let teacherScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const teacherId = assignment.teacherId;
      const teacher = teacherInfo.get(teacherId);
      
      if (!teacher) continue;
      
      for (const timeSlot of timeSlots) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 计算教师重要性评分
        const teacherImportanceScore = this.calculateTeacherImportanceScore(teacher);
        
        // 添加到目标函数
        teacherScore = LinearExprStatic.sum(teacherScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(teacherImportanceScore))
        );
      }
    }
    
    return teacherScore;
  }

  /**
   * 创建班级重要性权重约束
   * 
   * 根据班级等级、学生特点等给予不同的权重
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   classInfo: 班级信息映射
   * 
   * Returns:
   *   LinearExpr: 班级重要性权重优化目标函数
   */
  createClassImportanceConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    classInfo: Map<string, {name: string, level: string, studentCount: number, isSpecial: boolean}>
  ): LinearExpr {
    let classScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const classId = assignment.classId;
      const classData = classInfo.get(classId);
      
      if (!classData) continue;
      
      for (const timeSlot of timeSlots) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 计算班级重要性评分
        const classImportanceScore = this.calculateClassImportanceScore(classData);
        
        // 添加到目标函数
        classScore = LinearExprStatic.sum(classScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(classImportanceScore))
        );
      }
    }
    
    return classScore;
  }

  /**
   * 创建综合优先级约束
   * 
   * 综合考虑课程类型、教师重要性、班级重要性等多个因素
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   *   teacherInfo: 教师信息映射
   *   classInfo: 班级信息映射
   *   periodTimeConfigs: 课程时间配置
   * 
   * Returns:
   *   LinearExpr: 综合优先级优化目标函数
   */
  createComprehensivePriorityConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>,
    teacherInfo: Map<string, {title: string, experience: number, isHomeroom: boolean}>,
    classInfo: Map<string, {name: string, level: string, studentCount: number, isSpecial: boolean}>,
    periodTimeConfigs: Array<{period: number, startTime: string}>
  ): LinearExpr {
    let comprehensiveScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const teacherId = assignment.teacherId;
      const classId = assignment.classId;
      
      const subject = courseSubjects.get(courseId) || '';
      const teacher = teacherInfo.get(teacherId);
      const classData = classInfo.get(classId);
      
      for (const timeSlot of timeSlots) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        const period = timeSlot.period;
        
        // 获取时间段配置
        const periodConfig = periodTimeConfigs.find(c => c.period === period);
        if (!periodConfig) continue;
        
        // 计算综合优先级评分
        const comprehensivePriorityScore = this.calculateComprehensivePriorityScore(
          subject,
          period,
          periodConfig.startTime,
          teacher,
          classData
        );
        
        // 添加到目标函数
        comprehensiveScore = LinearExprStatic.sum(comprehensiveScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(comprehensivePriorityScore))
        );
      }
    }
    
    return comprehensiveScore;
  }

  /**
   * 创建科目时间约束优先级
   * 
   * 为满足科目时间约束要求的时间段提供高优先级评分
   * 这是最重要的评分因素，确保科目时间约束得到优先考虑
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   *   subjectTimeConstraints: 科目时间约束配置
   * 
   * Returns:
   *   LinearExpr: 科目时间约束优先级优化目标函数
   */
  createSubjectTimeConstraintPriority(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>,
    subjectTimeConstraints: Array<{
      subject: string;
      requiredOccurrences: number;
      timeRange: { startDay: number; endDay: number };
      period: number;
    }>
  ): LinearExpr {
    let constraintPriorityScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const subject = courseSubjects.get(courseId) || '';
      
      // 查找该科目的时间约束
      const constraint = subjectTimeConstraints.find(c => c.subject === subject);
      if (!constraint) continue;
      
      for (const timeSlot of timeSlots) {
        const { dayOfWeek, period } = timeSlot;
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 检查是否满足科目时间约束要求
        if (dayOfWeek >= constraint.timeRange.startDay && 
            dayOfWeek <= constraint.timeRange.endDay && 
            period === constraint.period) {
          
          // 给予绝对高优先级：200分（绝对最高优先级）
          const priority = 200;
          
          // 添加到目标函数
          constraintPriorityScore = LinearExprStatic.sum(constraintPriorityScore,
            LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(priority))
          );
        }
      }
    }
    
    return constraintPriorityScore;
  }

  /**
   * 获取课程类型
   * 
   * Args:
   *   subject: 课程科目
   * 
   * Returns:
   *   'core' | 'elective': 课程类型
   */
  private getCourseType(subject: string): 'core' | 'elective' {
    const coreSubjects = [
      '语文', '数学', '英语', '物理', '化学', '生物',
      'chinese', 'math', 'mathematics', 'english', 'physics', 'chemistry', 'biology'
    ];
    
    const lowerSubject = subject.toLowerCase();
    return coreSubjects.some(core => 
      lowerSubject.includes(core.toLowerCase()) || 
      core.toLowerCase().includes(lowerSubject)
    ) ? 'core' : 'elective';
  }

  /**
   * 计算课程类型优先级评分
   * 
   * Args:
   *   courseType: 课程类型
   *   period: 节次
   *   startTime: 开始时间
   * 
   * Returns:
   *   number: 优先级评分
   */
  private calculateCourseTypePriorityScore(
    courseType: 'core' | 'elective', 
    period: number, 
    startTime: string
  ): number {
    if (courseType === 'elective') {
      return 60; // 副科课程基础分
    }
    
    // 核心课程根据时间段质量评分
    let score = 100; // 核心课程基础分
    
    // 上午节次：逻辑思维较强，适合核心课程
    const startHour = parseInt(startTime.split(':')[0]);
    if (startHour < 12) {
      if (period === 1 || period === 2) {
        score += 80; // 第1-2节：最佳逻辑思维时段
      } else if (period === 3) {
        score += 60; // 第3节：注意力开始下降，但仍适合核心课程
      }
    } else {
      // 下午节次：创造力较强
      if (period === 4 || period === 5) {
        score += 70; // 下午开始的前两节：注意力恢复
      } else if (period === 7 || period === 8) {
        score += 40; // 下午最后两节：注意力下降，但可安排核心课程
      } else {
        score += 60; // 下午中间节次：正常状态
      }
    }
    
    return score;
  }

  /**
   * 计算教师重要性评分
   * 
   * Args:
   *   teacher: 教师信息
   * 
   * Returns:
   *   number: 重要性评分
   */
  private calculateTeacherImportanceScore(teacher: {
    title: string; 
    experience: number; 
    isHomeroom: boolean;
  }): number {
    let score = 0;
    
    // 职称权重
    if (teacher.title.includes('特级') || teacher.title.includes('高级')) {
      score += 15; // 高级教师优先
    } else if (teacher.title.includes('中级')) {
      score += 10; // 中级教师
    } else {
      score += 5;  // 初级教师
    }
    
    // 经验权重
    if (teacher.experience >= 10) {
      score += 10; // 10年以上经验
    } else if (teacher.experience >= 5) {
      score += 7;  // 5-10年经验
    } else if (teacher.experience >= 2) {
      score += 4;  // 2-5年经验
    } else {
      score += 2;  // 2年以下经验
    }
    
    // 班主任权重
    if (teacher.isHomeroom) {
      score += 5; // 班主任优先
    }
    
    return score;
  }

  /**
   * 计算班级重要性评分
   * 
   * Args:
   *   classData: 班级信息
   * 
   * Returns:
   *   number: 重要性评分
   */
  private calculateClassImportanceScore(classData: {
    name: string; 
    level: string; 
    studentCount: number; 
    isSpecial: boolean;
  }): number {
    let score = 0;
    
    // 班级等级权重
    if (classData.level.includes('重点班') || classData.level.includes('实验班')) {
      score += 20; // 重点班级优先
    } else if (classData.level.includes('普通班')) {
      score += 10; // 普通班级
    } else {
      score += 5;  // 其他班级
    }
    
    // 学生数量权重
    if (classData.studentCount >= 50) {
      score += 10; // 大班优先
    } else if (classData.studentCount >= 30) {
      score += 7;  // 中班
    } else {
      score += 5;  // 小班
    }
    
    // 特殊班级权重
    if (classData.isSpecial) {
      score += 10; // 特殊班级优先
    }
    
    return score;
  }

  /**
   * 计算综合优先级评分
   * 
   * Args:
   *   subject: 课程科目
   *   period: 节次
   *   startTime: 开始时间
   *   teacher: 教师信息
   *   classData: 班级信息
   * 
   * Returns:
   *   number: 综合优先级评分
   */
  private calculateComprehensivePriorityScore(
    subject: string,
    period: number,
    startTime: string,
    teacher?: {title: string; experience: number; isHomeroom: boolean},
    classData?: {name: string; level: string; studentCount: number; isSpecial: boolean}
  ): number {
    let score = 0;
    
    // 1. 课程类型基础分 (40%)
    const courseType = this.getCourseType(subject);
    const courseTypeScore = this.calculateCourseTypePriorityScore(courseType, period, startTime);
    score += courseTypeScore * 0.4;
    
    // 2. 教师重要性权重 (25%)
    if (teacher) {
      const teacherScore = this.calculateTeacherImportanceScore(teacher);
      score += teacherScore * 0.25;
    }
    
    // 3. 班级重要性权重 (20%)
    if (classData) {
      const classScore = this.calculateClassImportanceScore(classData);
      score += classScore * 0.20;
    }
    
    // 4. 时间段质量权重 (15%)
    const timeSlotScore = this.calculateTimeSlotQualityScore(period, startTime);
    score += timeSlotScore * 0.15;
    
    return Math.round(score);
  }

  /**
   * 计算时间段质量评分
   * 
   * Args:
   *   period: 节次
   *   startTime: 开始时间
   * 
   * Returns:
   *   number: 时间段质量评分
   */
  private calculateTimeSlotQualityScore(period: number, startTime: string): number {
    const startHour = parseInt(startTime.split(':')[0]);
    
    // 上午节次：逻辑思维较强
    if (startHour < 12) {
      if (period === 1 || period === 2) {
        return 100; // 第1-2节：最佳逻辑思维时段
      } else if (period === 3) {
        return 80;  // 第3节：注意力开始下降
      }
    } else {
      // 下午节次：创造力较强
      if (period === 4 || period === 5) {
        return 90;  // 下午开始的前两节：注意力恢复
      } else if (period === 7 || period === 8) {
        return 60;  // 下午最后两节：注意力下降
      } else {
        return 75;  // 下午中间节次：正常状态
      }
    }
    
    return 70; // 默认评分
  }

  /**
   * 创建分配变量
   * 
   * Args:
   *   assignment: 课程分配信息
   *   timeSlot: 时间段信息
   * 
   * Returns:
   *   IntVar: 分配变量（0或1）
   */
  private createAssignmentVariable(
    assignment: {courseId: string, classId: string, teacherId: string},
    timeSlot: {dayOfWeek: number, period: number}
  ): IntVar {
    const varName = `assign_${assignment.courseId}_${assignment.classId}_${assignment.teacherId}_${timeSlot.dayOfWeek}_${timeSlot.period}`;
    
    // 如果变量已存在，直接返回
    if (this.variables.has(varName)) {
      return this.variables.get(varName)!;
    }
    
    // 创建新的二进制变量
    const assignmentVar = this.model.newIntVar(0, 1, varName);
    this.variables.set(varName, assignmentVar);
    
    return assignmentVar;
  }
}
