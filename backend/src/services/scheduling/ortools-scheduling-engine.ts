// 临时类型声明，等待 OR-Tools 兼容性问题解决
interface CpModel {
  newIntVar(min: number, max: number, name: string): IntVar;
  addLessOrEqual(expr: LinearExpr, value: number): void;
  addEquality(expr: LinearExpr, value: number): void;
  maximize(objective: LinearExpr): void;
}

// 临时构造函数
const CpModelStatic = {
  new: (): CpModel => ({} as CpModel)
};

const CpSolverStatic = {
  new: (): CpSolver => ({} as CpSolver)
};

interface IntVar {
  // 临时接口定义
}

interface LinearExpr {
  // 临时接口定义
}

interface CpSolver {
  // 临时接口定义
  parameters: {
    maxTimeInSeconds: number;
    numSearchWorkers: number;
    logSearchProgress: boolean;
    cpModelProverParameters?: string;
  };
  solve(model: CpModel): Promise<CpSolverStatus>;
  value(variable: IntVar): number;
  objectiveValue: number;
  wallTime: number;
}

interface CpSolverStatus {
  // 临时接口定义
}

// 临时常量
const CpSolverStatusStatic = {
  OPTIMAL: 'OPTIMAL',
  FEASIBLE: 'FEASIBLE',
  INFEASIBLE: 'INFEASIBLE',
  TIMEOUT: 'TIMEOUT'
};

// 临时静态方法
const LinearExprStatic = {
  constant: (value: number): LinearExpr => ({} as LinearExpr),
  sum: (...exprs: LinearExpr[]): LinearExpr => ({} as LinearExpr),
  prod: (expr1: LinearExpr, expr2: LinearExpr): LinearExpr => ({} as LinearExpr)
};
import { 
  CognitiveConstraints, 
  DistributionConstraints, 
  PriorityConstraints,
  ConstraintWeights,
  DEFAULT_CONSTRAINT_WEIGHTS
} from './ortools-constraints';

/**
 * OR-Tools排课引擎 - 主引擎
 * 
 * 整合所有约束模型，实现完整的K12排课算法
 * 使用Google OR-Tools的CP-SAT求解器，性能远超自定义算法
 */
export class ORToolsSchedulingEngine {
  private model: CpModel;
  private solver: CpSolver;
  private variables: Map<string, IntVar>;
  
  // 约束模型
  private cognitiveConstraints: CognitiveConstraints;
  private distributionConstraints: DistributionConstraints;
  private priorityConstraints: PriorityConstraints;
  
  // 配置
  private constraintWeights: ConstraintWeights;
  private maxTimeInSeconds: number;
  private numSearchWorkers: number;
  
  constructor(config?: {
    constraintWeights?: ConstraintWeights;
    maxTimeInSeconds?: number;
    numSearchWorkers?: number;
  }) {
    this.model = CpModelStatic.new();
    this.solver = CpSolverStatic.new();
    this.variables = new Map();
    
    // 初始化约束模型
    this.cognitiveConstraints = new CognitiveConstraints(this.model, this.variables);
    this.distributionConstraints = new DistributionConstraints(this.model, this.variables);
    this.priorityConstraints = new PriorityConstraints(this.model, this.variables);
    
    // 配置参数
    this.constraintWeights = config?.constraintWeights || DEFAULT_CONSTRAINT_WEIGHTS;
    this.maxTimeInSeconds = config?.maxTimeInSeconds || 300; // 5分钟
    this.numSearchWorkers = config?.numSearchWorkers || 4;  // 4线程
    
    // 配置求解器参数
    this.configureSolver();
  }

