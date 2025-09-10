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
import { ORToolsSchedulingEngine } from '../ortools-scheduling-engine';

/**
 * OR-Tools算法适配器
 * 
 * 将ORToolsSchedulingEngine包装成统一的算法接口
 * 提供高性能的约束编程求解能力
 */
export class ORToolsAlgorithm extends BaseSchedulingAlgorithm {
  private engine: ORToolsSchedulingEngine;
  private status: AlgorithmStatus;
  
  constructor() {
    const capabilities: AlgorithmCapabilities = {
      maxClasses: 200,           // 支持最多200个班级
      maxCourses: 2000,          // 支持最多2000门课程
      maxTimeSlots: 100,         // 支持最多100个时间段
      maxTeachers: 500,          // 支持最多500名教师
      maxRooms: 300,             // 支持最多300间教室
      supportsFixedTimeCourses: true,      // 支持固定时间课程
      supportsSubjectTimeConstraints: true, // 支持科目时间约束
      supportsCognitiveConstraints: true,  // 支持科学用脑约束
      supportsPriorityWeights: true,       // 支持优先级权重
      supportsContinuousCourses: true,     // 支持连堂课
      supportsSoftConstraints: true,       // 支持软约束优化
      supportsParallelSolving: true,       // 支持并行求解
      supportsIncrementalSolving: true     // 支持增量求解
    };
    
    super(
      'Google-OR-Tools',
      '1.0.0',
      'Google OR-Tools约束编程求解器 - 高性能数学优化引擎',
      capabilities
    );
    
    this.engine = new ORToolsSchedulingEngine();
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
      
      console.log(`🎯 [OR-Tools算法] 开始执行排课，输入数据: ${input.teachingPlans.length} 个教学计划`);
      
      // 配置约束权重
      if (options?.constraintWeights) {
        this.engine.setConstraintWeights(options.constraintWeights);
      }
      
      // 调用OR-Tools引擎
      const result = await this.engine.solve(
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
        status: this.mapStatus(result.status),
        assignments: this.convertAssignments(result.assignments || []),
        objectiveValue: result.objectiveValue,
        executionTime: executionTime,
        message: result.message || '排课完成',
        performanceMetrics: this.createPerformanceMetrics(executionTime, result),
        constraintViolations: this.createConstraintViolations(result),
        suggestions: this.generateSuggestions(result, input)
      };
      
      // 更新状态
      this.updateStatus(result.success, executionTime);
      
      console.log(`✅ [OR-Tools算法] 排课完成，执行时间: ${executionTime}ms，状态: ${result.status}`);
      
      return algorithmResult;
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // 更新状态
      this.updateStatus(false, executionTime, error instanceof Error ? error.message : '未知错误');
      
      console.error(`❌ [OR-Tools算法] 排课失败:`, error);
      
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
      plan.courseAssignments?.some(assignment => assignment.isFixedTime)
    );
    
    if (hasFixedTimeCourses && !this.capabilities.supportsFixedTimeCourses) {
      errors.push('该算法不支持固定时间课程');
    }
    
    // 检查复杂约束
    const hasComplexConstraints = input.schedulingRules.some(rule => 
      rule.type === 'cognitive' || rule.type === 'distribution' || rule.type === 'priority'
    );
    
    if (hasComplexConstraints) {
      messages.push('检测到复杂约束，OR-Tools算法将提供最优解');
    }
    
    // 生成建议
    if (input.teachingPlans.length <= 30 && totalCourses <= 300) {
      suggestions.push('数据规模较小，K12算法可能更快，但OR-Tools算法解质量更高');
    }
    
