import { BaseSchedulingAlgorithm, 
         SchedulingInput, 
         AlgorithmOptions, 
         AlgorithmResult,
         ValidationResult,
         TimeEstimate } from './algorithms/base-algorithm';
import { AlgorithmRegistry, 
         AlgorithmMetadata, 
         SystemRequirements,
         CompatibilityResult } from './algorithm-registry';

/**
 * 智能算法选择器
 * 
 * 根据输入数据特征、用户偏好和系统资源智能选择最适合的排课算法
 * 支持算法性能评估、智能推荐和自动回退机制
 */
export class AlgorithmSelector {
  private registry: AlgorithmRegistry;
  private performanceHistory: Map<string, PerformanceRecord[]> = new Map();
  private userPreferences: UserPreferences = this.getDefaultPreferences();
  
  constructor() {
    this.registry = new AlgorithmRegistry();
  }

  /**
   * 智能排课
   * 
   * 根据输入数据和用户偏好自动选择最佳算法
   * 
   * Args:
   *   input: 排课输入数据
   *   options: 排课选项
   * 
   * Returns:
   *   Promise<AlgorithmResult>: 排课结果
   */
  async schedule(input: SchedulingInput, options?: AlgorithmOptions): Promise<AlgorithmResult> {
    console.log('🎯 [智能选择器] 开始智能排课...');
    
    try {
      // 1. 分析输入数据特征
      const dataCharacteristics = this.analyzeDataCharacteristics(input);
      console.log('📊 [智能选择器] 数据特征分析完成:', dataCharacteristics);
      
      // 2. 选择最佳算法
      const selectedAlgorithm = await this.selectBestAlgorithm(input, dataCharacteristics, options);
      console.log(`🎯 [智能选择器] 选择算法: ${selectedAlgorithm.name}`);
      
      // 3. 执行排课
      const result = await this.executeScheduling(selectedAlgorithm, input, options);
      
      // 4. 记录性能数据
      this.recordPerformance(selectedAlgorithm.name, result);
      
      console.log('✅ [智能选择器] 智能排课完成');
      return result;
      
    } catch (error) {
      console.error('❌ [智能选择器] 智能排课失败:', error);
      
      // 回退到默认算法
      return await this.fallbackToDefaultAlgorithm(input, options, error);
    }
  }

  /**
   * 手动选择算法排课
   * 
   * Args:
   *   algorithmName: 算法名称
   *   input: 排课输入数据
   *   options: 排课选项
   * 
   * Returns:
   *   Promise<AlgorithmResult>: 排课结果
   */
  async scheduleWithAlgorithm(algorithmName: string, input: SchedulingInput, options?: AlgorithmOptions): Promise<AlgorithmResult> {
    console.log(`🎯 [智能选择器] 使用指定算法 ${algorithmName} 开始排课...`);
    
    try {
      // 获取算法实例
      const algorithm = this.registry.getAlgorithm(algorithmName);
      if (!algorithm) {
        throw new Error(`算法 ${algorithmName} 不存在`);
      }
      
      // 验证输入数据
      const validation = algorithm.validateInput(input);
      if (!validation.isValid) {
        throw new Error(`输入数据验证失败: ${validation.errors.join(', ')}`);
      }
      
      // 执行排课
      const result = await this.executeScheduling(algorithm, input, options);
      
      // 记录性能数据
      this.recordPerformance(algorithmName, result);
      
      console.log(`✅ [智能选择器] 算法 ${algorithmName} 排课完成`);
      return result;
      
    } catch (error) {
      console.error(`❌ [智能选择器] 算法 ${algorithmName} 排课失败:`, error);
      
      // 回退到默认算法
      return await this.fallbackToDefaultAlgorithm(input, options, error);
    }
  }

