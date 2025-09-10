/**
 * 排课算法基类
 * 
 * 定义所有排课算法必须实现的统一接口
 * 支持算法注册、性能评估和智能选择
 */
export abstract class BaseSchedulingAlgorithm {
  public readonly name: string;
  public readonly version: string;
  public readonly description: string;
  public readonly capabilities: AlgorithmCapabilities;
  
  constructor(
    name: string,
    version: string,
    description: string,
    capabilities: AlgorithmCapabilities
  ) {
    this.name = name;
    this.version = version;
    this.description = description;
    this.capabilities = capabilities;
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
  abstract schedule(input: SchedulingInput, options?: AlgorithmOptions): Promise<AlgorithmResult>;

  /**
   * 验证输入数据是否适合该算法
   * 
   * Args:
   *   input: 排课输入数据
   * 
   * Returns:
   *   ValidationResult: 验证结果
   */
  abstract validateInput(input: SchedulingInput): ValidationResult;

  /**
   * 估算算法执行时间
   * 
   * Args:
   *   input: 排课输入数据
   * 
   * Returns:
   *   TimeEstimate: 时间估算
   */
  abstract estimateExecutionTime(input: SchedulingInput): TimeEstimate;

  /**
   * 获取算法状态
   * 
   * Returns:
   *   AlgorithmStatus: 算法状态
   */
  abstract getStatus(): AlgorithmStatus;

  /**
   * 预热算法（可选）
   * 用于初始化算法，提高首次执行性能
   */
  async warmup(): Promise<void> {
    // 默认实现为空，子类可以重写
  }

  /**
   * 清理算法资源（可选）
   * 用于释放算法占用的资源
   */
  async cleanup(): Promise<void> {
    // 默认实现为空，子类可以重写
  }
}

/**
 * 算法能力描述
 */
export interface AlgorithmCapabilities {
  /** 支持的最大班级数量 */
  maxClasses: number;
  /** 支持的最大课程数量 */
  maxCourses: number;
  /** 支持的最大时间段数量 */
  maxTimeSlots: number;
  /** 支持的最大教师数量 */
  maxTeachers: number;
  /** 支持的最大教室数量 */
  maxRooms: number;
  /** 是否支持固定时间课程 */
  supportsFixedTimeCourses: boolean;
  /** 是否支持科目时间约束 */
  supportsSubjectTimeConstraints: boolean;
  /** 是否支持科学用脑约束 */
  supportsCognitiveConstraints: boolean;
  /** 是否支持优先级权重 */
  supportsPriorityWeights: boolean;
  /** 是否支持连堂课 */
  supportsContinuousCourses: boolean;
  /** 是否支持软约束优化 */
  supportsSoftConstraints: boolean;
  /** 是否支持并行求解 */
  supportsParallelSolving: boolean;
  /** 是否支持增量求解 */
  supportsIncrementalSolving: boolean;
}

/**
 * 排课输入数据
 */
export interface SchedulingInput {
  teachingPlans: any[];
  schedulingRules: any[];
  timeSlots: any[];
  rooms: any[];
  academicYear: string;
  semester: string;
  additionalData?: any;
}

/**
 * 算法选项
 */
export interface AlgorithmOptions {
  /** 最大执行时间（秒） */
  maxExecutionTime?: number;
  /** 是否启用详细日志 */
  enableVerboseLogging?: boolean;
  /** 是否启用性能监控 */
  enablePerformanceMonitoring?: boolean;
  /** 算法特定参数 */
  algorithmSpecificParams?: Record<string, any>;
  /** 约束权重配置 */
  constraintWeights?: {
    cognitive: number;
    distribution: number;
    priority: number;
  };
}

/**
 * 排课结果
 */
export interface AlgorithmResult {
  /** 是否成功 */
  success: boolean;
  /** 算法名称 */
  algorithmName: string;
  /** 算法版本 */
  algorithmVersion: string;
  /** 执行状态 */
  status: 'optimal' | 'feasible' | 'infeasible' | 'timeout' | 'error';
  /** 课程分配结果 */
  assignments: CourseAssignment[];
  /** 目标函数值 */
  objectiveValue?: number;
  /** 执行时间（毫秒） */
  executionTime: number;
  /** 消息 */
  message: string;
  /** 错误信息（如果有） */
  error?: string;
  /** 性能指标 */
  performanceMetrics?: PerformanceMetrics;
  /** 约束违反情况 */
  constraintViolations?: ConstraintViolation[];
  /** 建议 */
  suggestions?: string[];
}

/**
 * 课程分配
 */
export interface CourseAssignment {
  courseId: string;
  classId: string;
  teacherId: string;
  roomId: string;
  dayOfWeek: number;
  period: number;
  isFixed: boolean;
  score?: number;
}

/**
 * 性能指标
 */
export interface PerformanceMetrics {
  /** 内存使用量（MB） */
  memoryUsage: number;
  /** CPU使用率（%） */
  cpuUsage: number;
  /** 求解迭代次数 */
  iterations: number;
  /** 约束传播次数 */
  constraintPropagations: number;
  /** 回溯次数 */
  backtracks: number;
  /** 分支因子 */
  branchingFactor: number;
}

/**
 * 约束违反
 */
export interface ConstraintViolation {
  /** 违反类型 */
  type: 'hard' | 'soft';
  /** 违反描述 */
  description: string;
  /** 严重程度 */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** 相关课程 */
  relatedCourses: string[];
  /** 相关时间段 */
  relatedTimeSlots: string[];
  /** 建议修复方案 */
  suggestedFix?: string;
}

/**
 * 验证结果
 */
export interface ValidationResult {
  /** 是否有效 */
  isValid: boolean;
  /** 验证消息 */
  messages: string[];
  /** 警告信息 */
  warnings: string[];
  /** 错误信息 */
  errors: string[];
  /** 建议 */
  suggestions: string[];
}

/**
 * 时间估算
 */
export interface TimeEstimate {
  /** 预估执行时间（毫秒） */
  estimatedTime: number;
  /** 置信度（0-1） */
  confidence: number;
  /** 影响因素 */
  factors: string[];
  /** 是否建议使用该算法 */
  recommended: boolean;
}

/**
 * 算法状态
 */
export interface AlgorithmStatus {
  /** 是否可用 */
  isAvailable: boolean;
  /** 是否正在运行 */
  isRunning: boolean;
  /** 最后运行时间 */
  lastRunTime?: Date;
  /** 运行次数 */
  runCount: number;
  /** 平均执行时间 */
  averageExecutionTime: number;
  /** 成功率 */
  successRate: number;
  /** 错误信息 */
  lastError?: string;
}
