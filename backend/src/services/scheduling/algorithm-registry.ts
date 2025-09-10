import { BaseSchedulingAlgorithm, AlgorithmCapabilities } from './algorithms/base-algorithm';
import { K12Algorithm } from './algorithms/k12-algorithm';
import { ORToolsAlgorithm } from './algorithms/ortools-algorithm';

/**
 * 算法注册表
 * 
 * 管理所有可用的排课算法，支持动态注册和查询
 * 提供算法发现、状态监控和性能统计功能
 */
export class AlgorithmRegistry {
  private algorithms: Map<string, BaseSchedulingAlgorithm> = new Map();
  private algorithmMetadata: Map<string, AlgorithmMetadata> = new Map();
  
  constructor() {
    this.registerDefaultAlgorithms();
  }

  /**
   * 注册算法
   * 
   * Args:
   *   algorithm: 排课算法实例
   *   metadata: 算法元数据
   * 
   * Returns:
   *   boolean: 是否注册成功
   */
  registerAlgorithm(algorithm: BaseSchedulingAlgorithm, metadata?: Partial<AlgorithmMetadata>): boolean {
    try {
      const name = algorithm.name;
      
      if (this.algorithms.has(name)) {
        console.warn(`⚠️ 算法 ${name} 已存在，将被覆盖`);
      }
      
      // 注册算法实例
      this.algorithms.set(name, algorithm);
      
      // 注册元数据
      const fullMetadata: AlgorithmMetadata = {
        name: algorithm.name,
        version: algorithm.version,
        description: algorithm.description,
        capabilities: algorithm.capabilities,
        category: metadata?.category || 'general',
        tags: metadata?.tags || [],
        author: metadata?.author || 'Unknown',
        license: metadata?.license || 'Unknown',
        documentation: metadata?.documentation || '',
        examples: metadata?.examples || [],
        dependencies: metadata?.dependencies || [],
        requirements: metadata?.requirements || [],
        lastUpdated: new Date(),
        isExperimental: metadata?.isExperimental || false,
        isDeprecated: metadata?.isDeprecated || false,
        ...metadata
      };
      
      this.algorithmMetadata.set(name, fullMetadata);
      
      console.log(`✅ 算法 ${name} 注册成功`);
      return true;
      
    } catch (error) {
      console.error(`❌ 算法注册失败:`, error);
      return false;
    }
  }

  /**
   * 注销算法
   * 
   * Args:
   *   name: 算法名称
   * 
   * Returns:
   *   boolean: 是否注销成功
   */
  unregisterAlgorithm(name: string): boolean {
    try {
      const algorithm = this.algorithms.get(name);
      if (!algorithm) {
        console.warn(`⚠️ 算法 ${name} 不存在`);
        return false;
      }
      
      // 清理算法资源
      algorithm.cleanup();
      
      // 从注册表中移除
      this.algorithms.delete(name);
      this.algorithmMetadata.delete(name);
      
      console.log(`✅ 算法 ${name} 注销成功`);
      return true;
      
    } catch (error) {
      console.error(`❌ 算法注销失败:`, error);
      return false;
    }
  }

  /**
   * 获取算法实例
   * 
   * Args:
   *   name: 算法名称
   * 
   * Returns:
   *   BaseSchedulingAlgorithm | undefined: 算法实例
   */
  getAlgorithm(name: string): BaseSchedulingAlgorithm | undefined {
    return this.algorithms.get(name);
  }

  /**
   * 获取算法元数据
   * 
   * Args:
   *   name: 算法名称
   * 
   * Returns:
   *   AlgorithmMetadata | undefined: 算法元数据
   */
  getAlgorithmMetadata(name: string): AlgorithmMetadata | undefined {
    return this.algorithmMetadata.get(name);
  }

  /**
   * 获取所有算法名称
   * 
   * Returns:
   *   string[]: 算法名称列表
   */
  getAllAlgorithmNames(): string[] {
    return Array.from(this.algorithms.keys());
  }

  /**
   * 获取所有算法元数据
   * 
   * Returns:
   *   AlgorithmMetadata[]: 算法元数据列表
   */
  getAllAlgorithmMetadata(): AlgorithmMetadata[] {
    return Array.from(this.algorithmMetadata.values());
  }

  /**
   * 根据标签查找算法
   * 
   * Args:
   *   tag: 标签
   * 
   * Returns:
   *   AlgorithmMetadata[]: 匹配的算法元数据
   */
  findAlgorithmsByTag(tag: string): AlgorithmMetadata[] {
    return Array.from(this.algorithmMetadata.values()).filter(metadata =>
      metadata.tags.includes(tag)
    );
  }