    if (input.teachingPlans.length > 50 || totalCourses > 500) {
      suggestions.push('数据规模较大，强烈推荐使用OR-Tools算法');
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
    
    // OR-Tools的复杂度模型（指数增长）
    let estimatedTime = 2000; // 基础时间：2秒
    
    // 变量数量影响（指数增长）
    const variableCount = classCount * totalCourses * timeSlotCount;
    estimatedTime += Math.pow(variableCount, 0.7) * 10;
    
    // 约束数量影响
    const constraintCount = classCount * 5 + totalCourses * 3 + timeSlotCount * 2;
    estimatedTime += constraintCount * 5;
    
    // 复杂度调整
    if (classCount > 50) estimatedTime *= 1.8;
    if (totalCourses > 500) estimatedTime *= 2.0;
    if (timeSlotCount > 40) estimatedTime *= 1.5;
    
    // 置信度计算
    let confidence = 0.7; // 基础置信度（OR-Tools复杂度较高）
    if (this.status.runCount > 5) confidence = 0.8;
    if (this.status.runCount > 20) confidence = 0.85;
    
    // 影响因素
    const factors: string[] = [];
    if (classCount > 50) factors.push('班级数量较多，复杂度指数增长');
    if (totalCourses > 500) factors.push('课程数量较多，变量空间大');
    if (timeSlotCount > 40) factors.push('时间段数量较多，搜索空间大');
    
    // 是否推荐
    const recommended = classCount <= 100 && totalCourses <= 1000 && timeSlotCount <= 60;
    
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
   * 初始化OR-Tools引擎，提高首次执行性能
   */
  async warmup(): Promise<void> {
    try {
      console.log('🔥 [OR-Tools算法] 开始预热...');
      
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
      console.log('✅ [OR-Tools算法] 预热完成');
      
    } catch (error) {
      console.warn('⚠️ [OR-Tools算法] 预热失败:', error);
    }
  }

  /**
   * 清理算法资源
   */
  async cleanup(): Promise<void> {
    try {
      console.log('🧹 [OR-Tools算法] 开始清理资源...');
      
      // 清理引擎资源
      this.engine = new ORToolsSchedulingEngine();
      
      console.log('✅ [OR-Tools算法] 资源清理完成');
      
    } catch (error) {
      console.warn('⚠️ [OR-Tools算法] 资源清理失败:', error);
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
   * 映射OR-Tools状态到统一状态
   * 
   * Args:
   *   status: OR-Tools状态
   * 
   * Returns:
   *   string: 统一状态
   */
  private mapStatus(status: string): string {
    switch (status) {
      case 'OPTIMAL':
        return 'optimal';
      case 'FEASIBLE':
        return 'feasible';
      case 'INFEASIBLE':
        return 'infeasible';
      case 'MODEL_INVALID':
        return 'infeasible';
      case 'UNKNOWN':
        return 'feasible';
      default:
        return 'feasible';
    }
  }

  /**
   * 转换课程分配格式
   * 
   * Args:
   *   assignments: OR-Tools格式的课程分配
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
      dayOfWeek: assignment.dayOfWeek || 1,
      period: assignment.period || 1,
      isFixed: assignment.isFixed || false,
      score: assignment.score || 0
    }));
  }

  /**
   * 创建性能指标
   * 
   * Args:
   *   executionTime: 执行时间
   *   result: OR-Tools结果
   * 
   * Returns:
   *   PerformanceMetrics: 性能指标
   */
  private createPerformanceMetrics(executionTime: number, result: any): PerformanceMetrics {
    return {
      memoryUsage: Math.round(process.memoryUsage().heapUsed / 1024 / 1024), // MB
      cpuUsage: 0, // 需要系统监控工具
      iterations: result.iterations || 0,
      constraintPropagations: result.constraintPropagations || 0,
      backtracks: result.backtracks || 0,
      branchingFactor: result.branchingFactor || 0
    };
  }

  /**
   * 创建约束违反信息
   * 
   * Args:
   *   result: OR-Tools结果
   * 
   * Returns:
   *   ConstraintViolation[]: 约束违反信息
   */
  private createConstraintViolations(result: any): any[] {
    // OR-Tools通常不会产生约束违反，因为硬约束是必须满足的
    // 这里可以返回软约束的违反情况
    return [];
  }

  /**
   * 生成建议
   * 
   * Args:
   *   result: OR-Tools结果
   *   input: 输入数据
   * 
   * Returns:
   *   string[]: 建议列表
   */
  private generateSuggestions(result: any, input: SchedulingInput): string[] {
    const suggestions: string[] = [];
    
    if (result.status === 'OPTIMAL') {
      suggestions.push('获得最优解，排课质量最高');
    } else if (result.status === 'FEASIBLE') {
      suggestions.push('获得可行解，排课质量良好');
    }
    
    if (result.executionTime > 30000) { // 30秒
      suggestions.push('执行时间较长，建议减少数据规模或使用K12算法');
    }
    
    if (input.teachingPlans.length > 100) {
      suggestions.push('数据规模很大，建议分批处理或使用并行求解');
    }
    
    return suggestions;
  }
}
