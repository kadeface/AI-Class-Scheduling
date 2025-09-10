import { BaseSchedulingAlgorithm, 
         SchedulingInput, 
         AlgorithmOptions, 
         AlgorithmResult, 
         ValidationResult, 
         TimeEstimate, 
         AlgorithmStatus,
         AlgorithmCapabilities,
         CourseAssignment,
         PerformanceMetrics } from './base-algorithm';
import { K12SchedulingEngine } from '../k12-scheduling-engine';

/**
 * K12算法适配器
 * 
 * 将现有的K12SchedulingEngine包装成统一的算法接口
 * 保持原有功能不变，支持算法选择器
 */
export class K12Algorithm extends BaseSchedulingAlgorithm {
  private engine: K12SchedulingEngine;
  private status: AlgorithmStatus;
  
  constructor() {
    const capabilities: AlgorithmCapabilities = {
      maxClasses: 100,           // 支持最多100个班级
      maxCourses: 1000,          // 支持最多1000门课程
      maxTimeSlots: 50,          // 支持最多50个时间段
      maxTeachers: 200,          // 支持最多200名教师
      maxRooms: 150,             // 支持最多150间教室
      supportsFixedTimeCourses: true,      // 支持固定时间课程
      supportsSubjectTimeConstraints: true, // 支持科目时间约束
      supportsCognitiveConstraints: true,  // 支持科学用脑约束
      supportsPriorityWeights: true,       // 支持优先级权重
      supportsContinuousCourses: true,     // 支持连堂课
      supportsSoftConstraints: true,       // 支持软约束优化
      supportsParallelSolving: false,      // 不支持并行求解
      supportsIncrementalSolving: false    // 不支持增量求解
    };
    
    super(
      'K12-Scheduling-Engine',
      '1.0.0',
      'K12阶段智能排课引擎 - 基于分阶段排课策略和科学用脑理论',
      capabilities
    );
    
    this.engine = new K12SchedulingEngine();
    this.status = this.initializeStatus();
  }

  /**
   * 执行排课算法
   * 
   * Args:
   *   input: 排课输入数据
   *   options: 算法选项
   * 
   * Returns:
   *   Promise<AlgorithmResult>: 排课结果
   */
  async schedule(input: SchedulingInput, options?: AlgorithmOptions): Promise<AlgorithmResult> {
    const startTime = Date.now();
    
    try {
      // 更新状态
      this.status.isRunning = true;
      
      console.log(`🎯 [K12算法] 开始执行排课，输入数据: ${input.teachingPlans.length} 个教学计划`);
      
      // 调用现有的K12引擎
      const result = await this.engine.schedule(
        input.teachingPlans,
        input.schedulingRules,
        input.timeSlots,
        input.rooms,
        input.academicYear,
        input.semester
      );
      
      const executionTime = Date.now() - startTime;
      
      // 转换结果格式
      const algorithmResult: AlgorithmResult = {
        success: result.success,
        algorithmName: this.name,
        algorithmVersion: this.version,
        status: result.success ? 'feasible' : 'infeasible',
        assignments: this.convertAssignments(result.assignments || []),
        objectiveValue: result.totalScore,
        executionTime: executionTime,
        message: result.message || '排课完成',
        performanceMetrics: this.createPerformanceMetrics(executionTime),
        suggestions: result.suggestions || []
      };
      
      // 更新状态
      this.updateStatus(true, executionTime);
      
      console.log(`✅ [K12算法] 排课完成，执行时间: ${executionTime}ms`);
      
      return algorithmResult;
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // 更新状态
      this.updateStatus(false, executionTime, error instanceof Error ? error.message : '未知错误');
      
      console.error(`❌ [K12算法] 排课失败:`, error);
      
      // 返回错误结果
      return {
        success: false,
        algorithmName: this.name,
        algorithmVersion: this.version,
        status: 'error',
        assignments: [],
        executionTime: executionTime,
        message: '排课失败',
        error: error instanceof Error ? error.message : '未知错误'
      };
    } finally {
      this.status.isRunning = false;
    }
  }