  /**
   * 根据类别查找算法
   * 
   * Args:
   *   category: 类别
   * 
   * Returns:
   *   AlgorithmMetadata[]: 匹配的算法元数据
   */
  findAlgorithmsByCategory(category: string): AlgorithmMetadata[] {
    return Array.from(this.algorithmMetadata.values()).filter(metadata =>
      metadata.category === category
    );
  }

  /**
   * 根据能力查找算法
   * 
   * Args:
   *   capability: 能力名称
   *   value: 能力值
   * 
   * Returns:
   *   AlgorithmMetadata[]: 匹配的算法元数据
   */
  findAlgorithmsByCapability<K extends keyof AlgorithmCapabilities>(
    capability: K,
    value: AlgorithmCapabilities[K]
  ): AlgorithmMetadata[] {
    return Array.from(this.algorithmMetadata.values()).filter(metadata =>
      metadata.capabilities[capability] === value
    );
  }

  /**
   * 获取算法状态摘要
   * 
   * Returns:
   *   AlgorithmStatusSummary: 算法状态摘要
   */
  getAlgorithmStatusSummary(): AlgorithmStatusSummary {
    const algorithms = Array.from(this.algorithms.values());
    const totalAlgorithms = algorithms.length;
    const availableAlgorithms = algorithms.filter(alg => alg.getStatus().isAvailable).length;
    const runningAlgorithms = algorithms.filter(alg => alg.getStatus().isRunning).length;
    
    const totalRunCount = algorithms.reduce((total, alg) => {
      return total + alg.getStatus().runCount;
    }, 0);
    
    const averageSuccessRate = algorithms.reduce((total, alg) => {
      return total + alg.getStatus().successRate;
    }, 0) / totalAlgorithms;
    
    const averageExecutionTime = algorithms.reduce((total, alg) => {
      return total + alg.getStatus().averageExecutionTime;
    }, 0) / totalAlgorithms;
    
    return {
      totalAlgorithms,
      availableAlgorithms,
      runningAlgorithms,
      totalRunCount,
      averageSuccessRate,
      averageExecutionTime,
      lastUpdated: new Date()
    };
  }

  /**
   * 预热所有算法
   * 提高首次执行性能
   */
  async warmupAllAlgorithms(): Promise<void> {
    console.log('🔥 开始预热所有算法...');
    
    const algorithms = Array.from(this.algorithms.values());
    const warmupPromises = algorithms.map(async (algorithm) => {
      try {
        await algorithm.warmup();
      } catch (error) {
        console.warn(`⚠️ 算法 ${algorithm.name} 预热失败:`, error);
      }
    });
    
    await Promise.allSettled(warmupPromises);
    console.log('✅ 所有算法预热完成');
  }

  /**
   * 清理所有算法资源
   */
  async cleanupAllAlgorithms(): Promise<void> {
    console.log('🧹 开始清理所有算法资源...');
    
    const algorithms = Array.from(this.algorithms.values());
    const cleanupPromises = algorithms.map(async (algorithm) => {
      try {
        await algorithm.cleanup();
      } catch (error) {
        console.warn(`⚠️ 算法 ${algorithm.name} 资源清理失败:`, error);
      }
    });
    
    await Promise.allSettled(cleanupPromises);
    console.log('✅ 所有算法资源清理完成');
  }

  /**
   * 验证算法兼容性
   * 
   * Args:
   *   algorithmName: 算法名称
   *   requirements: 系统要求
   * 
   * Returns:
   *   CompatibilityResult: 兼容性检查结果
   */
  checkCompatibility(algorithmName: string, requirements: SystemRequirements): CompatibilityResult {
    const algorithm = this.algorithms.get(algorithmName);
    if (!algorithm) {
      return {
        compatible: false,
        issues: [`算法 ${algorithmName} 不存在`],
        suggestions: []
      };
    }
    
    const issues: string[] = [];
    const suggestions: string[] = [];
    
    // 检查依赖
    const metadata = this.algorithmMetadata.get(algorithmName);
    if (metadata?.dependencies) {
      for (const dependency of metadata.dependencies) {
        if (!this.checkDependency(dependency)) {
          issues.push(`缺少依赖: ${dependency.name} ${dependency.version}`);
          suggestions.push(`请安装 ${dependency.name} ${dependency.version} 或更高版本`);
        }
      }
    }
    
    // 检查系统要求
    if (requirements.nodeVersion) {
      const currentVersion = process.version;
      if (!this.compareVersions(currentVersion, requirements.nodeVersion)) {
        issues.push(`Node.js版本不满足要求: 当前 ${currentVersion}，需要 ${requirements.nodeVersion} 或更高版本`);
        suggestions.push('请升级Node.js到指定版本');
      }
    }
    
    if (requirements.memoryLimit && requirements.memoryLimit > this.getAvailableMemory()) {
      issues.push(`内存不足: 需要 ${requirements.memoryLimit}MB，可用 ${this.getAvailableMemory()}MB`);
      suggestions.push('请增加系统内存或减少数据规模');
    }
    
    const compatible = issues.length === 0;
    
    return {
      compatible,
      issues,
      suggestions
    };
  }