  /**
   * 获取算法推荐
   * 
   * Args:
   *   input: 排课输入数据
   *   options: 排课选项
   * 
   * Returns:
   *   AlgorithmRecommendation: 算法推荐
   */
  getAlgorithmRecommendation(input: SchedulingInput, options?: AlgorithmOptions): AlgorithmRecommendation {
    console.log('🔍 [智能选择器] 开始生成算法推荐...');
    
    try {
      // 分析数据特征
      const dataCharacteristics = this.analyzeDataCharacteristics(input);
      
      // 获取所有可用算法
      const availableAlgorithms = this.registry.getAllAlgorithmMetadata();
      
      // 为每个算法评分
      const algorithmScores = availableAlgorithms.map(metadata => {
        const algorithm = this.registry.getAlgorithm(metadata.name);
        if (!algorithm) return null;
        
        const score = this.calculateAlgorithmScore(algorithm, metadata, input, dataCharacteristics, options);
        return { metadata, score: score.score, algorithm };
      }).filter(Boolean) as AlgorithmScore[];
      
      // 按分数排序
      algorithmScores.sort((a, b) => b.score.total - a.score.total);
      
      // 生成推荐
      const recommendation: AlgorithmRecommendation = {
        inputCharacteristics: dataCharacteristics,
        algorithmScores: algorithmScores,
        topRecommendation: algorithmScores[0],
        alternativeRecommendations: algorithmScores.slice(1, 3),
        reasoning: this.generateRecommendationReasoning(algorithmScores, dataCharacteristics),
        suggestions: this.generateSuggestions(algorithmScores, dataCharacteristics),
        estimatedPerformance: this.estimateOverallPerformance(algorithmScores)
      };
      
      console.log('✅ [智能选择器] 算法推荐生成完成');
      return recommendation;
      
    } catch (error) {
      console.error('❌ [智能选择器] 算法推荐生成失败:', error);
      throw error;
    }
  }

  /**
   * 获取算法性能报告
   * 
   * Args:
   *   algorithmName: 算法名称（可选）
   * 
   * Returns:
   *   PerformanceReport: 性能报告
   */
  getPerformanceReport(algorithmName?: string): PerformanceReport {
    if (algorithmName) {
      const records = this.performanceHistory.get(algorithmName) || [];
      return this.generateAlgorithmPerformanceReport(algorithmName, records);
    } else {
      return this.generateOverallPerformanceReport();
    }
  }

  /**
   * 更新用户偏好
   * 
   * Args:
   *   preferences: 用户偏好
   */
  updateUserPreferences(preferences: Partial<UserPreferences>): void {
    this.userPreferences = { ...this.userPreferences, ...preferences };
    console.log('✅ [智能选择器] 用户偏好更新完成');
  }

  /**
   * 获取用户偏好
   * 
   * Returns:
   *   UserPreferences: 用户偏好
   */
  getUserPreferences(): UserPreferences {
    return { ...this.userPreferences };
  }

  /**
   * 预热所有算法
   */
  async warmupAllAlgorithms(): Promise<void> {
    await this.registry.warmupAllAlgorithms();
  }

  /**
   * 清理所有算法资源
   */
  async cleanupAllAlgorithms(): Promise<void> {
    await this.registry.cleanupAllAlgorithms();
  }

  /**
   * 分析输入数据特征
   * 
   * Args:
   *   input: 排课输入数据
   * 
   * Returns:
   *   DataCharacteristics: 数据特征
   */
  private analyzeDataCharacteristics(input: SchedulingInput): DataCharacteristics {
    const classCount = input.teachingPlans.length;
    const totalCourses = input.teachingPlans.reduce((total, plan) => {
      return total + (plan.courseAssignments?.length || 0);
    }, 0);
    const timeSlotCount = input.timeSlots.length;
    const teacherCount = new Set(input.teachingPlans.flatMap(plan => 
      plan.courseAssignments?.map((assignment: any) => assignment.teacherId) || []
    )).size;
    const roomCount = input.rooms.length;
    
    // 计算复杂度指标
    const complexity = this.calculateComplexity(classCount, totalCourses, timeSlotCount);
    
    // 检查特殊约束
    const hasFixedTimeCourses = input.teachingPlans.some(plan => 
      plan.courseAssignments?.some((assignment: any) => assignment.isFixedTime)
    );
    
    const hasComplexConstraints = input.schedulingRules.some(rule => 
      rule.type === 'cognitive' || rule.type === 'distribution' || rule.type === 'priority'
    );
    
    const hasContinuousCourses = input.teachingPlans.some(plan => 
      plan.courseAssignments?.some((assignment: any) => assignment.isContinuous)
    );
    
    return {
      classCount,
      totalCourses,
      timeSlotCount,
      teacherCount,
      roomCount,
      complexity,
      hasFixedTimeCourses,
      hasComplexConstraints,
      hasContinuousCourses,
      dataSize: 'small', // 可以根据实际数据调整
      estimatedSolvingTime: this.estimateSolvingTime(classCount, totalCourses, timeSlotCount)
    };
  }

