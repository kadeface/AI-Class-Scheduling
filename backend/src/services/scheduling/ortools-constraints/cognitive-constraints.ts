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
 * 科学用脑约束 - OR-Tools实现
 * 
 * 将现有的科学用脑评分系统转换为OR-Tools的软约束和优化目标
 * 基于认知科学理论，优化课程与时间段的匹配度
 */
export class CognitiveConstraints {
  private model: CpModel;
  private variables: Map<string, IntVar>;
  
  constructor(model: CpModel, variables: Map<string, IntVar>) {
    this.model = model;
    this.variables = variables;
  }

  /**
   * 创建认知负荷与脑状态匹配约束
   * 
   * 科学原理：高认知负荷课程应安排在峰值脑状态时段
   * 匹配度越高，学习效果越好
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   cognitiveLoadScores: 认知负荷评分
   *   brainStateScores: 脑状态评分
   * 
   * Returns:
   *   LinearExpr: 认知负荷匹配度目标函数
   */
  createCognitiveLoadBrainStateConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    cognitiveLoadScores: Map<string, number>,
    brainStateScores: Map<string, number>
  ): LinearExpr {
    let totalScore = LinearExprStatic.constant(0);
    
    // 为每个课程分配创建认知负荷匹配约束
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const cognitiveLoad = cognitiveLoadScores.get(courseId) || 2; // 默认中等认知负荷
      
      for (const timeSlot of timeSlots) {
        const timeSlotKey = `${timeSlot.dayOfWeek}_${timeSlot.period}`;
        const brainState = brainStateScores.get(timeSlotKey) || 2; // 默认正常脑状态
        
        // 创建分配变量：课程是否分配到该时间段
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        
        // 计算匹配度评分
        const matchScore = this.calculateCognitiveLoadMatchScore(cognitiveLoad, brainState);
        
        // 添加到目标函数：匹配度越高，分数越高
        totalScore = LinearExprStatic.sum(totalScore, 
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(matchScore))
        );
      }
    }
    
    return totalScore;
  }

  /**
   * 创建学习节奏优化约束
   * 
   * 科学原理：避免连续高认知负荷课程，保持学习节奏的合理性
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   cognitiveLoadScores: 认知负荷评分
   * 
   * Returns:
   *   LinearExpr: 学习节奏优化目标函数
   */
  createLearningRhythmConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    cognitiveLoadScores: Map<string, number>
  ): LinearExpr {
    let rhythmScore = LinearExprStatic.constant(0);
    
    // 为每个班级创建学习节奏约束
    const classGroups = this.groupByClass(courseAssignments);
    
    for (const [classId, assignments] of classGroups) {
      for (const timeSlot of timeSlots) {
        const dayOfWeek = timeSlot.dayOfWeek;
        const period = timeSlot.period;
        
        // 检查前几节课的认知负荷
        const previousPeriods = [period - 1, period - 2].filter(p => p > 0);
        let highLoadCount = 0;
        
        for (const prevPeriod of previousPeriods) {
          const prevTimeSlotKey = `${dayOfWeek}_${prevPeriod}`;
          
          // 统计前面节次的高认知负荷课程数量
          for (const assignment of assignments) {
            const courseId = assignment.courseId;
            const cognitiveLoad = cognitiveLoadScores.get(courseId) || 2;
            
            if (cognitiveLoad === 3) { // 高认知负荷
              const prevAssignmentVar = this.createAssignmentVariable(assignment, { dayOfWeek, period: prevPeriod });
              // 临时处理：将 IntVar 转换为数字
              highLoadCount += 1; // 简化处理，假设有变量就计数
            }
          }
        }
        
        // 为当前课程创建学习节奏评分
        for (const assignment of assignments) {
          const courseId = assignment.courseId;
          const cognitiveLoad = cognitiveLoadScores.get(courseId) || 2;
          const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
          
          // 学习节奏评分：前面有高认知负荷课程时，当前课程适当降分
          let rhythmPenalty = 0;
          if (highLoadCount > 0) {
            if (cognitiveLoad === 3) {
              rhythmPenalty = -30; // 连续高认知负荷课程
            } else if (cognitiveLoad === 2) {
              rhythmPenalty = -15; // 中等认知负荷课程
            }
          } else {
            if (cognitiveLoad === 3) {
              rhythmPenalty = 20; // 高认知负荷课程在合适位置
            }
          }
          
          // 添加到目标函数
          rhythmScore = LinearExprStatic.sum(rhythmScore,
            LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(rhythmPenalty))
          );
        }
      }
    }
    
    return rhythmScore;
  }

  /**
   * 创建K12核心课程黄金时段约束
   * 
   * 科学原理：动态适应不同的节次配置
   * - 上午节次：逻辑思维峰值时段，适合数学、物理等高认知负荷课程
   * - 下午节次：创造力峰值时段，适合语文、英语等语言类课程
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   courseSubjects: 课程科目信息
   *   periodTimeConfigs: 课程时间配置
   * 
   * Returns:
   *   LinearExpr: 黄金时段优化目标函数
   */
  createGoldenTimeConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    courseSubjects: Map<string, string>,
    periodTimeConfigs: Array<{period: number, startTime: string}>
  ): LinearExpr {
    let goldenTimeScore = LinearExprStatic.constant(0);
    
    for (const assignment of courseAssignments) {
      const courseId = assignment.courseId;
      const subject = courseSubjects.get(courseId) || '';
      
      // 只为核心课程创建黄金时段约束
      if (!this.isCoreSubject(subject)) {
        continue;
      }
      
      for (const timeSlot of timeSlots) {
        const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
        const period = timeSlot.period;
        
        // 获取时间段配置
        const periodConfig = periodTimeConfigs.find(c => c.period === period);
        if (!periodConfig) continue;
        
        // 计算黄金时段评分
        const goldenTimeBonus = this.calculateGoldenTimeBonus(subject, period, periodConfig.startTime);
        
        // 添加到目标函数
        goldenTimeScore = LinearExprStatic.sum(goldenTimeScore,
          LinearExprStatic.prod(assignmentVar, LinearExprStatic.constant(goldenTimeBonus))
        );
      }
    }
    
    return goldenTimeScore;
  }

  /**
   * 创建连堂课偏好约束
   * 
   * Args:
   *   courseAssignments: 课程分配变量
   *   timeSlots: 时间段变量
   *   continuousCourses: 需要连堂的课程信息
   * 
   * Returns:
   *   LinearExpr: 连堂课优化目标函数
   */
  createContinuousCourseConstraints(
    courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>,
    timeSlots: Array<{dayOfWeek: number, period: number}>,
    continuousCourses: Array<{courseId: string, requiredHours: number}>
  ): LinearExpr {
    let continuousScore = LinearExprStatic.constant(0);
    
    for (const continuousCourse of continuousCourses) {
      const courseId = continuousCourse.courseId;
      const requiredHours = continuousCourse.requiredHours;
      
      // 查找该课程的分配
      const assignment = courseAssignments.find(a => a.courseId === courseId);
      if (!assignment) continue;
      
      // 为每个时间段创建连堂课评分
      for (let i = 0; i < timeSlots.length - requiredHours + 1; i++) {
        let consecutiveScore = 0;
        
        // 检查连续时间段是否可用
        for (let j = 0; j < requiredHours; j++) {
          const timeSlot = timeSlots[i + j];
          const assignmentVar = this.createAssignmentVariable(assignment, timeSlot);
          
          // 连排课程最佳时段：上午2-4节，下午5-6节
          let periodScore = 0;
          if ((timeSlot.period >= 2 && timeSlot.period <= 4) || 
              (timeSlot.period >= 5 && timeSlot.period <= 6)) {
            periodScore = 60;
          }
          
          // 避免连排在第一节或最后一节
          if (timeSlot.period === 1 || timeSlot.period === 8) {
            periodScore -= 40;
          }
          
          consecutiveScore += periodScore;
        }
        
        // 添加到目标函数
        continuousScore = LinearExprStatic.sum(continuousScore,
          LinearExprStatic.constant(consecutiveScore)
        );
      }
    }
    
    return continuousScore;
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
   * 计算认知负荷匹配度评分
   * 
   * Args:
   *   cognitiveLoad: 认知负荷等级(1-3)
   *   brainState: 脑状态等级(1-3)
   * 
   * Returns:
   *   number: 匹配度评分(0-100)
   */
  private calculateCognitiveLoadMatchScore(cognitiveLoad: number, brainState: number): number {
    // 完美匹配：高认知负荷课程在峰值脑状态
    if (cognitiveLoad === 3 && brainState === 3) {
      return 100;
    }
    
    // 良好匹配：中等认知负荷课程在峰值或正常脑状态
    if (cognitiveLoad === 2 && brainState >= 2) {
      return 85;
    }
    
    // 一般匹配：低认知负荷课程在任何脑状态
    if (cognitiveLoad === 1) {
      return 70;
    }
    
    // 不匹配：高认知负荷课程在低峰脑状态
    if (cognitiveLoad === 3 && brainState === 1) {
      return 30;
    }
    
    // 其他情况
    return 60;
  }

  /**
   * 计算黄金时段奖励分数
   * 
   * Args:
   *   subject: 课程科目
   *   period: 节次
   *   startTime: 开始时间
   * 
   * Returns:
   *   number: 奖励分数
   */
  private calculateGoldenTimeBonus(subject: string, period: number, startTime: string): number {
    let bonus = 0;
    const startHour = parseInt(startTime.split(':')[0]);
    
    // 上午节次：逻辑思维较强
    if (startHour < 12) {
      if (period === 1 || period === 2) {
        bonus += 120; // 第1-2节：最佳逻辑思维时段
        
        // 数学、物理等逻辑思维课程特别适合
        if (subject.includes('数学') || subject.includes('物理') || subject.includes('化学')) {
          bonus += 40;
        }
      } else if (period === 3) {
        bonus += 100; // 第3节：注意力开始下降，但仍适合核心课程
      }
    } else {
      // 下午节次：创造力较强
      if (period === 4 || period === 5) {
        bonus += 100; // 下午开始的前两节：注意力恢复，创造力提升
        
        // 语文、英语等语言类课程特别适合
        if (subject.includes('语文') || subject.includes('英语')) {
          bonus += 30;
        }
      } else if (period === 7 || period === 8) {
        bonus += 60; // 下午最后两节：注意力下降，但可安排核心课程
      } else {
        bonus += 80; // 下午中间节次：正常状态
      }
    }
    
    return bonus;
  }

  /**
   * 判断是否为核心科目
   * 
   * Args:
   *   subject: 科目名称
   * 
   * Returns:
   *   boolean: 是否为核心科目
   */
  private isCoreSubject(subject: string): boolean {
    const coreSubjects = [
      '语文', '数学', '英语', '物理', '化学', '生物',
      'chinese', 'math', 'mathematics', 'english', 'physics', 'chemistry', 'biology'
    ];
    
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
}