  /**
   * 注册默认算法
   */
  private registerDefaultAlgorithms(): void {
    try {
      // 注册K12算法
      const k12Algorithm = new K12Algorithm();
      this.registerAlgorithm(k12Algorithm, {
        category: 'traditional',
        tags: ['k12', 'education', 'staged', 'cognitive'],
        author: 'AI-Class-Scheduling Team',
        license: 'MIT',
        documentation: '基于分阶段排课策略和科学用脑理论的K12排课引擎',
        examples: ['小规模排课', '快速排课', '教育场景'],
        dependencies: [],
        requirements: [],
        isExperimental: false,
        isDeprecated: false
      });
      
      // 注册OR-Tools算法
      const ortoolsAlgorithm = new ORToolsAlgorithm();
      this.registerAlgorithm(ortoolsAlgorithm, {
        category: 'optimization',
        tags: ['google', 'or-tools', 'constraint-programming', 'optimization'],
        author: 'Google',
        license: 'Apache 2.0',
        documentation: 'Google OR-Tools约束编程求解器，提供高性能数学优化能力',
        examples: ['大规模排课', '复杂约束', '最优解'],
        dependencies: [
          { name: 'google-or-tools', version: '^9.0.0' }
        ],
        requirements: [
          { type: 'nodeVersion', value: '^16.0.0' },
          { type: 'memoryLimit', value: 2048 } // 2GB
        ],
        isExperimental: false,
        isDeprecated: false
      });
      
      console.log('✅ 默认算法注册完成');
      
    } catch (error) {
      console.error('❌ 默认算法注册失败:', error);
    }
  }

  /**
   * 检查依赖是否满足
   * 
   * Args:
   *   dependency: 依赖信息
   * 
   * Returns:
   *   boolean: 是否满足
   */
  private checkDependency(dependency: Dependency): boolean {
    try {
      // 这里可以集成真实的包管理器检查
      // 目前返回true，假设依赖已安装
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * 比较版本号
   * 
   * Args:
   *   current: 当前版本
   *   required: 要求版本
   * 
   * Returns:
   *   boolean: 是否满足要求
   */
  private compareVersions(current: string, required: string): boolean {
    // 简单的版本比较，实际项目中可以使用semver库
    const currentVersion = current.replace('v', '');
    return currentVersion >= required;
  }

  /**
   * 获取可用内存（MB）
   * 
   * Returns:
   *   number: 可用内存（MB）
   */
  private getAvailableMemory(): number {
    const memUsage = process.memoryUsage();
    return Math.round(memUsage.heapTotal / 1024 / 1024);
  }
}

/**
 * 算法元数据
 */
export interface AlgorithmMetadata {
  name: string;
  version: string;
  description: string;
  capabilities: AlgorithmCapabilities;
  category: string;
  tags: string[];
  author: string;
  license: string;
  documentation: string;
  examples: string[];
  dependencies: Dependency[];
  requirements: Requirement[];
  lastUpdated: Date;
  isExperimental: boolean;
  isDeprecated: boolean;
}

/**
 * 依赖信息
 */
export interface Dependency {
  name: string;
  version: string;
}

/**
 * 系统要求
 */
export interface Requirement {
  type: 'nodeVersion' | 'memoryLimit' | 'cpuCores' | 'diskSpace';
  value: string | number;
}

/**
 * 系统要求
 */
export interface SystemRequirements {
  nodeVersion?: string;
  memoryLimit?: number; // MB
  cpuCores?: number;
  diskSpace?: number; // MB
}

/**
 * 算法状态摘要
 */
export interface AlgorithmStatusSummary {
  totalAlgorithms: number;
  availableAlgorithms: number;
  runningAlgorithms: number;
  totalRunCount: number;
  averageSuccessRate: number;
  averageExecutionTime: number;
  lastUpdated: Date;
}

/**
 * 兼容性检查结果
 */
export interface CompatibilityResult {
  compatible: boolean;
  issues: string[];
  suggestions: string[];
}
