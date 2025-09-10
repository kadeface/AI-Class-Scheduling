/**
 * 算法选择器使用示例
 * 
 * 展示如何使用智能算法选择器进行排课
 * 包含各种使用场景和最佳实践
 */

import { AlgorithmSelector } from './algorithm-selector';
import { SchedulingInput, AlgorithmOptions } from './algorithms/base-algorithm';

/**
 * 算法选择器使用示例类
 */
export class AlgorithmSelectorExample {
  private selector: AlgorithmSelector;

  constructor() {
    this.selector = new AlgorithmSelector();
  }

  /**
   * 示例1：智能排课（自动选择最佳算法）
   */
  async example1_SmartScheduling(): Promise<void> {
    console.log('\n🎯 示例1：智能排课（自动选择最佳算法）');
    console.log('==========================================');

    try {
      // 准备输入数据
      const input: SchedulingInput = {
        teachingPlans: [
          {
            classId: 'class1',
            courseAssignments: [
              { courseId: 'math1', teacherId: 'teacher1', isFixedTime: false },
              { courseId: 'chinese1', teacherId: 'teacher2', isFixedTime: false }
            ]
          }
        ],
        schedulingRules: [
          { type: 'cognitive', weight: 0.3 },
          { type: 'distribution', weight: 0.2 }
        ],
        timeSlots: [
          { dayOfWeek: 1, period: 1, startTime: '08:00', endTime: '08:45' },
          { dayOfWeek: 1, period: 2, startTime: '08:55', endTime: '09:40' }
        ],
        rooms: [
          { _id: 'room1', name: '教室1', capacity: 40 },
          { _id: 'room2', name: '教室2', capacity: 40 }
        ],
        academicYear: '2025-2026',
        semester: '1'
      };

      // 执行智能排课
      const result = await this.selector.schedule(input);
      
      console.log('✅ 智能排课完成！');
      console.log(`算法: ${result.algorithmName} v${result.algorithmVersion}`);
      console.log(`状态: ${result.status}`);
      console.log(`执行时间: ${result.executionTime}ms`);
      console.log(`课程分配数量: ${result.assignments.length}`);
      
    } catch (error) {
      console.error('❌ 智能排课失败:', error);
    }
  }

  /**
   * 示例2：手动选择算法排课
   */
  async example2_ManualAlgorithmSelection(): Promise<void> {
    console.log('\n🎯 示例2：手动选择算法排课');
    console.log('================================');

    try {
      // 准备输入数据
      const input: SchedulingInput = {
        teachingPlans: [
          {
            classId: 'class1',
            courseAssignments: [
              { courseId: 'math1', teacherId: 'teacher1', isFixedTime: false },
              { courseId: 'chinese1', teacherId: 'teacher2', isFixedTime: false }
            ]
          }
        ],
        schedulingRules: [],
        timeSlots: [
          { dayOfWeek: 1, period: 1, startTime: '08:00', endTime: '08:45' },
          { dayOfWeek: 1, period: 2, startTime: '08:55', endTime: '09:40' }
        ],
        rooms: [
          { _id: 'room1', name: '教室1', capacity: 40 }
        ],
        academicYear: '2025-2026',
        semester: '1'
      };

      // 使用K12算法排课
      console.log('使用K12算法排课...');
      const k12Result = await this.selector.scheduleWithAlgorithm('K12-Scheduling-Engine', input);
      console.log(`K12算法结果: ${k12Result.success ? '成功' : '失败'}, 时间: ${k12Result.executionTime}ms`);

      // 使用OR-Tools算法排课
      console.log('使用OR-Tools算法排课...');
      const ortoolsResult = await this.selector.scheduleWithAlgorithm('Google-OR-Tools', input);
      console.log(`OR-Tools算法结果: ${ortoolsResult.success ? '成功' : '失败'}, 时间: ${ortoolsResult.executionTime}ms`);

    } catch (error) {
      console.error('❌ 手动选择算法排课失败:', error);
    }
  }

