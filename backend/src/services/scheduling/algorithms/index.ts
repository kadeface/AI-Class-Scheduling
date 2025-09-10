/**
 * 算法模块索引文件
 * 
 * 导出所有排课算法相关的类和接口
 */

// 基础算法接口
export { 
  BaseSchedulingAlgorithm,
  AlgorithmCapabilities,
  SchedulingInput,
  AlgorithmOptions,
  AlgorithmResult,
  ValidationResult,
  TimeEstimate,
  AlgorithmStatus,
  CourseAssignment,
  PerformanceMetrics,
  ConstraintViolation
} from './base-algorithm';

// 具体算法实现
export { K12Algorithm } from './k12-algorithm';
export { ORToolsAlgorithm } from './ortools-algorithm';

// 算法注册表
export {
  AlgorithmRegistry,
  AlgorithmMetadata,
  Dependency,
  Requirement,
  SystemRequirements,
  AlgorithmStatusSummary,
  CompatibilityResult
} from '../algorithm-registry';

// 智能算法选择器
export {
  AlgorithmSelector,
  DataCharacteristics,
  UserPreferences,
  AlgorithmScore,
  ScoreBreakdown,
  AlgorithmRecommendation,
  EstimatedPerformance,
  PerformanceRecord,
  PerformanceReport
} from '../algorithm-selector';
