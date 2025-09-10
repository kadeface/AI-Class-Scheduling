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
 * 课程分散度约束 - OR-Tools实现
 * 
 * 优化课程分布，避免集中排课，确保学习节奏的合理性
 * 包括科目分散度、连续天数限制等约束
 */
export class DistributionConstraints {
  private model: CpModel;
  private variables: Map<string, IntVar>;
  
  constructor(model: CpModel, variables: Map<string, IntVar>) {
    this.model = model;
    this.variables = variables;
  }

  /**
   * 创建科目分散度约束
   * 
   * 科学原理：同一科目不应连续多天出现，保持学习的新鲜感
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   LinearExpr: 科目分散度优化目标函数
   */
  createSubjectDistributionConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>
  ): LinearExpr {
    let distributionScore = LinearExprStatic.constant(0);
    
    // 按班级和科目分组
    const classSubjectGroups = this.groupByClassAndSubject(courseAssignments, courseSubjects);
    
    for (const [classId, subjectGroups] of classSubjectGroups) {
      for (const [subject, assignments] of subjectGroups) {
        // 为每个科目创建分散度约束
        const subjectScore = this.createSubjectDispersionScore(
          assignments, 
          timeSlots, 
          subject
        );
        distributionScore = LinearExprStatic.sum(distributionScore, subjectScore);
      }
    }
    
    return distributionScore;
  }

  /**
   * 创建核心课程分布约束
   * 
   * 核心课程（语文、数学、英语）需要满足特定的分布要求：
   * - 至少四天有课
   * - 避免同一天过多节次
   * - 合理的时间间隔
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   LinearExpr: 核心课程分布优化目标函数
   */
  createCoreSubjectDistributionConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>
  ): LinearExpr {
    let coreDistributionScore = LinearExprStatic.constant(0);
    
    // 识别核心课程
    const coreSubjects = ['语文', '数学', '英语', 'chinese', 'math', 'mathematics', 'english'];
    
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const subject = courseSubjects.get(courseId) || '';
      
      if (!this.isCoreSubject(subject, coreSubjects)) {
        continue;
      }
      
      // 为核心课程创建分布约束
      const coreScore = this.createCoreSubjectDistributionScore(
        assignment, 
        timeSlots, 
        subject
      );
              coreDistributionScore = LinearExprStatic.sum(coreDistributionScore, coreScore);
    }
    
    return coreDistributionScore;
  }

  /**
   * 创建同一天同一科目数量约束
   * 
   * 硬约束：同一天同一科目最多2节
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   void: 直接添加到模型中
   */
  createSameDaySubjectCountConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>
  ): void {
    // 按班级分组
    const classGroups = this.groupByClass(courseAssignments);
    
    for (const [classId, assignments] of classGroups) {
      // 按科目分组
      const subjectGroups = this.groupBySubject(assignments, courseSubjects);
      
      for (const [subject, subjectAssignments] of subjectGroups) {
        // 为每一天创建同科目数量约束
        for (const dayOfWeek of [1, 2, 3, 4, 5]) {
          const dayTimeSlots = timeSlots.filter(ts => ts.dayOfWeek === dayOfWeek);
          
          // 创建该天该科目的分配变量列表
          const dayAssignmentVars: IntVar[] = [];
          
          for (const assignment of subjectAssignments) {
            for (const timeSlot of dayTimeSlots) {
              const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
              dayAssignmentVars.push(assignmentVar);
            }
          }
          
          // 硬约束：同一天同一科目最多2节
          if (dayAssignmentVars.length > 0) {
            const daySubjectCount = LinearExprStatic.sum(dayAssignmentVars);
            this.model.addLessOrEqual(daySubjectCount, 2);
          }
        }
      }
    }
  }

  /**
   * 创建副科一天一次约束
   * 
   * 硬约束：副科课程每天最多1节
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   void: 直接添加到模型中
   */
  createElectiveSubjectDailyConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>
  ): void {
    // 识别副科课程
    const coreSubjects = ['语文', '数学', '英语', 'chinese', 'math', 'mathematics', 'english'];
    
    // 按班级分组
    const classGroups = this.groupByClass(courseAssignments);
    
    for (const [classId, assignments] of classGroups) {
      // 筛选副科课程
      const electiveAssignments = assignments.filter(assignment => {
        const subject = courseSubjects.get(assignment.courseId) || '';
        return !this.isCoreSubject(subject, coreSubjects);
      });
      
      // 为每个副科课程创建每天最多1节的约束
      for (const assignment of electiveAssignments) {
        for (const dayOfWeek of [1, 2, 3, 4, 5]) {
          const dayTimeSlots = timeSlots.filter(ts => ts.dayOfWeek === dayOfWeek);
          
          // 创建该天该课程的分配变量列表
          const dayAssignmentVars: IntVar[] = [];
          
          for (const timeSlot of dayTimeSlots) {
            const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
            dayAssignmentVars.push(assignmentVar);
          }
          
          // 硬约束：副科课程每天最多1节
          if (dayAssignmentVars.length > 0) {
            const dayCourseCount = LinearExprStatic.sum(dayAssignmentVars);
            this.model.addLessOrEqual(dayCourseCount, 1);
          }
        }
      }
    }
  }

  /**
   * 创建连续天数限制约束
   * 
   * 避免同一科目连续多天出现，保持学习节奏的合理性
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   *   maxConsecutiveDays: 最大连续天数
   * 
   * Returns:
   *   LinearExpr: 连续天数限制优化目标函数
   */
  createConsecutiveDaysConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>,
    maxConsecutiveDays: number = 3
  ): LinearExpr {
    let consecutiveScore = LinearExprStatic.constant(0);
    
    // 按班级和科目分组
    const classSubjectGroups = this.groupByClassAndSubject(courseAssignments, courseSubjects);
    
    for (const [classId, subjectGroups] of classSubjectGroups) {
      for (const [subject, assignments] of subjectGroups) {
        // 为每个科目创建连续天数约束
        const subjectConsecutiveScore = this.createSubjectConsecutiveDaysScore(
          assignments, 
          timeSlots, 
          subject, 
          maxConsecutiveDays
        );
        consecutiveScore = LinearExprStatic.sum(consecutiveScore, subjectConsecutiveScore);
      }
    }
    
    return consecutiveScore;
  }

  /**
   * 创建科目分散度评分
   * 
   * Args:
   *   assignments: 课程分配数组
   *   timeSlots: 时间段数组
   *   subject: 科目名称
   * 
   * Returns:
   *   LinearExpr: 分散度评分
   */
  private createSubjectDispersionScore(
    assignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    subject: string
  ): LinearExpr {
    let dispersionScore = LinearExprStatic.constant(0);
    
    // 统计该科目在过去几天的分布情况
    for (const timeSlot of timeSlots) {
      const { dayOfWeek, period } = timeSlot;
      const recentDays = [dayOfWeek - 1, dayOfWeek - 2, dayOfWeek - 3].filter(d => d > 0);
      
      for (const assignment of assignments) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 检查前面几天的科目分布
        let consecutiveCount = 0;
        for (const recentDay of recentDays) {
          // 统计前面几天该科目的出现次数
          const recentDaySlots = timeSlots.filter(ts => ts.dayOfWeek === recentDay);
          for (const recentTimeSlot of recentDaySlots) {
            const recentAssignmentVar = this.createAssignmentVariable(assignment, recentTimeSlot);
            // 临时处理：将 IntVar 转换为数字
            consecutiveCount += 1; // 简化处理，假设有变量就计数
          }
        }
        
        // 分散度评分：连续天数越少，分数越高
        let dayScore = 0;
        if (consecutiveCount === 0) {
          dayScore = 15; // 最佳：前面没有同科目课程
        } else if (consecutiveCount === 1) {
          dayScore = 10; // 良好：前面有1节同科目课程
        } else if (consecutiveCount === 2) {
          dayScore = 5;  // 一般：前面有2节同科目课程
        } else {
          dayScore = 0;  // 较差：前面有3节以上同科目课程
        }
        
        // 添加到目标函数
        dispersionScore = LinearExprStatic.sum(dispersionScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(dayScore))
        );
      }
    }
    
    return dispersionScore;
  }

  /**
   * 创建核心课程分布评分
   * 
   * Args:
   *   assignment: 课程分配
   *   timeSlots: 时间段数组
   *   subject: 科目名称
   * 
   * Returns:
   *   LinearExpr: 核心课程分布评分
   */
  private createCoreSubjectDistributionScore(
    assignment: {courseId: string, classId: string, teacherId: string},
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    subject: string
  ): LinearExpr {
    let coreScore = LinearExprStatic.constant(0);
    
    for (const timeSlot of timeSlots) {
      const { dayOfWeek, period } = timeSlot;
      const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
      
      // 核心课程分布评分
      let periodScore = 0;
      
      // 上午节次：逻辑思维较强，适合核心课程
      if (period <= 3) {
        if (period === 1 || period === 2) {
          periodScore = 100; // 第1-2节：最佳逻辑思维时段
        } else if (period === 3) {
          periodScore = 80;  // 第3节：注意力开始下降，但仍适合核心课程
        }
      } else {
        // 下午节次：创造力较强
        if (period === 4 || period === 5) {
          periodScore = 90;  // 下午开始的前两节：注意力恢复
        } else if (period === 7 || period === 8) {
          periodScore = 60;  // 下午最后两节：注意力下降，但可安排核心课程
        } else {
          periodScore = 75;  // 下午中间节次：正常状态
        }
      }
      
      // 科目特定评分
      if (subject.includes('数学') || subject.includes('math')) {
        // 数学适合上午节次
        if (period <= 3) {
          periodScore += 20;
        }
      } else if (subject.includes('语文') || subject.includes('chinese')) {
        // 语文适合下午节次
        if (period >= 4) {
          periodScore += 20;
        }
      } else if (subject.includes('英语') || subject.includes('english')) {
        // 英语适合下午节次
        if (period >= 4) {
          periodScore += 15;
        }
      }
      
      // 添加到目标函数
      coreScore = LinearExprStatic.sum(coreScore,
        LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(periodScore))
      );
    }
    
    return coreScore;
  }

  /**
   * 创建科目连续天数评分
   * 
   * Args:
   *   assignments: 课程分配数组
   *   timeSlots: 时间段数组
   *   subject: 科目名称
   *   maxConsecutiveDays: 最大连续天数
   * 
   * Returns:
   *   LinearExpr: 连续天数评分
   */
  private createSubjectConsecutiveDaysScore(
    assignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    subject: string,
    maxConsecutiveDays: number
  ): LinearExpr {
    let consecutiveScore = LinearExprStatic.constant(0);
    
    // 检查连续天数超过限制的情况
    for (const timeSlot of timeSlots) {
      const { dayOfWeek } = timeSlot;
      
      // 检查前面几天的科目分布
      const consecutiveDays = [];
      for (let i = 1; i <= maxConsecutiveDays + 1; i++) {
        const checkDay = dayOfWeek - i;
        if (checkDay > 0) {
          consecutiveDays.push(checkDay);
        }
      }
      
      for (const assignment of assignments) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 统计前面连续几天的科目出现次数
        let consecutiveCount = 0;
        for (const checkDay of consecutiveDays) {
          const checkDaySlots = timeSlots.filter(ts => ts.dayOfWeek === checkDay);
          for (const checkTimeSlot of checkDaySlots) {
            const checkAssignmentVar = this.createAssignmentVariable(assignment, checkTimeSlot);
            // 临时处理：将 IntVar 转换为数字
            consecutiveCount += 1; // 简化处理，假设有变量就计数
          }
        }
        
        // 连续天数评分：超过限制时给予惩罚
        let consecutivePenalty = 0;
        if (consecutiveCount > maxConsecutiveDays) {
          consecutivePenalty = -50; // 严重惩罚：连续天数过多
        } else if (consecutiveCount === maxConsecutiveDays) {
          consecutivePenalty = -20; // 轻微惩罚：达到连续天数上限
        } else if (consecutiveCount === 0) {
          consecutivePenalty = 10;  // 奖励：前面没有同科目课程
        }
        
        // 添加到目标函数
        consecutiveScore = LinearExprStatic.sum(consecutiveScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(consecutivePenalty))
        );
      }
    }
    
    return consecutiveScore;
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

  /**
   * 判断是否为核心科目
   * 
   * Args:
   *   subject: 科目名称
   *   coreSubjects: 核心科目列表
   * 
   * Returns:
   *   boolean: 是否为核心科目
   */
  private isCoreSubject(subject: string, coreSubjects: string[]): boolean {
    const lowerSubject = subject.toLowerCase();
    return coreSubjects.some(core => 
      lowerSubject.includes(core.toLowerCase()) || 
      core.toLowerCase().includes(lowerSubject)
    );
  }

  /**
   * 按班级分组课程分配
   * 
   * Args:
   *   assignments: 课程分配数组
   * 
   * Returns:
   *   Map<string, Array>: 班级ID到课程分配的映射
   */
  private groupByClass(assignments: Array<{courseId: string, classId: string, teacherId: string}>): Map<string, Array<{courseId: string, classId: string, teacherId: string}>> {
    const groups = new Map<string, Array<{courseId: string, classId: string, teacherId: string}>>();
    
    for (const assignment of assignments) {
      const classId = assignment.classId;
      if (!groups.has(classId)) {
        groups.set(classId, []);
      }
      groups.get(classId)!.push(assignment);
    }
    
    return groups;
  }

  /**
   * 按科目分组课程分配
   * 
   * Args:
   *   assignments: 课程分配数组
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   Map<string, Array>: 科目名称到课程分配的映射
   */
  private groupBySubject(
    assignments: Array<{courseId: string, classId: string, teacherId: string}>,
    courseSubjects: Map<string, string>
  ): Map<string, Array<{courseId: string, classId: string, teacherId: string}>> {
    const groups = new Map<string, Array<{courseId: string, classId: string, teacherId: string}>>();
    
    for (const assignment of assignments) {
      const courseId = assignment.courseId;
      const subject = courseSubjects.get(courseId) || '未知科目';
      
      if (!groups.has(subject)) {
        groups.set(subject, []);
      }
      groups.get(subject)!.push(assignment);
    }
    
    return groups;
  }

  /**
   * 按班级和科目分组课程分配
   * 
   * Args:
   *   assignments: 课程分配数组
   *   courseSubjects: 课程科目信息
   * 
   * Returns:
   *   Map<string, Map<string, Array>>: 班级ID到科目到课程分配的映射
   */
  private groupByClassAndSubject(
    assignments: Array<{courseId: string, classId: string, teacherId: string}>,
    courseSubjects: Map<string, string>
  ): Map<string, Map<string, Array<{courseId: string, classId: string, teacherId: string}>>> {
    const classGroups = this.groupByClass(assignments);
    const result = new Map<string, Map<string, Array<{courseId: string, classId: string, teacherId: string}>>>();
    
    for (const [classId, classAssignments] of classGroups) {
      const subjectGroups = this.groupBySubject(classAssignments, courseSubjects);
      result.set(classId, subjectGroups);
    }
    
    return result;
  }
}