  /**
   * 示例3：获取算法推荐
   */
  async example3_GetAlgorithmRecommendation(): Promise<void> {
    console.log('\n🎯 示例3：获取算法推荐');
    console.log('========================');

    try {
      // 准备输入数据
      const input: SchedulingInput = {
        teachingPlans: [
          {
            classId: 'class1',
            courseAssignments: [
              { courseId: 'math1', teacherId: 'teacher1', isFixedTime: false },
              { courseId: 'chinese1', teacherId: 'teacher2', isFixedTime: false }
            ]
          }
        ],
        schedulingRules: [],
        timeSlots: [
          { dayOfWeek: 1, period: 1, startTime: '08:00', endTime: '08:45' }
        ],
        rooms: [
          { _id: 'room1', name: '教室1', capacity: 40 }
        ],
        academicYear: '2025-2026',
        semester: '1'
      };

      // 获取算法推荐
      const recommendation = this.selector.getAlgorithmRecommendation(input);
      
      console.log('✅ 算法推荐生成完成！');
      console.log(`数据特征: ${recommendation.inputCharacteristics.classCount} 个班级, ${recommendation.inputCharacteristics.totalCourses} 门课程`);
      console.log(`复杂度: ${recommendation.inputCharacteristics.complexity}`);
      console.log(`\n🏆 最佳推荐: ${recommendation.topRecommendation.metadata.name}`);
      console.log(`推荐理由: ${recommendation.reasoning}`);
      
      console.log('\n📊 算法评分详情:');
      recommendation.algorithmScores.forEach((score, index) => {
        console.log(`${index + 1}. ${score.metadata.name}: ${score.score.total}分`);
        console.log(`   性能: ${score.score.breakdown.performance}/30, 能力: ${score.score.breakdown.capability}/25, 可靠性: ${score.score.breakdown.reliability}/20`);
      });
      
      console.log('\n💡 建议:');
      recommendation.suggestions.forEach((suggestion, index) => {
        console.log(`${index + 1}. ${suggestion}`);
      });

    } catch (error) {
      console.error('❌ 获取算法推荐失败:', error);
    }
  }

  /**
   * 示例4：性能监控和报告
   */
  async example4_PerformanceMonitoring(): Promise<void> {
    console.log('\n🎯 示例4：性能监控和报告');
    console.log('==========================');

    try {
      // 先执行几次排课来收集性能数据
      const input: SchedulingInput = {
        teachingPlans: [
          {
            classId: 'class1',
            courseAssignments: [
              { courseId: 'math1', teacherId: 'teacher1', isFixedTime: false }
            ]
          }
        ],
        schedulingRules: [],
        timeSlots: [
          { dayOfWeek: 1, period: 1, startTime: '08:00', endTime: '08:45' }
        ],
        rooms: [
          { _id: 'room1', name: '教室1', capacity: 40 }
        ],
        academicYear: '2025-2026',
        semester: '1'
      };

      // 执行几次排课
      for (let i = 0; i < 3; i++) {
        await this.selector.schedule(input);
      }

      // 获取性能报告
      console.log('📊 整体性能报告:');
      const overallReport = this.selector.getPerformanceReport();
      console.log(`总运行次数: ${overallReport.totalRuns}`);
      console.log(`平均成功率: ${(overallReport.successRate * 100).toFixed(1)}%`);
      console.log(`平均执行时间: ${overallReport.averageExecutionTime.toFixed(0)}ms`);
      console.log(`性能趋势: ${overallReport.performanceTrend}`);

      console.log('\n📊 K12算法性能报告:');
      const k12Report = this.selector.getPerformanceReport('K12-Scheduling-Engine');
      console.log(`运行次数: ${k12Report.totalRuns}`);
      console.log(`成功率: ${(k12Report.successRate * 100).toFixed(1)}%`);
      console.log(`平均执行时间: ${k12Report.averageExecutionTime.toFixed(0)}ms`);

      console.log('\n📊 OR-Tools算法性能报告:');
      const ortoolsReport = this.selector.getPerformanceReport('Google-OR-Tools');
      console.log(`运行次数: ${ortoolsReport.totalRuns}`);
      console.log(`成功率: ${(ortoolsReport.successRate * 100).toFixed(1)}%`);
      console.log(`平均执行时间: ${ortoolsReport.averageExecutionTime.toFixed(0)}ms`);

    } catch (error) {
      console.error('❌ 性能监控失败:', error);
    }
  }