  /**
   * 选择最佳算法
   * 
   * Args:
   *   input: 排课输入数据
   *   characteristics: 数据特征
   *   options: 排课选项
   * 
   * Returns:
   *   Promise<BaseSchedulingAlgorithm>: 最佳算法
   */
  private async selectBestAlgorithm(
    input: SchedulingInput, 
    characteristics: DataCharacteristics, 
    options?: AlgorithmOptions
  ): Promise<BaseSchedulingAlgorithm> {
    // 获取推荐
    const recommendation = this.getAlgorithmRecommendation(input, options);
    
    // 选择最高分的算法
    const topAlgorithm = recommendation.topRecommendation?.algorithm;
    if (!topAlgorithm) {
      throw new Error('没有可用的算法');
    }
    
    // 检查兼容性
    const compatibility = this.registry.checkCompatibility(topAlgorithm.name, {
      memoryLimit: characteristics.complexity === 'high' ? 4096 : 2048
    });
    
    if (!compatibility.compatible) {
      console.warn(`⚠️ 算法 ${topAlgorithm.name} 兼容性检查失败:`, compatibility.issues);
      
      // 选择下一个兼容的算法
      for (const alternative of recommendation.alternativeRecommendations) {
        const altCompatibility = this.registry.checkCompatibility(alternative.algorithm.name, {
          memoryLimit: characteristics.complexity === 'high' ? 4096 : 2048
        });
        
        if (altCompatibility.compatible) {
          console.log(`✅ 选择备选算法: ${alternative.algorithm.name}`);
          return alternative.algorithm;
        }
      }
      
      throw new Error('没有兼容的算法可用');
    }
    
    return topAlgorithm;
  }

  /**
   * 执行排课
   * 
   * Args:
   *   algorithm: 排课算法
   *   input: 排课输入数据
   *   options: 排课选项
   * 
   * Returns:
   *   Promise<AlgorithmResult>: 排课结果
   */
  private async executeScheduling(
    algorithm: BaseSchedulingAlgorithm, 
    input: SchedulingInput, 
    options?: AlgorithmOptions
  ): Promise<AlgorithmResult> {
    const startTime = Date.now();
    
    try {
      // 执行排课
      const result = await algorithm.schedule(input, options);
      
      // 添加选择器信息
      result.algorithmName = algorithm.name;
      result.algorithmVersion = algorithm.version;
      
      return result;
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // 返回错误结果
      return {
        success: false,
        algorithmName: algorithm.name,
        algorithmVersion: algorithm.version,
        status: 'error',
        assignments: [],
        executionTime: executionTime,
        message: '排课失败',
        error: error instanceof Error ? error.message : '未知错误'
      };
    }
  }

  /**
   * 回退到默认算法
   * 
   * Args:
   *   input: 排课输入数据
   *   options: 排课选项
   *   originalError: 原始错误
   * 
   * Returns:
   *   Promise<AlgorithmResult>: 排课结果
   */
  private async fallbackToDefaultAlgorithm(
    input: SchedulingInput, 
    options?: AlgorithmOptions, 
    originalError?: any
  ): Promise<AlgorithmResult> {
    console.log('🔄 [智能选择器] 回退到默认算法...');
    
    try {
      // 使用K12算法作为默认回退
      const defaultAlgorithm = this.registry.getAlgorithm('K12-Scheduling-Engine');
      if (!defaultAlgorithm) {
        throw new Error('默认算法不可用');
      }
      
      console.log('✅ [智能选择器] 回退到K12算法');
      return await this.executeScheduling(defaultAlgorithm, input, options);
      
    } catch (error) {
      console.error('❌ [智能选择器] 回退算法也失败:', error);
      throw new Error(`所有算法都失败。原始错误: ${originalError?.message || '未知错误'}`);
    }
  }