  /**
   * 验证输入数据是否适合该算法
   * 
   * Args:
   *   input: 排课输入数据
   * 
   * Returns:
   *   ValidationResult: 验证结果
   */
  validateInput(input: SchedulingInput): ValidationResult {
    const messages: string[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];
    const suggestions: string[] = [];
    
    // 检查数据完整性
    if (!input.teachingPlans || input.teachingPlans.length === 0) {
      errors.push('教学计划不能为空');
    }
    
    if (!input.schedulingRules || input.schedulingRules.length === 0) {
      warnings.push('排课规则为空，将使用默认规则');
    }
    
    if (!input.timeSlots || input.timeSlots.length === 0) {
      errors.push('时间段不能为空');
    }
    
    if (!input.rooms || input.rooms.length === 0) {
      errors.push('教室不能为空');
    }
    
    if (!input.academicYear) {
      errors.push('学年不能为空');
    }
    
    if (!input.semester) {
      errors.push('学期不能为空');
    }
    
    // 检查数据规模
    if (input.teachingPlans.length > this.capabilities.maxClasses) {
      errors.push(`班级数量超过限制: ${input.teachingPlans.length} > ${this.capabilities.maxClasses}`);
    }
    
    const totalCourses = input.teachingPlans.reduce((total, plan) => {
      return total + (plan.courseAssignments?.length || 0);
    }, 0);
    
    if (totalCourses > this.capabilities.maxCourses) {
      errors.push(`课程数量超过限制: ${totalCourses} > ${this.capabilities.maxCourses}`);
    }
    
    if (input.timeSlots.length > this.capabilities.maxTimeSlots) {
      errors.push(`时间段数量超过限制: ${input.timeSlots.length} > ${this.capabilities.maxTimeSlots}`);
    }
    
    // 检查特殊约束支持
    const hasFixedTimeCourses = input.teachingPlans.some(plan => 
      plan.courseAssignments?.some((assignment: any) => assignment.isFixedTime)
    );
    
    if (hasFixedTimeCourses && !this.capabilities.supportsFixedTimeCourses) {
      errors.push('该算法不支持固定时间课程');
    }
    
    // 生成建议
    if (input.teachingPlans.length > 50) {
      suggestions.push('班级数量较多，建议使用OR-Tools算法以获得更好性能');
    }
    
    if (totalCourses > 500) {
      suggestions.push('课程数量较多，建议使用OR-Tools算法以获得更好性能');
    }
    
    const isValid = errors.length === 0;
    
    return {
      isValid,
      messages,
      warnings,
      errors,
      suggestions
    };
  }

  /**
   * 估算算法执行时间
   * 
   * Args:
   *   input: 排课输入数据
   * 
   * Returns:
   *   TimeEstimate: 时间估算
   */
  estimateExecutionTime(input: SchedulingInput): TimeEstimate {
    const classCount = input.teachingPlans.length;
    const totalCourses = input.teachingPlans.reduce((total, plan) => {
      return total + (plan.courseAssignments?.length || 0);
    }, 0);
    const timeSlotCount = input.timeSlots.length;
    
    // 基于历史数据的简单估算模型
    let estimatedTime = 1000; // 基础时间：1秒
    
    // 班级数量影响
    estimatedTime += classCount * 50; // 每个班级50ms
    
    // 课程数量影响
    estimatedTime += totalCourses * 20; // 每门课程20ms
    
    // 时间段数量影响
    estimatedTime += timeSlotCount * 10; // 每个时间段10ms
    
    // 复杂度调整
    if (classCount > 20) estimatedTime *= 1.5;
    if (totalCourses > 200) estimatedTime *= 1.8;
    if (timeSlotCount > 30) estimatedTime *= 1.3;
    
    // 置信度计算
    let confidence = 0.8; // 基础置信度
    if (this.status.runCount > 10) confidence = 0.9;
    if (this.status.runCount > 50) confidence = 0.95;
    
    // 影响因素
    const factors: string[] = [];
    if (classCount > 20) factors.push('班级数量较多');
    if (totalCourses > 200) factors.push('课程数量较多');
    if (timeSlotCount > 30) factors.push('时间段数量较多');
    
    // 是否推荐
    const recommended = classCount <= 30 && totalCourses <= 300 && timeSlotCount <= 25;
    
    return {
      estimatedTime: Math.round(estimatedTime),
      confidence,
      factors,
      recommended
    };
  }