  /**
   * 示例5：用户偏好配置
   */
  async example5_UserPreferences(): Promise<void> {
    console.log('\n🎯 示例5：用户偏好配置');
    console.log('========================');

    try {
      // 获取当前用户偏好
      const currentPreferences = this.selector.getUserPreferences();
      console.log('当前用户偏好:');
      console.log(`优先速度: ${currentPreferences.prioritizeSpeed ? '是' : '否'}`);
      console.log(`优先质量: ${currentPreferences.prioritizeQuality ? '是' : '否'}`);
      console.log(`最大执行时间: ${currentPreferences.maxExecutionTime}ms`);
      console.log(`启用自动回退: ${currentPreferences.enableAutoFallback ? '是' : '否'}`);

      // 更新用户偏好
      this.selector.updateUserPreferences({
        prioritizeSpeed: true,
        prioritizeQuality: false,
        maxExecutionTime: 30000, // 30秒
        preferredAlgorithms: ['K12-Scheduling-Engine']
      });

      console.log('\n✅ 用户偏好更新完成！');

      // 验证更新后的偏好
      const updatedPreferences = this.selector.getUserPreferences();
      console.log('\n更新后的用户偏好:');
      console.log(`优先速度: ${updatedPreferences.prioritizeSpeed ? '是' : '否'}`);
      console.log(`优先质量: ${updatedPreferences.prioritizeQuality ? '是' : '否'}`);
      console.log(`最大执行时间: ${updatedPreferences.maxExecutionTime}ms`);
      console.log(`首选算法: ${updatedPreferences.preferredAlgorithms.join(', ')}`);

    } catch (error) {
      console.error('❌ 用户偏好配置失败:', error);
    }
  }

  /**
   * 示例6：大规模数据排课
   */
  async example6_LargeScaleScheduling(): Promise<void> {
    console.log('\n🎯 示例6：大规模数据排课');
    console.log('==========================');

    try {
      // 创建大规模测试数据
      const largeInput: SchedulingInput = {
        teachingPlans: Array.from({ length: 50 }, (_, i) => ({
          classId: `class${i + 1}`,
          courseAssignments: Array.from({ length: 20 }, (_, j) => ({
            courseId: `course${i + 1}_${j + 1}`,
            teacherId: `teacher${(i + j) % 30 + 1}`,
            isFixedTime: false
          }))
        })),
        schedulingRules: [
          { type: 'cognitive', weight: 0.3 },
          { type: 'distribution', weight: 0.2 },
          { type: 'priority', weight: 0.5 }
        ],
        timeSlots: Array.from({ length: 40 }, (_, i) => ({
          dayOfWeek: Math.floor(i / 8) + 1,
          period: (i % 8) + 1,
          startTime: '08:00',
          endTime: '08:45'
        })),
        rooms: Array.from({ length: 60 }, (_, i) => ({
          _id: `room${i + 1}`,
          name: `教室${i + 1}`,
          capacity: 40
        })),
        academicYear: '2025-2026',
        semester: '1'
      };

      console.log(`大规模数据: ${largeInput.teachingPlans.length} 个班级, ${largeInput.teachingPlans.reduce((sum: number, plan: any) => sum + plan.courseAssignments.length, 0)} 门课程`);

      // 获取算法推荐
      const recommendation = this.selector.getAlgorithmRecommendation(largeInput);
      console.log(`\n🏆 推荐算法: ${recommendation.topRecommendation.metadata.name}`);
      console.log(`推荐理由: ${recommendation.reasoning}`);

      // 执行排课
      const result = await this.selector.schedule(largeInput);
      console.log(`\n✅ 大规模排课完成！`);
      console.log(`算法: ${result.algorithmName}`);
      console.log(`执行时间: ${result.executionTime}ms`);
      console.log(`课程分配数量: ${result.assignments.length}`);

    } catch (error) {
      console.error('❌ 大规模数据排课失败:', error);
    }
  }

  /**
   * 运行所有示例
   */
  async runAllExamples(): Promise<void> {
    console.log('🚀 开始运行算法选择器使用示例');
    console.log('=====================================');

    try {
      // 预热所有算法
      await this.selector.warmupAllAlgorithms();

      // 运行示例
      await this.example1_SmartScheduling();
      await this.example2_ManualAlgorithmSelection();
      await this.example3_GetAlgorithmRecommendation();
      await this.example4_PerformanceMonitoring();
      await this.example5_UserPreferences();
      await this.example6_LargeScaleScheduling();

      console.log('\n🎉 所有示例运行完成！');
      
      // 清理资源
      await this.selector.cleanupAllAlgorithms();
      
    } catch (error) {
      console.error('❌ 示例运行失败:', error);
    }
  }
}

/**
 * 运行示例的主函数
 */
export async function runAlgorithmSelectorExamples(): Promise<void> {
  const example = new AlgorithmSelectorExample();
  await example.runAllExamples();
}

// 如果直接运行此文件，则执行示例
if (require.main === module) {
  runAlgorithmSelectorExamples().catch(console.error);
}