  /**
   * 计算算法分数
   * 
   * Args:
   *   algorithm: 排课算法
   *   metadata: 算法元数据
   *   input: 排课输入数据
   *   characteristics: 数据特征
   *   options: 排课选项
   * 
   * Returns:
   *   AlgorithmScore: 算法分数
   */
  private calculateAlgorithmScore(
    algorithm: BaseSchedulingAlgorithm,
    metadata: AlgorithmMetadata,
    input: SchedulingInput,
    characteristics: DataCharacteristics,
    options?: AlgorithmOptions
  ): AlgorithmScore {
    let totalScore = 0;
    const scoreBreakdown: ScoreBreakdown = {
      performance: 0,
      capability: 0,
      reliability: 0,
      userPreference: 0,
      resourceEfficiency: 0
    };
    
    // 1. 性能分数 (0-30分)
    const timeEstimate = algorithm.estimateExecutionTime(input);
    if (timeEstimate.recommended) {
      scoreBreakdown.performance = 30;
    } else if (timeEstimate.estimatedTime < characteristics.estimatedSolvingTime * 1.5) {
      scoreBreakdown.performance = 20;
    } else {
      scoreBreakdown.performance = 10;
    }
    
    // 2. 能力匹配分数 (0-25分)
    let capabilityScore = 0;
    if (characteristics.hasFixedTimeCourses && metadata.capabilities.supportsFixedTimeCourses) capabilityScore += 5;
    if (characteristics.hasComplexConstraints && metadata.capabilities.supportsSoftConstraints) capabilityScore += 5;
    if (characteristics.hasContinuousCourses && metadata.capabilities.supportsContinuousCourses) capabilityScore += 5;
    if (characteristics.complexity === 'high' && metadata.capabilities.maxClasses >= characteristics.classCount) capabilityScore += 5;
    if (characteristics.complexity === 'high' && metadata.capabilities.maxCourses >= characteristics.totalCourses) capabilityScore += 5;
    scoreBreakdown.capability = capabilityScore;
    
    // 3. 可靠性分数 (0-20分)
    const status = algorithm.getStatus();
    scoreBreakdown.reliability = Math.round(status.successRate * 20);
    
    // 4. 用户偏好分数 (0-15分)
    let preferenceScore = 0;
    if (this.userPreferences.prioritizeSpeed && timeEstimate.estimatedTime < 10000) preferenceScore += 5;
    if (this.userPreferences.prioritizeQuality && metadata.category === 'optimization') preferenceScore += 5;
    if (this.userPreferences.preferredAlgorithms.includes(metadata.name)) preferenceScore += 5;
    scoreBreakdown.userPreference = preferenceScore;
    
    // 5. 资源效率分数 (0-10分)
    const memoryUsage = process.memoryUsage().heapUsed / 1024 / 1024; // MB
    if (memoryUsage < 512) {
      scoreBreakdown.resourceEfficiency = 10;
    } else if (memoryUsage < 1024) {
      scoreBreakdown.resourceEfficiency = 7;
    } else if (memoryUsage < 2048) {
      scoreBreakdown.resourceEfficiency = 4;
    } else {
      scoreBreakdown.resourceEfficiency = 1;
    }
    
    totalScore = Object.values(scoreBreakdown).reduce((sum, score) => sum + score, 0);
    
    return {
      metadata,
      algorithm,
      score: {
        total: totalScore,
        breakdown: scoreBreakdown
      }
    };
  }

  /**
   * 生成推荐理由
   * 
   * Args:
   *   algorithmScores: 算法分数列表
   *   characteristics: 数据特征
   * 
   * Returns:
   *   string: 推荐理由
   */
  private generateRecommendationReasoning(
    algorithmScores: AlgorithmScore[], 
    characteristics: DataCharacteristics
  ): string {
    if (algorithmScores.length === 0) {
      return '没有可用的算法';
    }
    
    const topAlgorithm = algorithmScores[0];
    const topScore = topAlgorithm.score;
    
    let reasoning = `推荐使用 ${topAlgorithm.metadata.name} 算法，`;
    
    if (topScore.breakdown.performance >= 25) {
      reasoning += '该算法在性能方面表现优秀，';
    }
    
    if (topScore.breakdown.capability >= 20) {
      reasoning += '完全满足当前排课需求，';
    }
    
    if (topScore.breakdown.reliability >= 15) {
      reasoning += '具有很高的成功率，';
    }
    
    if (characteristics.complexity === 'high') {
      reasoning += '适合处理复杂的排课问题。';
    } else {
      reasoning += '适合处理当前规模的排课问题。';
    }
    
    return reasoning;
  }

  /**
   * 生成建议
   * 
   * Args:
   *   algorithmScores: 算法分数列表
   *   characteristics: 数据特征
   * 
   * Returns:
   *   string[]: 建议列表
   */
  private generateSuggestions(algorithmScores: AlgorithmScore[], characteristics: DataCharacteristics): string[] {
    const suggestions: string[] = [];
    
    if (characteristics.complexity === 'high') {
      suggestions.push('数据规模较大，建议使用OR-Tools算法获得最优解');
    }
    
    if (characteristics.hasComplexConstraints) {
      suggestions.push('检测到复杂约束，建议使用支持软约束优化的算法');
    }
    
    if (characteristics.hasFixedTimeCourses) {
      suggestions.push('包含固定时间课程，建议使用支持固定时间的算法');
    }
    
    const topScore = algorithmScores[0]?.score;
    if (topScore && topScore.breakdown.performance < 20) {
      suggestions.push('当前算法性能可能不理想，建议减少数据规模或使用更高效的算法');
    }
    
    return suggestions;
  }