  /**
   * 执行排课算法
   * 
   * Args:
   *   teachingPlans: 教学计划数据
   *   schedulingRules: 排课规则数据
   *   timeSlots: 可用时间槽
   *   rooms: 可用教室
   *   academicYear: 学年
   *   semester: 学期
   * 
   * Returns:
   *   ORToolsScheduleResult: 排课结果
   */
  async solve(
    teachingPlans: any[],
    schedulingRules: any[],
    timeSlots: any[],
    rooms: any[],
    academicYear: string,
    semester: string
  ): Promise<ORToolsScheduleResult> {
    try {
      console.log('🎯 [OR-Tools引擎] 开始执行排课算法...');
      console.log(`   📊 教学计划数量: ${teachingPlans.length}`);
      console.log(`   📊 排课规则数量: ${schedulingRules.length}`);
      console.log(`   📊 可用时间槽: ${timeSlots.length}`);
      console.log(`   📊 可用教室: ${rooms.length}`);
      
      // 1. 数据预处理
      const processedData = this.preprocessData(teachingPlans, schedulingRules, timeSlots, rooms);
      
      // 2. 创建决策变量
      this.createDecisionVariables(processedData);
      
      // 3. 创建硬约束
      this.createHardConstraints(processedData);
      
      // 4. 创建软约束（优化目标）
      this.createSoftConstraints(processedData);
      
      // 5. 求解
      const solution = await this.solveModel();
      
      // 6. 处理结果
      const result = this.processSolution(solution, processedData);
      
      console.log('✅ [OR-Tools引擎] 排课算法执行完成');
      return result;
      
    } catch (error) {
      console.error('❌ [OR-Tools引擎] 排课算法执行失败:', error);
      throw new Error(`OR-Tools排课失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 数据预处理
   * 
   * Args:
   *   teachingPlans: 教学计划数据
   *   schedulingRules: 排课规则数据
   *   timeSlots: 可用时间槽
   *   rooms: 可用教室
   * 
   * Returns:
   *   ProcessedData: 预处理后的数据
   */
  private preprocessData(
    teachingPlans: any[],
    schedulingRules: any[],
    timeSlots: any[],
    rooms: any[]
  ): ProcessedData {
    console.log('   🔍 [数据预处理] 开始预处理数据...');
    
    // 提取课程分配信息
    const courseAssignments: Array<{courseId: string, classId: string, teacherId: string}> = [];
    const courseSubjects = new Map<string, string>();
    const teacherInfo = new Map<string, {title: string, experience: number, isHomeroom: boolean}>();
    const classInfo = new Map<string, {name: string, level: string, studentCount: number, isSpecial: boolean}>();
    
    for (const plan of teachingPlans) {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        continue;
      }
      
      for (const assignment of plan.courseAssignments) {
        const course = assignment.course;
        const teacher = assignment.teacher;
        const classData = plan.class;
        
        if (!course || !teacher || !classData) {
          continue;
        }
        
        // 课程分配
        courseAssignments.push({
          courseId: course._id.toString(),
          classId: classData._id.toString(),
          teacherId: teacher._id.toString()
        });
        
        // 课程科目
        courseSubjects.set(course._id.toString(), course.subject || course.name || '未知科目');
        
        // 教师信息
        teacherInfo.set(teacher._id.toString(), {
          title: teacher.title || '初级',
          experience: teacher.experience || 0,
          isHomeroom: teacher.isHomeroom || false
        });
        
        // 班级信息
        classInfo.set(classData._id.toString(), {
          name: classData.name || '未知班级',
          level: classData.level || '普通班',
          studentCount: classData.studentCount || 30,
          isSpecial: classData.isSpecial || false
        });
      }
    }
    
    // 处理时间段
    const processedTimeSlots = timeSlots.map(ts => ({
      dayOfWeek: ts.dayOfWeek,
      period: ts.period,
      startTime: ts.startTime || this.getDefaultStartTime(ts.period),
      endTime: ts.endTime || this.getDefaultEndTime(ts.period)
    }));
    
    // 处理课程时间配置
    const periodTimeConfigs = this.extractPeriodTimeConfigs(schedulingRules);
    
    // 提取科目时间约束
    const subjectTimeConstraints = this.extractSubjectTimeConstraints(schedulingRules);
    
    // 提取固定时间课程
    const fixedTimeCourses = this.extractFixedTimeCourses(teachingPlans, schedulingRules);
    
    console.log(`   ✅ [数据预处理] 完成: ${courseAssignments.length} 个课程分配`);
    
    return {
      courseAssignments,
      courseSubjects,
      teacherInfo,
      classInfo,
      timeSlots: processedTimeSlots,
      periodTimeConfigs,
      subjectTimeConstraints,
      fixedTimeCourses,
      rooms
    };
  }

  /**
   * 创建决策变量
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createDecisionVariables(data: ProcessedData): void {
    console.log('   🔍 [决策变量] 开始创建决策变量...');
    
    // 为每个课程分配创建二进制变量
    for (const assignment of data.courseAssignments) {
      for (const timeSlot of data.timeSlots) {
        const varName = `assign_${assignment.courseId}_${assignment.classId}_${assignment.teacherId}_${timeSlot.dayOfWeek}_${timeSlot.period}`;
        
        // 创建二进制变量：0表示不分配，1表示分配
        const assignmentVar = this.model.newIntVar(0, 1, varName);
        this.variables.set(varName, assignmentVar);
      }
    }
    
    console.log(`   ✅ [决策变量] 创建完成: ${this.variables.size} 个变量`);
  }

  /**
   * 创建硬约束
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createHardConstraints(data: ProcessedData): void {
    console.log('   🔍 [硬约束] 开始创建硬约束...');
    
    // 1. 基础冲突约束
    this.createBasicConflictConstraints(data);
    
    // 2. 固定时间课程约束
    this.createFixedTimeConstraints(data);
    
    // 3. 科目时间约束（硬约束部分）
    this.createSubjectTimeHardConstraints(data);
    
    // 4. 分散度硬约束
    this.distributionConstraints.createSameDaySubjectCountConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects
    );
    
    this.distributionConstraints.createElectiveSubjectDailyConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects
    );
    
    console.log('   ✅ [硬约束] 创建完成');
  }

  /**
   * 创建软约束（优化目标）
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createSoftConstraints(data: ProcessedData): void {
    console.log('   🔍 [软约束] 开始创建软约束...');
    
    // 1. 科学用脑约束
    const cognitiveScore = this.cognitiveConstraints.createCognitiveLoadBrainStateConstraints(
      data.courseAssignments,
      data.timeSlots,
      this.createCognitiveLoadScores(data.courseSubjects),
      this.createBrainStateScores(data.timeSlots)
    );
    
    // 2. 学习节奏约束
    const rhythmScore = this.cognitiveConstraints.createLearningRhythmConstraints(
      data.courseAssignments,
      data.timeSlots,
      this.createCognitiveLoadScores(data.courseSubjects)
    );
    
    // 3. 黄金时段约束
    const goldenTimeScore = this.cognitiveConstraints.createGoldenTimeConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects,
      data.periodTimeConfigs
    );
    
    // 4. 连堂课约束
    const continuousScore = this.cognitiveConstraints.createContinuousCourseConstraints(
      data.courseAssignments,
      data.timeSlots,
      this.extractContinuousCourses(data.courseAssignments)
    );
    
    // 5. 科目分散度约束
    const distributionScore = this.distributionConstraints.createSubjectDistributionConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects
    );
    
    // 6. 核心课程分布约束
    const coreDistributionScore = this.distributionConstraints.createCoreSubjectDistributionConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects
    );
    
    // 7. 连续天数约束
    const consecutiveScore = this.distributionConstraints.createConsecutiveDaysConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects,
      3 // 最大连续3天
    );
    
    // 8. 课程类型优先级约束
    const courseTypePriorityScore = this.priorityConstraints.createCourseTypePriorityConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects,
      data.periodTimeConfigs
    );
    
    // 9. 教师重要性约束
    const teacherImportanceScore = this.priorityConstraints.createTeacherImportanceConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.teacherInfo
    );
    
    // 10. 班级重要性约束
    const classImportanceScore = this.priorityConstraints.createClassImportanceConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.classInfo
    );
    
    // 11. 综合优先级约束
    const comprehensivePriorityScore = this.priorityConstraints.createComprehensivePriorityConstraints(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects,
      data.teacherInfo,
      data.classInfo,
      data.periodTimeConfigs
    );
    
    // 12. 科目时间约束优先级（最高优先级）
    const subjectTimeConstraintPriorityScore = this.priorityConstraints.createSubjectTimeConstraintPriority(
      data.courseAssignments,
      data.timeSlots,
      data.courseSubjects,
      data.subjectTimeConstraints
    );
    
    // 组合所有软约束为目标函数
    const totalObjective = LinearExprStatic.sum(
      LinearExprStatic.prod(cognitiveScore, LinearExprStatic.constant(this.constraintWeights.cognitive)),
      LinearExprStatic.prod(rhythmScore, LinearExprStatic.constant(this.constraintWeights.cognitive * 0.3)),
      LinearExprStatic.prod(goldenTimeScore, LinearExprStatic.constant(this.constraintWeights.cognitive * 0.2)),
      LinearExprStatic.prod(continuousScore, LinearExprStatic.constant(this.constraintWeights.cognitive * 0.1)),
      LinearExprStatic.prod(distributionScore, LinearExprStatic.constant(this.constraintWeights.distribution * 0.4)),
      LinearExprStatic.prod(coreDistributionScore, LinearExprStatic.constant(this.constraintWeights.distribution * 0.4)),
      LinearExprStatic.prod(consecutiveScore, LinearExprStatic.constant(this.constraintWeights.distribution * 0.2)),
      LinearExprStatic.prod(courseTypePriorityScore, LinearExprStatic.constant(this.constraintWeights.priority * 0.2)),
      LinearExprStatic.prod(teacherImportanceScore, LinearExprStatic.constant(this.constraintWeights.priority * 0.1)),
      LinearExprStatic.prod(classImportanceScore, LinearExprStatic.constant(this.constraintWeights.priority * 0.1)),
      LinearExprStatic.prod(comprehensivePriorityScore, LinearExprStatic.constant(this.constraintWeights.priority * 0.3)),
      LinearExprStatic.prod(subjectTimeConstraintPriorityScore, LinearExprStatic.constant(this.constraintWeights.priority * 0.3))
    );
    
    // 设置目标函数：最大化总分
    this.model.maximize(totalObjective);
    
    console.log('   ✅ [软约束] 创建完成');
  }

  /**
   * 求解模型
   * 
   * Returns:
   *   CpSolverStatus: 求解状态
   */
  private async solveModel(): Promise<CpSolverStatus> {
    console.log('   🔍 [模型求解] 开始求解...');
    
    // 设置求解器参数
    this.solver.parameters.maxTimeInSeconds = this.maxTimeInSeconds;
    this.solver.parameters.numSearchWorkers = this.numSearchWorkers;
    this.solver.parameters.logSearchProgress = true;
    
    // 求解
    const status = await this.solver.solve(this.model);
    
    console.log(`   ✅ [模型求解] 求解完成，状态: ${status}`);
    return status;
  }

  /**
   * 处理求解结果
   * 
   * Args:
   *   status: 求解状态
   *   data: 预处理后的数据
   * 
   * Returns:
   *   ORToolsScheduleResult: 排课结果
   */
  private processSolution(status: CpSolverStatus, data: ProcessedData): ORToolsScheduleResult {
    console.log('   🔍 [结果处理] 开始处理求解结果...');
    
    if (status === CpSolverStatusStatic.OPTIMAL || status === CpSolverStatusStatic.FEASIBLE) {
      // 提取分配结果
      const assignments = this.extractAssignments(data);
      
      console.log(`   ✅ [结果处理] 成功提取 ${assignments.length} 个分配`);
      
      return {
        success: true,
        status: status === CpSolverStatusStatic.OPTIMAL ? 'optimal' : 'feasible',
        assignments,
        objectiveValue: this.solver.objectiveValue,
        solveTime: this.solver.wallTime,
        message: `排课成功完成，状态: ${status === CpSolverStatusStatic.OPTIMAL ? '最优解' : '可行解'}`
      };
    } else {
      console.log(`   ❌ [结果处理] 求解失败，状态: ${status}`);
      
      return {
        success: false,
        status: 'infeasible',
        assignments: [],
        objectiveValue: 0,
        solveTime: this.solver.wallTime,
        message: `排课失败，状态: ${status}`
      };
    }
  }

  /**
   * 配置求解器参数
   */
  private configureSolver(): void {
    this.solver.parameters.maxTimeInSeconds = this.maxTimeInSeconds;
    this.solver.parameters.numSearchWorkers = this.numSearchWorkers;
    this.solver.parameters.logSearchProgress = true;
    this.solver.parameters.cpModelProverParameters = 'max_time_in_seconds: ' + this.maxTimeInSeconds;
  }

  /**
   * 创建基础冲突约束
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createBasicConflictConstraints(data: ProcessedData): void {
    // 教师冲突：同一教师不能在同一时间段有多个课程
    for (const teacherId of new Set(data.courseAssignments.map(a => a.teacherId))) {
      for (const timeSlot of data.timeSlots) {
        const teacherAssignments = data.courseAssignments.filter(a => a.teacherId === teacherId);
        const teacherVars = teacherAssignments.map(a => 
          this.variables.get(`assign_${a.courseId}_${a.classId}_${a.teacherId}_${timeSlot.dayOfWeek}_${timeSlot.period}`)
        ).filter(Boolean) as IntVar[];
        
        if (teacherVars.length > 0) {
          const teacherSum = LinearExprStatic.sum(teacherVars);
          this.model.addLessOrEqual(teacherSum, 1);
        }
      }
    }
    
    // 班级冲突：同一班级不能在同一时间段有多个课程
    for (const classId of new Set(data.courseAssignments.map(a => a.classId))) {
      for (const timeSlot of data.timeSlots) {
        const classAssignments = data.courseAssignments.filter(a => a.classId === classId);
        const classVars = classAssignments.map(a => 
          this.variables.get(`assign_${a.courseId}_${a.classId}_${a.teacherId}_${timeSlot.dayOfWeek}_${timeSlot.period}`)
        ).filter(Boolean) as IntVar[];
        
        if (classVars.length > 0) {
          const classSum = LinearExprStatic.sum(classVars);
          this.model.addLessOrEqual(classSum, 1);
        }
      }
    }
  }

  /**
   * 创建固定时间课程约束
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createFixedTimeConstraints(data: ProcessedData): void {
    for (const fixedCourse of data.fixedTimeCourses) {
      const { courseId, classId, teacherId, dayOfWeek, period } = fixedCourse;
      
      // 固定时间课程必须分配
      const fixedVar = this.variables.get(`assign_${courseId}_${classId}_${teacherId}_${dayOfWeek}_${period}`);
      if (fixedVar) {
        this.model.addEquality(fixedVar, 1);
      }
      
      // 其他时间段不能分配该课程
      for (const timeSlot of data.timeSlots) {
        if (timeSlot.dayOfWeek === dayOfWeek && timeSlot.period === period) {
          continue; // 跳过固定时间段
        }
        
        const otherVar = this.variables.get(`assign_${courseId}_${classId}_${teacherId}_${timeSlot.dayOfWeek}_${timeSlot.period}`);
        if (otherVar) {
          this.model.addEquality(otherVar, 0);
        }
      }
    }
  }

  /**
   * 创建科目时间硬约束
   * 
   * Args:
   *   data: 预处理后的数据
   */
  private createSubjectTimeHardConstraints(data: ProcessedData): void {
    // 这里可以添加科目时间的硬约束
    // 例如：某些科目必须在特定时间段出现
  }

  /**
   * 提取分配结果
   * 
   * Args:
   *   data: 预处理后的数据
   * 
   * Returns:
   *   CourseAssignment[]: 课程分配数组
   */
  private extractAssignments(data: ProcessedData): CourseAssignment[] {
    const assignments: CourseAssignment[] = [];
    
    for (const [varName, variable] of this.variables) {
      const value = this.solver.value(variable);
      
      if (value === 1) {
        // 解析变量名：assign_${courseId}_${classId}_${teacherId}_${dayOfWeek}_${period}
        const parts = varName.split('_');
        if (parts.length >= 6) {
          const courseId = parts[1];
          const classId = parts[2];
          const teacherId = parts[3];
          const dayOfWeek = parseInt(parts[4]);
          const period = parseInt(parts[5]);
          
          assignments.push({
            courseId,
            classId,
            teacherId,
            dayOfWeek,
            period,
            roomId: this.findRoomForAssignment(classId, data.rooms),
            isFixed: false
          });
        }
      }
    }
    
    return assignments;
  }

  /**
   * 为分配查找教室
   * 
   * Args:
   *   classId: 班级ID
   *   rooms: 可用教室
   * 
   * Returns:
   *   string: 教室ID
   */
  private findRoomForAssignment(classId: string, rooms: any[]): string {
    // 优先使用班级固定教室
    const fixedRoom = rooms.find(room => room.classId === classId);
    if (fixedRoom) {
      return fixedRoom._id.toString();
    }
    
    // 使用第一个可用教室
    return rooms.length > 0 ? rooms[0]._id.toString() : '';
  }

  /**
   * 创建认知负荷评分
   * 
   * Args:
   *   courseSubjects: 课程科目映射
   * 
   * Returns:
   *   Map<string, number>: 课程ID到认知负荷评分的映射
   */
  private createCognitiveLoadScores(courseSubjects: Map<string, string>): Map<string, number> {
    const scores = new Map<string, number>();
    
    for (const [courseId, subject] of courseSubjects) {
      const lowerSubject = subject.toLowerCase();
      
      // 高认知负荷课程：逻辑思维、抽象概念
      if (lowerSubject.includes('数学') || lowerSubject.includes('物理') || lowerSubject.includes('化学') ||
          lowerSubject.includes('math') || lowerSubject.includes('physics') || lowerSubject.includes('chemistry')) {
        scores.set(courseId, 3);
      }
      // 中等认知负荷课程：语言、综合知识
      else if (lowerSubject.includes('语文') || lowerSubject.includes('英语') || lowerSubject.includes('生物') ||
               lowerSubject.includes('chinese') || lowerSubject.includes('english') || lowerSubject.includes('biology')) {
        scores.set(courseId, 2);
      }
      // 低认知负荷课程：艺术、体力活动
      else if (lowerSubject.includes('音乐') || lowerSubject.includes('美术') || lowerSubject.includes('体育') ||
               lowerSubject.includes('music') || lowerSubject.includes('art') || lowerSubject.includes('pe')) {
        scores.set(courseId, 1);
      }
      else {
        scores.set(courseId, 2); // 默认中等认知负荷
      }
    }
    
    return scores;
  }

  /**
   * 创建脑状态评分
   * 
   * Args:
   *   timeSlots: 时间段数组
   * 
   * Returns:
   *   Map<string, number>: 时间段到脑状态评分的映射
   */
  private createBrainStateScores(timeSlots: Array<{dayOfWeek: number, period: number, startTime: string}>): Map<string, number> {
    const scores = new Map<string, number>();
    
    for (const timeSlot of timeSlots) {
      const timeSlotKey = `${timeSlot.dayOfWeek}_${timeSlot.period}`;
      const startHour = parseInt(timeSlot.startTime.split(':')[0]);
      
      if (startHour < 12) {
        // 上午节次：逻辑思维较强
        if (timeSlot.period === 1 || timeSlot.period === 2) {
          scores.set(timeSlotKey, 3); // 峰值状态：注意力最集中
        } else if (timeSlot.period === 3) {
          scores.set(timeSlotKey, 2); // 正常状态：注意力开始下降
        } else {
          scores.set(timeSlotKey, 2); // 正常状态
        }
      } else {
        // 下午节次：创造力较强
        if (timeSlot.period === 4 || timeSlot.period === 5) {
          scores.set(timeSlotKey, 3); // 峰值状态：下午注意力恢复
        } else if (timeSlot.period === 7 || timeSlot.period === 8) {
          scores.set(timeSlotKey, 1); // 低峰状态：注意力下降
        } else {
          scores.set(timeSlotKey, 2); // 正常状态
        }
      }
    }
    
    return scores;
  }

  /**
   * 提取连堂课信息
   * 
   * Args:
   *   courseAssignments: 课程分配数组
   * 
   * Returns:
   *   Array<{courseId: string, requiredHours: number}>: 连堂课信息
   */
  private extractContinuousCourses(courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>): Array<{courseId: string, requiredHours: number}> {
    // 这里可以根据实际业务逻辑提取连堂课信息
    // 暂时返回空数组
    return [];
  }

  /**
   * 提取课程时间配置
   * 
   * Args:
   *   schedulingRules: 排课规则
   * 
   * Returns:
   *   Array<{period: number, startTime: string, endTime: string}>: 课程时间配置
   */
  private extractPeriodTimeConfigs(schedulingRules: any[]): Array<{period: number, startTime: string, endTime: string}> {
    // 默认配置：上午3节，下午4节
    return [
      { period: 1, startTime: '08:00', endTime: '08:45' },
      { period: 2, startTime: '08:55', endTime: '09:40' },
      { period: 3, startTime: '09:50', endTime: '10:35' },
      { period: 4, startTime: '14:00', endTime: '14:45' },
      { period: 5, startTime: '14:55', endTime: '15:40' },
      { period: 6, startTime: '15:50', endTime: '16:35' },
      { period: 7, startTime: '16:45', endTime: '17:30' }
    ];
  }

  /**
   * 提取科目时间约束
   * 
   * Args:
   *   schedulingRules: 排课规则
   * 
   * Returns:
   *   Array<{subject: string, requiredOccurrences: number, timeRange: {startDay: number, endDay: number}, period: number}>: 科目时间约束
   */
  private extractSubjectTimeConstraints(schedulingRules: any[]): Array<{
    subject: string;
    requiredOccurrences: number;
    timeRange: { startDay: number; endDay: number };
    period: number;
  }> {
    // 这里可以根据实际业务逻辑提取科目时间约束
    // 暂时返回空数组
    return [];
  }

  /**
   * 提取固定时间课程
   * 
   * Args:
   *   teachingPlans: 教学计划
   *   schedulingRules: 排课规则
   * 
   * Returns:
   *   Array<{courseId: string, classId: string, teacherId: string, dayOfWeek: number, period: number}>: 固定时间课程
   */
  private extractFixedTimeCourses(teachingPlans: any[], schedulingRules: any[]): Array<{
    courseId: string;
    classId: string;
    teacherId: string;
    dayOfWeek: number;
    period: number;
  }> {
    const fixedCourses: Array<{
      courseId: string;
      classId: string;
      teacherId: string;
      dayOfWeek: number;
      period: number;
    }> = [];
    
    // 从教学计划中提取固定时间课程
    for (const plan of teachingPlans) {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        continue;
      }
      
      for (const assignment of plan.courseAssignments) {
        if (assignment.isFixedTime && assignment.fixedTimeSlot) {
          fixedCourses.push({
            courseId: assignment.course._id.toString(),
            classId: plan.class._id.toString(),
            teacherId: assignment.teacher._id.toString(),
            dayOfWeek: assignment.fixedTimeSlot.dayOfWeek,
            period: assignment.fixedTimeSlot.period
          });
        }
      }
    }
    
    return fixedCourses;
  }

  /**
   * 获取默认开始时间
   * 
   * Args:
   *   period: 节次
   * 
   * Returns:
   *   string: 开始时间
   */
  private getDefaultStartTime(period: number): string {
    const timeMap: { [key: number]: string } = {
      1: '08:00', 2: '08:55', 3: '09:50', 4: '14:00', 5: '14:55', 6: '15:50', 7: '16:45'
    };
    return timeMap[period] || '08:00';
  }

  /**
   * 获取默认结束时间
   * 
   * Args:
   *   period: 节次
   * 
   * Returns:
   *   string: 结束时间
   */
  private getDefaultEndTime(period: number): string {
    const timeMap: { [key: number]: string } = {
      1: '08:45', 2: '09:40', 3: '10:35', 4: '14:45', 5: '15:40', 6: '16:35', 7: '17:30'
    };
    return timeMap[period] || '08:45';
  }
}

// 类型定义
interface ProcessedData {
  courseAssignments: Array<{courseId: string, classId: string, teacherId: string}>;
  courseSubjects: Map<string, string>;
  teacherInfo: Map<string, {title: string, experience: number, isHomeroom: boolean}>;
  classInfo: Map<string, {name: string, level: string, studentCount: number, isSpecial: boolean}>;
  timeSlots: Array<{dayOfWeek: number, period: number, startTime: string, endTime: string}>;
  periodTimeConfigs: Array<{period: number, startTime: string, endTime: string}>;
  subjectTimeConstraints: Array<{
    subject: string;
    requiredOccurrences: number;
    timeRange: { startDay: number; endDay: number };
    period: number;
  }>;
  fixedTimeCourses: Array<{
    courseId: string;
    classId: string;
    teacherId: string;
    dayOfWeek: number;
    period: number;
  }>;
  rooms: any[];
}

interface CourseAssignment {
  courseId: string;
  classId: string;
  teacherId: string;
  dayOfWeek: number;
  period: number;
  roomId: string;
  isFixed: boolean;
}

export interface ORToolsScheduleResult {
  success: boolean;
  status: 'optimal' | 'feasible' | 'infeasible';
  assignments: CourseAssignment[];
  objectiveValue: number;
  solveTime: number;
  message: string;
}
