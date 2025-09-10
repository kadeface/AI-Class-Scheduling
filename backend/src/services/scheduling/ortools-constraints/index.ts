/**
 * OR-Tools约束模型索引文件
 * 
 * 导出所有约束类，方便统一导入和使用
 */

import { CognitiveConstraints } from './cognitive-constraints';
import { DistributionConstraints } from './distribution-constraints';
import { PriorityConstraints } from './priority-constraints';

export { CognitiveConstraints, DistributionConstraints, PriorityConstraints };

// 约束类型定义
export interface ConstraintModel {
  cognitive: CognitiveConstraints;
  distribution: DistributionConstraints;
  priority: PriorityConstraints;
}

// 约束权重配置
export interface ConstraintWeights {
  cognitive: number;      // 科学用脑约束权重
  distribution: number;   // 分散度约束权重
  priority: number;       // 优先级约束权重
}

// 默认约束权重
export const DEFAULT_CONSTRAINT_WEIGHTS: ConstraintWeights = {
  cognitive: 0.25,        // 25% - 科学用脑
  distribution: 0.20,     // 20% - 分散度
  priority: 0.55          // 55% - 优先级（包含科目时间约束）
};