  /**
   * 估算整体性能
   * 
   * Args:
   *   algorithmScores: 算法分数列表
   * 
   * Returns:
   *   EstimatedPerformance: 估算性能
   */
  private estimateOverallPerformance(algorithmScores: AlgorithmScore[]): EstimatedPerformance {
    if (algorithmScores.length === 0) {
      return {
        bestCase: 'unknown',
        worstCase: 'unknown',
        averageCase: 'unknown',
        confidence: 0
      };
    }
    
    const topScore = algorithmScores[0].score.total;
    const avgScore = algorithmScores.reduce((sum, alg) => sum + alg.score.total, 0) / algorithmScores.length;
    
    let bestCase: string;
    if (topScore >= 80) bestCase = 'excellent';
    else if (topScore >= 60) bestCase = 'good';
    else if (topScore >= 40) bestCase = 'fair';
    else bestCase = 'poor';
    
    let averageCase: string;
    if (avgScore >= 70) averageCase = 'excellent';
    else if (avgScore >= 50) averageCase = 'good';
    else if (avgScore >= 30) averageCase = 'fair';
    else averageCase = 'poor';
    
    const confidence = Math.min(topScore / 100, 0.95);
    
    return {
      bestCase,
      worstCase: 'unknown',
      averageCase,
      confidence
    };
  }

  /**
   * 计算复杂度
   * 
   * Args:
   *   classCount: 班级数量
   *   totalCourses: 课程总数
   *   timeSlotCount: 时间段数量
   * 
   * Returns:
   *   'low' | 'medium' | 'high': 复杂度级别
   */
  private calculateComplexity(classCount: number, totalCourses: number, timeSlotCount: number): 'low' | 'medium' | 'high' {
    const complexityScore = classCount * 0.3 + totalCourses * 0.5 + timeSlotCount * 0.2;
    
    if (complexityScore < 100) return 'low';
    if (complexityScore < 300) return 'medium';
    return 'high';
  }

  /**
   * 估算求解时间
   * 
   * Args:
   *   classCount: 班级数量
   *   totalCourses: 课程总数
   *   timeSlotCount: 时间段数量
   * 
   * Returns:
   *   number: 估算时间（毫秒）
   */
  private estimateSolvingTime(classCount: number, totalCourses: number, timeSlotCount: number): number {
    // 简单的线性估算模型
    return classCount * 100 + totalCourses * 50 + timeSlotCount * 20;
  }

  /**
   * 记录性能数据
   * 
   * Args:
   *   algorithmName: 算法名称
   *   result: 排课结果
   */
  private recordPerformance(algorithmName: string, result: AlgorithmResult): void {
    if (!this.performanceHistory.has(algorithmName)) {
      this.performanceHistory.set(algorithmName, []);
    }
    
    const records = this.performanceHistory.get(algorithmName)!;
    const record: PerformanceRecord = {
      timestamp: new Date(),
      executionTime: result.executionTime,
      success: result.success,
      status: result.status,
      objectiveValue: result.objectiveValue,
      assignmentCount: result.assignments.length
    };
    
    records.push(record);
    
    // 只保留最近100条记录
    if (records.length > 100) {
      records.shift();
    }
  }