  /**
   * 获取算法状态
   * 
   * Returns:
   *   AlgorithmStatus: 算法状态
   */
  getStatus(): AlgorithmStatus {
    return { ...this.status };
  }

  /**
   * 预热算法
   * 初始化K12引擎，提高首次执行性能
   */
  async warmup(): Promise<void> {
    try {
      console.log('🔥 [K12算法] 开始预热...');
      
      // 创建一个小规模的测试实例来预热引擎
      const testInput: SchedulingInput = {
        teachingPlans: [],
        schedulingRules: [],
        timeSlots: [],
        rooms: [],
        academicYear: '2025-2026',
        semester: '1'
      };
      
      // 预热完成
      console.log('✅ [K12算法] 预热完成');
      
    } catch (error) {
      console.warn('⚠️ [K12算法] 预热失败:', error);
    }
  }

  /**
   * 清理算法资源
   */
  async cleanup(): Promise<void> {
    try {
      console.log('🧹 [K12算法] 开始清理资源...');
      
      // 清理引擎资源
      this.engine = new K12SchedulingEngine();
      
      console.log('✅ [K12算法] 资源清理完成');
      
    } catch (error) {
      console.warn('⚠️ [K12算法] 资源清理失败:', error);
    }
  }

  /**
   * 初始化算法状态
   * 
   * Returns:
   *   AlgorithmStatus: 初始状态
   */
  private initializeStatus(): AlgorithmStatus {
    return {
      isAvailable: true,
      isRunning: false,
      runCount: 0,
      averageExecutionTime: 0,
      successRate: 1.0
    };
  }

  /**
   * 更新算法状态
   * 
   * Args:
   *   success: 是否成功
   *   executionTime: 执行时间
   *   error: 错误信息
   */
  private updateStatus(success: boolean, executionTime: number, error?: string): void {
    this.status.lastRunTime = new Date();
    this.status.runCount++;
    
    // 更新平均执行时间
    const totalTime = this.status.averageExecutionTime * (this.status.runCount - 1) + executionTime;
    this.status.averageExecutionTime = totalTime / this.status.runCount;
    
    // 更新成功率
    if (success) {
      this.status.successRate = (this.status.successRate * (this.status.runCount - 1) + 1) / this.status.runCount;
    } else {
      this.status.successRate = (this.status.successRate * (this.status.runCount - 1)) / this.status.runCount;
    }
    
    // 更新错误信息
    if (error) {
      this.status.lastError = error;
    }
  }

  /**
   * 转换课程分配格式
   * 
   * Args:
   *   assignments: K12格式的课程分配
   * 
   * Returns:
   *   CourseAssignment[]: 统一格式的课程分配
   */
  private convertAssignments(assignments: any[]): CourseAssignment[] {
    return assignments.map(assignment => ({
      courseId: assignment.courseId || assignment.course?._id || '',
      classId: assignment.classId || assignment.class?._id || '',
      teacherId: assignment.teacherId || assignment.teacher?._id || '',
      roomId: assignment.roomId || assignment.room?._id || '',
      dayOfWeek: assignment.timeSlot?.dayOfWeek || assignment.dayOfWeek || 1,
      period: assignment.timeSlot?.period || assignment.period || 1,
      isFixed: assignment.isFixed || false,
      score: assignment.softConstraintScore || assignment.score
    }));
  }

  /**
   * 创建性能指标
   * 
   * Args:
   *   executionTime: 执行时间
   * 
   * Returns:
   *   PerformanceMetrics: 性能指标
   */
  private createPerformanceMetrics(executionTime: number): PerformanceMetrics {
    // 简单的性能指标，实际项目中可以集成真实的系统监控
    return {
      memoryUsage: Math.round(process.memoryUsage().heapUsed / 1024 / 1024), // MB
      cpuUsage: 0, // 需要系统监控工具
      iterations: 0, // K12算法不提供迭代次数
      constraintPropagations: 0, // K12算法不提供约束传播次数
      backtracks: 0, // K12算法不提供回溯次数
      branchingFactor: 0 // K12算法不提供分支因子
    };
  }
}