  /**
   * 生成算法性能报告
   * 
   * Args:
   *   algorithmName: 算法名称
   *   records: 性能记录
   * 
   * Returns:
   *   PerformanceReport: 性能报告
   */
  private generateAlgorithmPerformanceReport(algorithmName: string, records: PerformanceRecord[]): PerformanceReport {
    if (records.length === 0) {
      return {
        algorithmName,
        totalRuns: 0,
        successRate: 0,
        averageExecutionTime: 0,
        bestExecutionTime: 0,
        worstExecutionTime: 0,
        performanceTrend: 'stable',
        recommendations: ['暂无性能数据']
      };
    }
    
    const totalRuns = records.length;
    const successCount = records.filter(r => r.success).length;
    const successRate = successCount / totalRuns;
    
    const executionTimes = records.map(r => r.executionTime);
    const averageExecutionTime = executionTimes.reduce((sum, time) => sum + time, 0) / totalRuns;
    const bestExecutionTime = Math.min(...executionTimes);
    const worstExecutionTime = Math.max(...executionTimes);
    
    // 计算性能趋势
    const recentRecords = records.slice(-10);
    const recentAvg = recentRecords.reduce((sum, r) => sum + r.executionTime, 0) / recentRecords.length;
    let performanceTrend: 'improving' | 'stable' | 'declining';
    
    if (recentAvg < averageExecutionTime * 0.9) {
      performanceTrend = 'improving';
    } else if (recentAvg > averageExecutionTime * 1.1) {
      performanceTrend = 'declining';
    } else {
      performanceTrend = 'stable';
    }
    
    // 生成建议
    const recommendations: string[] = [];
    if (successRate < 0.8) {
      recommendations.push('成功率较低，建议检查输入数据质量');
    }
    if (averageExecutionTime > 30000) {
      recommendations.push('执行时间较长，建议减少数据规模');
    }
    if (performanceTrend === 'declining') {
      recommendations.push('性能呈下降趋势，建议检查系统资源');
    }
    
    return {
      algorithmName,
      totalRuns,
      successRate,
      averageExecutionTime,
      bestExecutionTime,
      worstExecutionTime,
      performanceTrend,
      recommendations
    };
  }

  /**
   * 生成整体性能报告
   * 
   * Returns:
   *   PerformanceReport: 性能报告
   */
  private generateOverallPerformanceReport(): PerformanceReport {
    const allRecords: PerformanceRecord[] = [];
    for (const records of this.performanceHistory.values()) {
      allRecords.push(...records);
    }
    
    return this.generateAlgorithmPerformanceReport('Overall', allRecords);
  }

  /**
   * 获取默认用户偏好
   * 
   * Returns:
   *   UserPreferences: 默认用户偏好
   */
  private getDefaultPreferences(): UserPreferences {
    return {
      prioritizeSpeed: false,
      prioritizeQuality: true,
      preferredAlgorithms: [],
      maxExecutionTime: 60000, // 60秒
      enableAutoFallback: true,
      performanceThreshold: 0.7
    };
  }
}

/**
 * 数据特征
 */
export interface DataCharacteristics {
  classCount: number;
  totalCourses: number;
  timeSlotCount: number;
  teacherCount: number;
  roomCount: number;
  complexity: 'low' | 'medium' | 'high';
  hasFixedTimeCourses: boolean;
  hasComplexConstraints: boolean;
  hasContinuousCourses: boolean;
  dataSize: 'small' | 'medium' | 'large';
  estimatedSolvingTime: number;
}

/**
 * 用户偏好
 */
export interface UserPreferences {
  prioritizeSpeed: boolean;
  prioritizeQuality: boolean;
  preferredAlgorithms: string[];
  maxExecutionTime: number;
  enableAutoFallback: boolean;
  performanceThreshold: number;
}

/**
 * 算法分数
 */
export interface AlgorithmScore {
  metadata: AlgorithmMetadata;
  algorithm: BaseSchedulingAlgorithm;
  score: {
    total: number;
    breakdown: ScoreBreakdown;
  };
}

/**
 * 分数分解
 */
export interface ScoreBreakdown {
  performance: number;      // 0-30分
  capability: number;       // 0-25分
  reliability: number;      // 0-20分
  userPreference: number;   // 0-15分
  resourceEfficiency: number; // 0-10分
}

/**
 * 算法推荐
 */
export interface AlgorithmRecommendation {
  inputCharacteristics: DataCharacteristics;
  algorithmScores: AlgorithmScore[];
  topRecommendation: AlgorithmScore;
  alternativeRecommendations: AlgorithmScore[];
  reasoning: string;
  suggestions: string[];
  estimatedPerformance: EstimatedPerformance;
}

/**
 * 估算性能
 */
export interface EstimatedPerformance {
  bestCase: string;
  worstCase: string;
  averageCase: string;
  confidence: number;
}

/**
 * 性能记录
 */
export interface PerformanceRecord {
  timestamp: Date;
  executionTime: number;
  success: boolean;
  status: string;
  objectiveValue?: number;
  assignmentCount: number;
}

/**
 * 性能报告
 */
export interface PerformanceReport {
  algorithmName: string;
  totalRuns: number;
  successRate: number;
  averageExecutionTime: number;
  bestExecutionTime: number;
  worstExecutionTime: number;
  performanceTrend: 'improving' | 'stable' | 'declining';
  recommendations: string[];
}
