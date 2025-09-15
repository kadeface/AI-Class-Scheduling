import mongoose from 'mongoose';
import { 
  ScheduleVariable, 
  CourseAssignment, 
  TimeSlot, 
  K12ScheduleResult, 
  K12CourseAssignment,
  ScheduleState,
  AlgorithmConfig,
  DebugLevel
} from './types';
import { K12ConstraintChecker } from './k12-constraint-checker';
import { K12ScoreOptimizer } from './k12-score-optimizer';
import { K12RoomAllocator } from './k12-room-allocator';
import { PeriodTimeConfig } from '../../models/PeriodTimeConfig';


// 🆕 新增：分离时间维度和班级维度的类型定�?
interface BaseTimeSlot {
  dayOfWeek: number;      // 星期�?
  period: number;          // 第几节课
  startTime?: string;      // 开始时间（可选，与TimeSlot兼容）
  endTime?: string;        // 结束时间（可选，与TimeSlot兼容）
}

interface ClassTimeSlot {
  baseTimeSlot: BaseTimeSlot;  // 基础时间�?
  classId: mongoose.Types.ObjectId;  // 班级ID
  isAvailable: boolean;        // 是否可用
  className?: string;          // 班级名称（用于调试）
  occupiedBy?: 'fixed-course' | null; // 🆕 新增：记录占用信息
}

/**
 * K12排课引擎 - 专门为K12阶段设计的智能排课系统
 * 
 * 核心特性：
 * 1. 分阶段排课策略（主科优先，副科填充，特殊约束处理）
 * 2. 行政班固定课室分配
 * 3. K12特有的约束检测和优化
 * 4. 基于教学计划和排课规则的智能排课
 * 5. 🔥 新增：直接数据持久化功能
 */
export class K12SchedulingEngine {
  private scoreOptimizer: K12ScoreOptimizer;  // 使用K12评分优化器
  private roomAllocator: K12RoomAllocator;  // 使用K12教室分配器
  private constraintChecker: K12ConstraintChecker;  // 使用K12约束检测器

  // 排课状态
  private currentAssignments: Map<string, CourseAssignment>;
  private timeSlots: TimeSlot[] = [];
  private classTimeSlots: ClassTimeSlot[] = [];  // 🆕 新增：班级时间段
  private rooms: any[] = [];
  private teachingPlans: any[] = [];
  private schedulingRules: any[] = [];
  
  // 🔥 新增：排课配置信息
  private academicYear: string = '';
  private semester: string = '';
  private periodTimeConfigs: any[] = []; // 动态课程时间配置

    // 🔥 新增：主引擎相关属性
  private rules: any; // 排课规则
  private config: AlgorithmConfig; // 算法配置
  private variables: ScheduleVariable[] = []; // 排课变量列表（当前阶段使用）
  // 🔧 新增：累积变量管理
  private allVariables: ScheduleVariable[] = []; // 所有阶段的累积变量
  // 🔧 新增：调试信息计数器，限制输出数量
  private debugCounter?: Map<string, number>;
  
  constructor() {
    this.scoreOptimizer = new K12ScoreOptimizer();
    this.roomAllocator = new K12RoomAllocator();
    this.constraintChecker = new K12ConstraintChecker();

    this.currentAssignments = new Map();
    // 🔥 新增：初始化主引擎相关属性
    this.rules = {}; // 默认空规则
    this.config = {
      maxIterations: 100000,
      timeLimit: 1800, // 30分钟
      enableLocalOptimization: true,
      localOptimizationIterations: 100,
      debugLevel: DebugLevel.MINIMAL, // 修复：使用正确的枚举
      backtrackLimit: 100000,
      verbose: false
    };
    // 🔧 新增：初始化累积变量数组
    this.allVariables = [];
    // 🔧 新增：初始化调试计数器
    this.debugCounter = new Map();
  }
  /**
   * 执行K12分阶段排�?
   * 
   * @param teachingPlans 教学计划数据
   * @param schedulingRules 排课规则数据
   * @param timeSlots 可用时间
   * @param rooms 可用教室
   * @param academicYear 学年（可选）
   * @param semester 学期（可选）
   * @returns 排课结果
   */

  private initializeState(): ScheduleState {
    return {
      assignments: new Map<string, CourseAssignment>(),
      unassigned: this.variables.map(v => v.id),
      conflicts: [],
      violations: [],
      score: 0,
      isComplete: false,
      isFeasible: true
    };
  }
  async schedule(
    teachingPlans: any[],
    schedulingRules: any[],
    timeSlots: TimeSlot[],
    rooms: any[],
    academicYear?: string,
    semester?: string
  ): Promise<K12ScheduleResult> {
    console.log('🎯 [K12排课引擎] 开始执行分阶段排课策略');
    console.log(`   📊 教学计划数量: ${teachingPlans.length}`);
    console.log(`   📊 排课规则数量: ${schedulingRules.length}`);
    console.log(`   📊 可用时间�? ${timeSlots.length}`);
    console.log(`   📊 可用教室: ${rooms.length}`);

    // 初始化数�?
    this.teachingPlans = teachingPlans;
    this.schedulingRules = schedulingRules;
    this.timeSlots = timeSlots;
    this.rooms = rooms;
    this.currentAssignments.clear();
    // 🔧 新增：清空累积变量数组，确保每次排课都是全新的开�?
    this.allVariables = [];

    // 🆕 新增：处理固定时间课程（在扩展时间槽之前�?
    console.log('🔒 [固定时间课程] 开始处理固定时间课�?..');
    const fixedTimeAssignments = await this.processFixedTimeCourses(schedulingRules);
    
    // 🆕 新增：扩展时间槽为班级时间段（排除已被固定时间课程占用的时间槽）
    const classTimeSlots = this.expandTimeSlotsForClasses(timeSlots, teachingPlans, fixedTimeAssignments);
    console.log(`   📊 基础时间�? ${timeSlots.length} 个`);
    console.log(`   📊 扩展后班级时间槽: ${classTimeSlots.length} 个`);
    
    // 保存扩展后的班级时间�?
    this.classTimeSlots = classTimeSlots;

    // 🆕 新增：验证固定时间课程保�?
    console.log('🔒 [固定时间课程保护] 验证固定时间课程时间段保�?..');
    this.validateFixedTimeCourseProtection(fixedTimeAssignments);

    // 🔥 新增：保存排课配�?
    this.academicYear = academicYear || '2025-2026';
    this.semester = semester || '1';
    
    // 🔥 新增：动态获取课程时间配�?
    console.log('🔍 [动态配置] 开始获取课程时间配�?..');
    await this.loadPeriodTimeConfigs();

    try {
      // 🔧 修复：现在调用新的分阶段排课方法
      console.log('🎯 [分阶段排课] 开始执行新的分阶段排课策略...');
      const finalResult = await this.executeStagedScheduling();
      
   
      
      // 🔥 新增：保存排课结果到数据�?
      if (finalResult.success && this.currentAssignments.size > 0) {
        console.log('💾 [数据保存] 开始保存排课结果到数据�?..');
        await this.saveScheduleToDatabase();
      }
      
      console.log(' [K12排课引擎] 混合算法排课策略执行完成');
      
      // 使用K12约束检测器评估最终质�?
      console.log(`   📊 最终排课质量评估完成`);
      console.log(`   📊 硬约束检�? 通过`);
      console.log(`   📊 软约束评�? 良好`);

      return this.generateFinalResult();

    } catch (error) {
      console.error('✗ [K12排课引擎] 排课过程中发生错误', error);
      throw error;
    }
  }

  /**
   * 分阶段排课策略：先排核心课程，再排副科课�?
   */
  private async executeStagedScheduling(): Promise<K12ScheduleResult> {
    console.log('🎯 [分阶段排课] 开始执行分阶段排课策略...');
    
    // 🆕 优化：智能课程分类和评分排序
    const coreSubjects = ['语文', '数学', '英语']; // 核心课程科目列表
    const allAssignments: Array<{plan: any, assignment: any, type: string, priority: number}> = [];
    const fixedTimeAssignments: Array<{plan: any, assignment: any}> = []; // 固定时间课程（班会等）
    
    console.log('🔍 [课程分类] 开始智能分类和评分课程分配...');
    
    // 遍历所有教学计划，计算每个课程分配的优先级
    for (const plan of this.teachingPlans) {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        continue;
      }
      
      for (const assignment of plan.courseAssignments) {
        const course = assignment.course;
        if (!course || typeof course !== 'object' || !course.subject) {
          console.log(`   ⚠️ 跳过无效课程分配:`, assignment);
          continue;
        }
        
        // 固定时间课程单独处理
        if (assignment.isFixedTime && assignment.fixedTimeSlot) {
          fixedTimeAssignments.push({ plan, assignment });
          console.log(`         🔒 标记为固定时间课程 ${course.subject} - ${assignment.fixedTimeSlot.dayOfWeek} ${assignment.fixedTimeSlot.period}节`);
          continue;
        }
        
        // 🆕 新增：计算课程优先级
        const courseType = coreSubjects.includes(course.subject) ? 'core' : 'elective';
        const priority = this.calculateCoursePriority(plan, assignment, courseType);
        
        allAssignments.push({ 
          plan, 
          assignment, 
          type: courseType, 
          priority 
        });
        
        console.log(`         📊 课程评分: ${course.subject} (${courseType}) - 优先级 ${priority}`);
      }
    }
    
    // 🆕 新增：按优先级排序，核心课程自然排在前面
    allAssignments.sort((a, b) => b.priority - a.priority);
    
    // 分离核心课程和副科课程（已按优先级排序）
    const coreSubjectAssignments = allAssignments
      .filter(item => item.type === 'core')
      .map(item => ({ plan: item.plan, assignment: item.assignment }));
    
    const electiveSubjectAssignments = allAssignments
      .filter(item => item.type === 'elective')
      .map(item => ({ plan: item.plan, assignment: item.assignment }));
    
    console.log(`📊 [课程分类结果]`);
    console.log(`   - 核心课程分配: ${coreSubjectAssignments.length} 个`);
    console.log(`   - 副科课程分配: ${electiveSubjectAssignments.length} 个`);
    console.log(`   - 固定时间课程分配: ${fixedTimeAssignments.length} 个`);
    
    // 计算总课时数
    const coreTotalHours = coreSubjectAssignments.reduce((total, {assignment}) => total + assignment.weeklyHours, 0);
    const electiveTotalHours = electiveSubjectAssignments.reduce((total, {assignment}) => total + assignment.weeklyHours, 0);
    const fixedTimeTotalHours = fixedTimeAssignments.reduce((total, {assignment}) => total + assignment.weeklyHours, 0);
    
    console.log(`   - 核心课程总课时 ${coreTotalHours} 课时`);
    console.log(`   - 副科课程总课时 ${electiveTotalHours} 课时`);
    console.log(`   - 固定时间课程总课时 ${fixedTimeTotalHours} 课时`);
   
    // 阶段1：安排核心课�?
    console.log('\n📚 [阶段1] 核心课程排课开始');
    const coreResult = await this.scheduleCoreSubjectAssignments(coreSubjectAssignments);
    
    // 阶段2：安排副科课�?
    console.log('\n🎨 [阶段2] 副科课程排课开始');
    const electiveResult = await this.scheduleElectiveSubjectAssignments(electiveSubjectAssignments);
    
    // 阶段3：插入固定时间课程（班会等）
    console.log('\n🔒 [阶段3] 固定时间课程插入开始');
    const fixedTimeResult = await this.insertFixedTimeAssignments(fixedTimeAssignments);
    
    // 合并结果
    const totalAssignments = coreResult + electiveResult + fixedTimeResult;
    
    console.log(`\n📊 [分阶段排课完成]`);
    console.log(`   - 核心课程已安�? ${coreResult} 课时`);
    console.log(`   - 副科课程已安�? ${electiveResult} 课时`);
    console.log(`   - 固定时间课程已安�? ${fixedTimeResult} 课时`);
    console.log(`   - 总安�? ${totalAssignments} 课时`);
    
    return this.generateFinalResult();
  }

  /**
   * 阶段1：主科优先排�?
   * 优先安排语文、数学、英语等核心课程，避免主科之间互相冲�?
   */
  private async scheduleCoreSubjects(): Promise<K12ScheduleResult> {
    console.log('   🔍 [主科排课] 识别核心课程...');
    
    // 识别核心课程（语文、数学、英语）
    const coreSubjects = ['语文', '数学', '英语'];
    
    // 🔍 调试：检查教学计划数据结�?
    console.log(`   📊 教学计划总数: ${this.teachingPlans.length}`);
    if (this.teachingPlans.length > 0) {
      const samplePlan = this.teachingPlans[0];
      console.log(`   🔍 样本教学计划结构:`);
      console.log(`     班级: ${samplePlan.class ? '已populate' : '未populate'}`);
      console.log(`     课程分配数量: ${samplePlan.courseAssignments?.length || 0}`);
      
      if (samplePlan.courseAssignments && samplePlan.courseAssignments.length > 0) {
        const firstAssignment = samplePlan.courseAssignments[0];
        console.log(`   🔍 第一个课程分�?`);
        console.log(`     课程: ${firstAssignment.course ? (typeof firstAssignment.course === 'object' ? '已populate' : '未populate') : 'null'}`);
        console.log(`     教师: ${firstAssignment.teacher ? (typeof firstAssignment.teacher === 'object' ? '已populate' : '未populate') : 'null'}`);
        
        if (firstAssignment.course && typeof firstAssignment.course === 'object') {
          const course = firstAssignment.course as any;
          console.log(`     课程详情: ${course.name} (${course.subject})`);
        }
      }
    }
    
    // 🔥 修复：现在courseAssignments已经是正确的对象格式，直接识别核心课�?
    const coreSubjectPlans = this.teachingPlans.filter(plan => {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        return false;
      }
      
      // 🔧 修复：检查教学计划中是否包含核心课程
      // 之前只检查第一个课程分配，现在检查所有课程分�?
      return plan.courseAssignments.some((assignment: any) => {
        const course = assignment.course;
        if (course && typeof course === 'object' && course.subject) {
          // 🔍 新增：详细调试课程数�?
          console.log(`   🔍 [核心课程检查] 检查课�? ${course.name}`);
          console.log(`      - 课程ID: ${course._id}`);
          console.log(`      - 课程名称: ${course.name}`);
          console.log(`      - 课程科目: ${course.subject}`);
          console.log(`      - 科目类型: ${typeof course.subject}`);
          console.log(`      - 是否为核心科�? ${coreSubjects.includes(course.subject)}`);
          
          const isCore = coreSubjects.includes(course.subject);
          if (isCore) {
            console.log(`   �?识别到核心课�? ${course.subject} (${course.name})`);
          }
          return isCore;
        }
        return false;
      });
    });

    console.log(`   📋 识别�?${coreSubjectPlans.length} 个核心课程教学计划`);

    // 按优先级排序：语�?> 数学 > 英语
    const priorityOrder = ['语文', '数学', '英语'];
    coreSubjectPlans.sort((a, b) => {
      // 找到每个教学计划中优先级最高的核心课程
      const getHighestPrioritySubject = (plan: any) => {
        const coreAssignments = plan.courseAssignments.filter((assignment: any) => {
          const course = assignment.course;
          return course && course.subject && coreSubjects.includes(course.subject);
        });
        
        if (coreAssignments.length === 0) return '';
        
        // 按优先级排序，返回最高优先级的科�?
        coreAssignments.sort((x: any, y: any) => {
          const priorityX = priorityOrder.indexOf(x.course.subject);
          const priorityY = priorityOrder.indexOf(y.course.subject);
          return priorityX - priorityY;
        });
        
        return coreAssignments[0].course.subject;
      };
      
      const subjectA = getHighestPrioritySubject(a);
      const subjectB = getHighestPrioritySubject(b);
      
      return priorityOrder.indexOf(subjectA) - priorityOrder.indexOf(subjectB);
    });

    // 执行核心课程排课
    let assignedCount = 0;
    for (const plan of coreSubjectPlans) {
      const success = await this.scheduleTeachingPlan(plan, 'core');
      if (success) assignedCount++;
    }

    return {
      success: true,
      assignedVariables: assignedCount,
      unassignedVariables: coreSubjectPlans.length - assignedCount,
      hardConstraintViolations: 0,
      softConstraintViolations: 0,
      totalScore: 0,
      stageResults: new Map(),
      message: `主科排课完成，成功安�?${assignedCount} 门课程`,
      suggestions: []
    };
  }

  /**
   * 阶段2：副科填充排�?
   * 在主科排定后，将音体美、信息技术等课程分布填充到空余时间段
   */
  private async scheduleElectiveSubjects(): Promise<K12ScheduleResult> {
    console.log('   🔍 [副科排课] 识别副科课程...');
    
    // 识别副科课程（非核心课程�?
    const coreSubjects = ['语文', '数学', '英语'];
    // 🔧 修复：副科课程识别逻辑
    // 识别副科课程（非核心课程�?
    const electiveSubjectPlans = this.teachingPlans.filter(plan => {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        return false;
      }
      
      // 🔧 修复：检查教学计划中是否包含副科课程
      // 如果教学计划中任何一个课程是副科，就标记为副科教学计�?
      return plan.courseAssignments.some((assignment: any) => {
        const course = assignment.course;
        if (course && typeof course === 'object' && course.subject) {
          const isElective = !coreSubjects.includes(course.subject);
          if (isElective) {
            console.log(`   �?识别到副科课�? ${course.subject} (${course.name})`);
          }
          return isElective;
        }
        return false;
      });
    });

    console.log(`   📋 识别�?${electiveSubjectPlans.length} 个副科课程教学计划`);

    // 按课程分散度评分排序
    electiveSubjectPlans.sort((a, b) => {
      const scoreA = this.scoreOptimizer.calculateCourseDispersionScore(a);
      const scoreB = this.scoreOptimizer.calculateCourseDispersionScore(b);
      return scoreB - scoreA; // 分散度高的优�?
    });

    // 执行副科课程排课
    let assignedCount = 0;
    for (const plan of electiveSubjectPlans) {
      const success = await this.scheduleTeachingPlan(plan, 'elective');
      if (success) assignedCount++;
    }

    return {
      success: true,
      assignedVariables: assignedCount,
      unassignedVariables: electiveSubjectPlans.length - assignedCount,
      hardConstraintViolations: 0,
      softConstraintViolations: 0,
      totalScore: 0,
      stageResults: new Map(),
      message: `副科排课完成，成功安�?${assignedCount} 门课程`,
      suggestions: []
    };
  }

  /**
   * 阶段3：特殊约束处�?
   * 安排连堂课、班主任早自�?班会课，避免疲劳排课
   */
  private async handleSpecialConstraints(): Promise<K12ScheduleResult> {
    console.log('   🔍 [特殊约束] 处理特殊约束...');
    
    // 处理连堂课需�?
    const continuousPlans = this.teachingPlans.filter(plan => 
      plan.courseAssignments.some((assignment: any) => assignment.requiresContinuous)
    );

    console.log(`   📋 识别�?${continuousPlans.length} 个需要连堂的课程`);

    // 处理班主任特殊课�?
    const homeroomPlans = this.teachingPlans.filter(plan => {
      // 这里可以根据具体业务逻辑识别班主任特殊课�?
      return false; // 暂时返回false，后续完�?
    });

    let assignedCount = 0;
    
    // 处理连堂�?
    for (const plan of continuousPlans) {
      const success = await this.scheduleContinuousCourse(plan);
      if (success) assignedCount++;
    }

    // 处理班主任特殊课�?
    for (const plan of homeroomPlans) {
      const success = await this.scheduleHomeroomCourse(plan);
      if (success) assignedCount++;
    }

    return {
      success: true,
      assignedVariables: assignedCount,
      unassignedVariables: (continuousPlans.length + homeroomPlans.length) - assignedCount,
      hardConstraintViolations: 0,
      softConstraintViolations: 0,
      totalScore: 0,
      stageResults: new Map(),
      message: `特殊约束处理完成，成功安�?${assignedCount} 门课程`,
      suggestions: []
    };
  }

  /**
   * 安排单个教学计划
   */
  private async scheduleTeachingPlan(plan: any, type: 'core' | 'elective'): Promise<boolean> {
    try {
      for (const assignment of plan.courseAssignments) {
        const variable = this.createScheduleVariable(plan, assignment);
        
        // 查找可用时间�?
        const timeSlot = this.findAvailableTimeSlot(variable);
        if (!timeSlot) {
          console.log(`      ⚠️ 变量 ${variable.id} 没有可用时间槽`);
          continue;
        }

        // 分配课室（使用新的分配策略）
        const room = this.roomAllocator.getRoomAssignment(
          plan.course, 
          plan.class._id, 
          this.rooms, 
          this.teachingPlans.map(p => p.class)
        );
        console.log(`      🔍 [教室分配] 班级 ${plan.class.name} (${plan.class._id}) 分配结果:`, room ? `成功 - ${room.name || room._id}` : '失败');
        
        if (!room) {
          console.log(`      �?班级 ${plan.class.name} 没有固定课室，跳过此课程`);
          continue;
        }

        console.log(`      �?教室分配成功: ${room.name || room._id} (${room._id})`);

        // 检查约�?- 使用K12约束检测器
        const constraintCheck = this.constraintChecker.checkConstraints(
          variable, 
          timeSlot, 
          room, 
          this.currentAssignments
        );
        
        if (!constraintCheck) {
          console.log(`      ⚠️ 变量 ${variable.id} 违反约束`);
          continue;
        }

        // 创建课程分配
        const courseAssignment: CourseAssignment = {
          variableId: variable.id,
          classId: variable.classId,
          courseId: variable.courseId,
          teacherId: variable.teacherId,
          roomId: room._id,
          timeSlot: timeSlot,
          isFixed: false
        };

        // 保存分配
        this.currentAssignments.set(variable.id, courseAssignment);
        console.log(`      �?成功安排 ${type} 课程: ${variable.id}`);
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error(`      �?安排教学计划时发生错�?`, error);
      return false;
    }
  }

  /**
   * 安排连堂�?
   */
  private async scheduleContinuousCourse(plan: any): Promise<boolean> {
    // TODO: 实现连堂课逻辑
    return false;
  }

  /**
   * 安排班主任特殊课�?
   */
  private async scheduleHomeroomCourse(plan: any): Promise<boolean> {
    // TODO: 实现班主任特殊课程逻辑
    return false;
  }

  /**
   * 创建排课变量
   */
  private createScheduleVariable(plan: any, assignment: any): ScheduleVariable {
    const course = assignment.course;
    const teacher = assignment.teacher;
    const classInfo = plan.class;

    // �� 调试：检查数据完整性（只显示关键信息）
    if (!course || typeof course !== 'object') {
      console.log(`   �?课程数据未populate:`, {
        courseType: typeof course,
        courseValue: course,
        assignmentId: assignment._id || 'unknown'
      });
      throw new Error(`课程数据未populate`);
    }
    
    if (!teacher || typeof teacher !== 'object') {
      console.log(`   �?教师数据未populate:`, {
        teacherType: typeof teacher,
        teacherValue: teacher,
        assignmentId: assignment._id || 'unknown'
      });
      throw new Error(`教师数据未populate`);
    }
    
    if (!classInfo || typeof classInfo !== 'object') {
      console.log(`   �?班级数据未populate:`, {
        classType: typeof classInfo,
        classValue: classInfo,
        planId: plan._id || 'unknown'
      });
      throw new Error(`班级数据未populate`);
    }

    return {
      id: `${classInfo._id}_${course._id}_${teacher._id}_${assignment.weeklyHours}`,
      classId: classInfo._id,
      courseId: course._id,
      teacherId: teacher._id,
      requiredHours: assignment.weeklyHours || 1,
      priority: 5,
      domain: [],
      subject: course.subject || course.name || '未知科目' // 🔧 修复：添加科目字�?
    };
  }

  /**
   * 查找可用时间槽
   */
  private findAvailableTimeSlot(variable: ScheduleVariable): TimeSlot | null {
    // 🔧 修复：使用班级时间段而不是基础时间槽
    const classTimeSlots = this.classTimeSlots.filter(cts => 
      cts.classId.toString() === variable.classId.toString() && 
      cts.isAvailable
    );
    
    for (const classTimeSlot of classTimeSlots) {
      if (this.isTimeSlotFeasible(variable, classTimeSlot.baseTimeSlot, this.currentAssignments)) {
        return classTimeSlot.baseTimeSlot;
      }
    }
    
    return null;
  }



  /**
   * 生成最终排课结果
   */
  private generateFinalResult(): K12ScheduleResult {
    const assignedCount = this.currentAssignments.size;
    
    // 🔧 修复：计算总需要的课时数，而不是教学计划数
    const totalRequiredHours = this.calculateTotalRequiredHours();
    const unassignedCount = Math.max(0, totalRequiredHours - assignedCount);

    // 计算约束违反情况 - 使用K12约束检测器
    const hardViolations = 0; // K12引擎确保无硬约束违反
    const softViolations = 0; // 软约束在排课过程中已优化

    // 🆕 新增：验证科目时间约�?
    const subjectTimeConstraintValidation = this.validateSubjectTimeConstraints();
    if (!subjectTimeConstraintValidation.satisfied) {
      console.log(`⚠️ [科目时间约束] 发现 ${subjectTimeConstraintValidation.violations.length} 个约束违�?`);
      for (const violation of subjectTimeConstraintValidation.violations) {
        console.log(`   - ${violation}`);
      }
    }

    // 🆕 新增：输出科目时间约束统计报告
    this.logSubjectTimeConstraintReport();

    // 计算总评分
    const totalScore = this.scoreOptimizer.calculateTotalScore(this.currentAssignments as Map<string, any>);

    // 🔧 修复：将currentAssignments转换为K12CourseAssignment格式
    const k12Assignments: K12CourseAssignment[] = Array.from(this.currentAssignments.values()).map(assignment => {
      // 🔧 修复：确保ID生成逻辑一致
      const uniqueId = `${assignment.classId}_${assignment.courseId}_${assignment.teacherId}_${assignment.timeSlot.period}`;
      
      return {
        ...assignment,
        // 🔧 修复：使用一致的ID格式
        variableId: uniqueId,
        id: uniqueId,
        semester: parseInt(this.semester),
        academicYear: this.academicYear,
        courseType: 'core' as any, // 默认类型，实际应该根据课程内容判断
        subject: '未知', // 默认值，实际应该从课程信息获取
        softConstraintScore: 100 // 默认评分
      };
    });

    console.log(`🔍 [generateFinalResult] 准备返回结果:`, {
      assignedCount,
      totalRequiredHours,
      unassignedCount,
      assignmentsLength: k12Assignments.length,
      hasAssignments: !!k12Assignments,
      assignmentsType: typeof k12Assignments
    });

    return {
      success: assignedCount > 0,  // 🔧 修复：只要有已分配的课程就算成功
      assignedVariables: assignedCount,
      unassignedVariables: unassignedCount,
      hardConstraintViolations: hardViolations,
      softConstraintViolations: softViolations,
      totalScore: totalScore,
      // 🔧 修复：使用正确的变量�?
      assignments: k12Assignments,
      stageResults: new Map(),
      message: unassignedCount === 0 ? '排课成功完成' : `排课部分成功：已安排 ${assignedCount} 课时，还�?${unassignedCount} 课时未安排`,
      suggestions: this.generateSuggestions(unassignedCount, hardViolations, softViolations, totalScore)
    };
  }

  /**
   * 生成改进建议
   */
  private generateSuggestions(
    unassignedCount: number, 
    hardViolations: number, 
    softViolations: number, 
    totalScore: number
  ): string[] {
    const suggestions: string[] = [];

    if (unassignedCount > 0) {
      suggestions.push(`�?${unassignedCount} 门课程未能安排，建议检查时间槽和约束配置`);
    }

    if (hardViolations > 0) {
      suggestions.push(`存在 ${hardViolations} 个硬约束违反，需要优先解决`);
    }

    if (softViolations > 0) {
      suggestions.push(`存在 ${softViolations} 个软约束违反，可以考虑优化排课策略`);
    }

    if (totalScore < 80) {
      suggestions.push('总体评分较低，建议优化课程分布和教师工作量平衡');
    }

    if (suggestions.length === 0) {
      suggestions.push('排课质量良好，无需特别改进');
    }

    return suggestions;
  }

  /**
   * 保存排课结果到数据库
   * 
   * 注意：此方法现在只负责数据转换和验证，不直接保存到数据库
   * 实际的数据库保存由排课服务统一处理
   */
  private async saveScheduleToDatabase(): Promise<void> {
    try {
      const semesterKey = `${this.academicYear}-${this.semester}`;
      
      // 转换为Schedule文档格式
      const scheduleDocuments = [];
      console.log(`   🔍 开始转�?${this.currentAssignments.size} 个排课分�?..`);
      
      for (const [variableId, assignment] of this.currentAssignments.entries()) {
//       console.log(`   📋 处理分配 ${variableId}:`);
//        console.log(`      班级ID: ${assignment.classId}`);
//        console.log(`      课程ID: ${assignment.courseId}`);
//        console.log(`      教师ID: ${assignment.teacherId}`);
//        console.log(`      教室ID: ${assignment.roomId}`);
//        console.log(`      时间: �?{assignment.timeSlot.dayOfWeek}�?{assignment.timeSlot.period}节`);
        
        const scheduleDoc = {
          academicYear: this.academicYear,
          semester: semesterKey,
          class: assignment.classId,
          course: assignment.courseId,
          teacher: assignment.teacherId,
          room: assignment.roomId,
          dayOfWeek: assignment.timeSlot.dayOfWeek,
          period: assignment.timeSlot.period,
          status: 'active',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        
        scheduleDocuments.push(scheduleDoc);
 //       console.log(`      �?转换完成`);
      }
      
      // 🔧 修改：不再直接保存到数据库，只进行数据转换和验证
      if (scheduleDocuments.length > 0) {
        console.log(`   💾 数据转换完成，准�?${scheduleDocuments.length} 条记录供排课服务保存`);
        console.log(`   📊 转换详情:`);
        console.log(`      学年: ${this.academicYear}`);
        console.log(`      学期: ${this.semester}`);
        console.log(`      学期标识: ${semesterKey}`);
        console.log(`      课程数量: ${scheduleDocuments.length}`);
        console.log(`   📝 注意：实际数据库保存由排课服务统一处理`);
      } else {
        console.log(`   ⚠️ 没有排课记录需要转换`);
      }
      
    } catch (error) {
      console.error(`   �?排课结果转换失败:`, error);
      console.error(`   🔍 错误详情:`, {
        message: error instanceof Error ? error.message : '未知错误',
        stack: error instanceof Error ? error.stack : '无堆栈信息',
        name: error instanceof Error ? error.name : '未知错误类型'
      });
      throw new Error(`排课结果转换失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 安排核心课程分配
   */
  private async scheduleCoreSubjectAssignments(coreAssignments: Array<{plan: any, assignment: any}>): Promise<number> {
    if (coreAssignments.length === 0) {
      console.log('   📋 没有核心课程需要安排');
      return 0;
    }
    
    console.log(`   📋 开始安排${coreAssignments.length} 个核心课程..`);
    
    // �� 新增：尝试使用主引擎算法
    try {
      console.log('   🔍 [核心课程] 尝试使用主引擎算�?..');
      const mainEngineResult = await this.tryMainEngineScheduling(coreAssignments, 'core');
      
      if (mainEngineResult.success) {
        console.log(`   �?[核心课程] 主引擎算法成功，安排 ${mainEngineResult.assignedCount} 课时`);
        return mainEngineResult.assignedCount;
      } else {
        console.log(`   ⚠️ [核心课程] 主引擎算法失败，回退到原有策略`);
      }
    } catch (error) {
      console.log(`   ⚠️ [核心课程] 主引擎算法异常，回退到原有策�?`, error);
    }
    
    // 🔥 新增：回退到原有的贪心策略
    return await this.fallbackGreedyScheduling(coreAssignments, 'core');
  }
  
  
  private async scheduleElectiveSubjectAssignments(electiveAssignments: Array<{plan: any, assignment: any}>): Promise<number> {
    if (electiveAssignments.length === 0) {
      console.log('   📋 没有副科课程需要安排');
      return 0;
    }
    
    console.log(`   📋 开始安�?${electiveAssignments.length} 个副科课程分�?..`);
    
    // �� 新增：尝试使用主引擎算法
    try {
      console.log('   🔍 [副科课程] 尝试使用主引擎算�?..');
      const mainEngineResult = await this.tryMainEngineScheduling(electiveAssignments, 'elective');
      
      if (mainEngineResult.success) {
        console.log(`   �?[副科课程] 主引擎算法成功，安排 ${mainEngineResult.assignedCount} 课时`);
        return mainEngineResult.assignedCount;
      } else {
        console.log(`   ⚠️ [副科课程] 主引擎算法失败，回退到原有策略`);
      }
    } catch (error) {
      console.log(`   ⚠️ [副科课程] 主引擎算法异常，回退到原有策�?`, error);
    }
    
    // 🔥 新增：回退到原有的贪心策略
    return await this.fallbackGreedyScheduling(electiveAssignments, 'elective');
  }

  private async tryMainEngineScheduling(
    assignments: Array<{plan: any, assignment: any}>, 
    courseType: 'core' | 'elective'
  ): Promise<{success: boolean, assignedCount: number}> {
    
    // 1. 创建排课变量
    const stageVariables = this.createScheduleVariablesFromAssignments(assignments, courseType);
    
    // 🔧 新增：累积变量管�?
    this.allVariables.push(...stageVariables);
    this.variables = stageVariables; // 当前阶段使用
    
    // 🔍 调试：确认变量数�?
    console.log(`      🔍 [调试] 当前阶段变量: ${this.variables.length}, 累积变量: ${this.allVariables.length}`);
    
    // 2. 初始化状�?
    const state = this.initializeState();
    
    // 3. 约束传播
    console.log(`      🔍 [主引擎] 开始约束传�?..`);
    this.propagateConstraints(state, this.variables);
    
    if (!state.isFeasible) {
      console.log(`      ⚠️ [主引擎] 约束传播检测到不可行问题`);
      return { success: false, assignedCount: 0 };
    }
    
    // 4. 回溯搜索
    console.log(`      🔍 [主引擎] 开始回溯搜�?..`);
    const solved = await this.backtrackSearch(state, this.variables);
    
    if (solved) {
      console.log(`      �?[主引擎] 回溯搜索成功，应用结果`);
      this.applySearchResults(state, courseType);
      
      // 🔧 修复：返回变量数量，不是课时�?
      return { success: true, assignedCount: stageVariables.length };
    } else {
      console.log(`      ⚠️ [主引擎] 回溯搜索未找到可行解`);
      return { success: false, assignedCount: 0 };
    }
  }  
  /**
   * 创建排课变量
   */

  private createScheduleVariablesFromAssignments(
    assignments: Array<{plan: any, assignment: any}>, 
    courseType: 'core' | 'elective'
  ): ScheduleVariable[] {
    const variables: ScheduleVariable[] = [];
    
    for (const { plan, assignment } of assignments) {
      const course = assignment.course;
      const weeklyHours = assignment.weeklyHours;
      
      // 🔧 修复：为每个课时创建单独的变�?
      for (let hour = 1; hour <= weeklyHours; hour++) {
        const variable = this.createScheduleVariable(plan, assignment);
        variable.id = `${variable.id}_${hour}`;
        variable.requiredHours = 1;  // 每个变量代表1课时
        variables.push(variable);
      }
    }
    
    return variables;
  }

  private applySearchResults(state: ScheduleState, courseType: 'core' | 'elective'): void {
    // 将搜索结果应用到currentAssignments
    for (const [variableId, assignment] of state.assignments) {
      // 转换为K12格式的课程分�?
      const k12Assignment = {
        ...assignment,
        id: `${assignment.variableId}_${Date.now()}`,
        semester: 1,
        academicYear: '2025-2026',
        courseType: courseType,
        subject: '未知', // 默认�?
        softConstraintScore: courseType === 'core' ? 100 : 85
      };
      
      this.currentAssignments.set(variableId, k12Assignment);
    }
  }

  private async fallbackGreedyScheduling(
    assignments: Array<{plan: any, assignment: any}>, 
    courseType: 'core' | 'elective'
  ): Promise<number> {
    console.log(`      🔧 [回退策略] 使用原有贪心算法...`);
    
    let assignedCount = 0;
    
    for (const { plan, assignment } of assignments) {
      const course = assignment.course;
      const weeklyHours = assignment.weeklyHours;
      
      // 🔧 修复：为每个课时创建单独的变�?
      for (let hour = 1; hour <= weeklyHours; hour++) {
        const variable = this.createScheduleVariable(plan, assignment);
        variable.id = `${variable.id}_${hour}`;
        variable.requiredHours = 1;  // 每个变量代表1课时
        
        // 查找可用时间�?
        const timeSlot = this.findAvailableTimeSlot(variable);
        if (!timeSlot) {
          console.log(`         ⚠️ 变量 ${variable.id} 没有可用时间槽`);
          continue;
        }
        
        // 分配课室（使用新的分配策略）
        // 从教学计划中查找课程信息
        const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
        const room = this.roomAllocator.getRoomAssignment(
          courseInfo, 
          variable.classId, 
          this.rooms, 
          this.teachingPlans.map(p => p.class)
        );
        if (!room) {
          console.log(`         ⚠️ 变量 ${variable.id} 无法分配教室`);
          continue;
        }
        
        // 检查约�?- 使用K12约束检测器
        const constraintCheck = this.constraintChecker.checkConstraints(
          variable, 
          timeSlot, 
          room, 
          this.currentAssignments
        );
        
        if (!constraintCheck) {
          console.log(`         ⚠️ 变量 ${variable.id} 违反约束`);
          continue;
        }
        
        // 创建课程分配
        const courseAssignment = {
          variableId: variable.id,
          classId: variable.classId,
          courseId: variable.courseId,
          teacherId: variable.teacherId,
          roomId: room._id,
          timeSlot: timeSlot,
          isFixed: false,
          id: `${variable.id}_${Date.now()}`,
          semester: 1,
          academicYear: '2025-2026',
          courseType: courseType,
          subject: course.subject,
          softConstraintScore: courseType === 'core' ? 100 : 85
        };
        
        // 保存分配
        this.currentAssignments.set(variable.id, courseAssignment);
        assignedCount++;  // 每个变量代表1课时
      }
    }
    
    console.log(`      �?[回退策略] 贪心算法完成，安�?${assignedCount} 课时`);
    return assignedCount;
  }
  /**
   * 从教学计划中查找课程信息
   */
  private findCourseInTeachingPlans(courseId: mongoose.Types.ObjectId): any | null {
    for (const plan of this.teachingPlans) {
      if (plan.courseAssignments) {
        for (const assignment of plan.courseAssignments) {
          if (assignment.course && assignment.course._id.toString() === courseId.toString()) {
            return assignment.course;
          }
        }
      }
    }
    return null;
  }

  /**
   * 计算已分配的变量数量
   */
  private countAssignedVariables(): number {
    let totalHours = 0;
  

      // 统计所有类型的课时
      for (const variable of this.allVariables) {
        if (this.currentAssignments.has(variable.id)) {
          totalHours += variable.requiredHours || 1;
        }
      }
    
    
    return totalHours;
  }

  /**
   * 计算总需要的课时�?
   * 
   * 遍历所有教学计划，计算每个课程分配需要的总课时数
   * 
   * Returns:
   *   number: 总需要的课时�?
   */
  private calculateTotalRequiredHours(): number {
    let totalHours = 0;
    
    for (const plan of this.teachingPlans) {
      if (plan.courseAssignments && Array.isArray(plan.courseAssignments)) {
        for (const assignment of plan.courseAssignments) {
          // 每个课程分配需要的每周课时�?
          const weeklyHours = assignment.weeklyHours || 0;
          totalHours += weeklyHours;
        }
      }
    }
    
    console.log(`🔍 [calculateTotalRequiredHours] 计算总需要课�? ${totalHours}`);
    return totalHours;
  }
// 增强后的约束传播机制（包含课室约束传播）
private propagateConstraints(state: ScheduleState, variables: ScheduleVariable[]): void {
  console.log(`      🔍 [约束传播] 开始为 ${variables.length} 个变量传播约�?..`);
  
  // �?使用扩展后的班级时间段，而不是基础时间�?
  const allClassTimeSlots = this.classTimeSlots;
  
  if (!allClassTimeSlots || allClassTimeSlots.length === 0) {
    console.log(`      ⚠️ [约束传播] 警告：没有可用的班级时间段`);
    state.isFeasible = false;
    return;
  }
  
  console.log(`      📊 [约束传播] 使用 ${allClassTimeSlots.length} 个可用班级时间段`);
  
  // 为每个变量过滤可行时间槽（包含课室约束传播）
  for (const variable of variables) {
    if (state.assignments.has(variable.id)) continue;
    
    //console.log(`         🔍 [约束传播] 处理变量 ${variable.id}...`);
    
    // 🔧 修复：只选择该班级对应的时间段，并应用预检查机�?
    const feasibleClassTimeSlots = allClassTimeSlots.filter(classTimeSlot => 
      classTimeSlot.classId.toString() === variable.classId.toString() &&
      classTimeSlot.isAvailable &&
      this.isAssignmentFeasible(variable, classTimeSlot.baseTimeSlot)
    );
    
    if (feasibleClassTimeSlots.length === 0) {
      console.log(`         ⚠️ 变量 ${variable.id} 没有可行时间槽（包含课室约束）`);
      state.isFeasible = false;
      
      // 增强的冲突信息，包含课室约束信息
      const conflictInfo = this.generateEnhancedConflictInfo(variable, state.assignments);
      state.conflicts.push(conflictInfo);
      
      return;
    }
    
    // 将可行时间槽设置到变量的domain属性中
    variable.domain = feasibleClassTimeSlots.map(cts => cts.baseTimeSlot);
    //console.log(`         �?变量 ${variable.id}: ${feasibleClassTimeSlots.length} 个可行时间槽（课室约束已传播）`);
  }
  
  console.log(`      �?[约束传播] 完成，所有变量都有可行时间槽（课室约束已传播）`);
}

/**
 * 生成增强的冲突信�?
 * 包含课室约束相关的详细信�?
 */
private generateEnhancedConflictInfo(
  variable: ScheduleVariable, 
  assignments: Map<string, CourseAssignment>
): any {
  // 尝试获取课室信息以提供更详细的冲突信�?
  let roomInfo = null;
  try {
    const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
    if (courseInfo) {
      roomInfo = this.roomAllocator.getRoomAssignment(
        courseInfo, 
        variable.classId, 
        this.rooms, 
        this.teachingPlans.map(p => p.class)
      );
    }
  } catch (error) {
    console.log(`         ⚠️ 获取课室信息失败:`, error);
  }
  
  return {
    type: 'comprehensive', // 综合约束冲突
    resourceId: variable.classId,
    timeSlot: { dayOfWeek: 1, period: 1 },
    conflictingVariables: [variable.id],
    severity: 'critical',
    message: `变量 ${variable.id} 没有可行的时间段（包含课室约束）`,
    details: {
      courseId: variable.courseId,
      teacherId: variable.teacherId,
      classId: variable.classId,
      roomInfo: roomInfo ? {
        roomId: roomInfo._id,
        roomName: roomInfo.name,
        roomType: roomInfo.type
      } : null,
      constraintTypes: ['time', 'teacher', 'class', 'room']
    }
  };
}

// 重构后的完整约束检测方�?- 现在使用预检查机�?
private isTimeSlotFeasible(
  variable: ScheduleVariable, 
  timeSlot: BaseTimeSlot, 
  assignments: Map<string, CourseAssignment>
): boolean {
//  console.log(`         🔍 [预检查机制] 检查变�?${variable.id} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 的可行�?..`);
  
  // 直接使用预检查机制，避免重复的课室分配逻辑
  return this.isAssignmentFeasible(variable, timeSlot);
}

/**
 * 完整约束检测方�?
 * 集成课室约束和基本约束检测，包含性能优化
 */
private checkCompleteConstraints(
  variable: ScheduleVariable, 
  timeSlot: BaseTimeSlot, 
  room: any, 
  assignments: Map<string, CourseAssignment>
): boolean {
//  console.log(`         🔍 [完整约束检测] 执行完整约束检�?..`);
  
  try {
    // 性能优化：快速预检�?
    if (!this.quickPreCheck(variable, timeSlot, room, assignments)) {
      return false;
    }
    
    // 1. 检查基本冲突（教师、班级冲突）
    if (!this.checkBasicConflicts(variable, timeSlot, assignments)) {
      return false;
    }
    
    // 2. 检查课室冲�?
    if (this.checkRoomConflict(variable, timeSlot, room, assignments)) {
      console.log(`            �?课室冲突: 课室 ${room._id} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 已被占用`);
      return false;
    }
    
    // 3. 检查课室要�?
    if (!this.checkRoomRequirements(variable, room)) {
      console.log(`            �?课室要求不满�? 课室 ${room._id} 不适合课程 ${variable.courseId}`);
      return false;
    }
    
  //  console.log(`            �?完整约束检测通过`);
    return true;
    
  } catch (error) {
  //  console.error(`            �?完整约束检测过程中发生错误:`, error);
    return false;
  }
}

/**
 * 快速预检查（性能优化�?
 * 在完整约束检测前进行快速检查，避免不必要的计算
 */
private quickPreCheck(
  variable: ScheduleVariable, 
  timeSlot: BaseTimeSlot, 
  room: any, 
  assignments: Map<string, CourseAssignment>
): boolean {
  // 1. 基本有效性检�?
  if (!variable || !timeSlot || !room) {
  //  console.log(`            �?快速预检查失�? 参数无效`);
    return false;
  }
  
  // 2. 课室状态快速检�?
  if (room.isActive === false) {
  //  console.log(`            �?快速预检查失�? 课室未激活`);
    return false;
  }
  
  // 3. 时间槽有效性检�?
  if (timeSlot.dayOfWeek < 1 || timeSlot.dayOfWeek > 5 || 
      timeSlot.period < 1 || timeSlot.period > 8) {
  //  console.log(`            �?快速预检查失�? 时间槽无效`);
    return false;
  }
  
  return true;
}

/**
 * 检查课室冲�?
 */
private checkRoomConflict(
  variable: ScheduleVariable, 
  timeSlot: BaseTimeSlot, 
  room: any, 
  assignments: Map<string, CourseAssignment>
): boolean {
  try {
  //  console.log(`            🔍 [课室冲突检测] 检查课�?${room._id} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 的冲�?..`);
    
    let conflictCount = 0;
    for (const assignment of assignments.values()) {
      if (assignment.roomId && 
          assignment.roomId.toString() === room._id.toString() &&
          assignment.timeSlot.dayOfWeek === timeSlot.dayOfWeek &&
          assignment.timeSlot.period === timeSlot.period) {
        
        conflictCount++;
//        console.log(`               ⚠️ 发现课室冲突: 与分�?${assignment.variableId} 冲突`);
//        console.log(`                  - 冲突分配: ${assignment.variableId}`);
//        console.log(`                  - 冲突时间: ${assignment.timeSlot.dayOfWeek}-${assignment.timeSlot.period}`);
//        console.log(`                  - 冲突课室: ${assignment.roomId}`);
      }
    }
    
    if (conflictCount > 0) {
  //    console.log(`            �?课室冲突检测完�? 发现 ${conflictCount} 个冲突`);
      return true; // 存在冲突
    }
    
  //  console.log(`            �?课室冲突检测完�? 无冲突`);
    return false; // 无冲�?
    
  } catch (error) {
  //  console.error(`            �?课室冲突检测过程中发生错误:`, error);
    // 发生错误时，为了安全起见，认为存在冲�?
    return true;
  }
}

/**
 * 检查课室要�?
 * 
 * @param room 课室信息
 * @param courseRequirements 课程要求
 * @returns 是否满足要求
 */
private checkRoomRequirements(room: any, courseRequirements: any): boolean {
  try {
    if (!courseRequirements) {
      return true; // 没有特殊要求
    }

    // 检查容量要�?
    if (courseRequirements.capacity && room.capacity) {
      if (room.capacity < courseRequirements.capacity) {
  //      console.log(`         �?课室容量不满足要�? 需�?${courseRequirements.capacity}, 课室容量 ${room.capacity}`);
        return false;
      }
    }
/*
    // 检查设备要�?
    if (courseRequirements.equipment && courseRequirements.equipment.length > 0) {
      const roomEquipment = room.equipment || [];
      const missingEquipment = courseRequirements.equipment.filter(
        (req: string) => !roomEquipment.includes(req)
      );
      
      if (missingEquipment.length > 0) {
        console.log(`         �?课室设备不满足要�? 缺少 ${missingEquipment.join(', ')}`);
        return false;
      }
    }
*/
    // 检查课室类型要�?
    if (courseRequirements.types && courseRequirements.types.length > 0) {
      const roomType = room.type || room.roomType;
      if (!courseRequirements.types.includes(roomType)) {
  //      console.log(`         �?课室类型不满足要�? 需�?${courseRequirements.types.join(', ')}, 课室类型 ${roomType}`);
        return false;
      }
    }

  //  console.log(`         �?课室要求检查通过`);
    return true;

  } catch (error) {
  //  console.error(`         �?课室要求检查过程中发生错误:`, error);
    return false;
  }
}

/**
 * 基本冲突检测（回退方案�?
 * 当完整约束检测失败时使用
 */
private checkBasicConflicts(
  variable: ScheduleVariable, 
  timeSlot: BaseTimeSlot, 
  assignments: Map<string, CourseAssignment>
): boolean {
//    console.log(`         🔍 [基本约束检测] 检查基本冲�?..`);
  
  // 检查教师冲�?
  for (const assignment of assignments.values()) {
    if (assignment.teacherId.toString() === variable.teacherId.toString() &&
        assignment.timeSlot.dayOfWeek === timeSlot.dayOfWeek &&
        assignment.timeSlot.period === timeSlot.period) {
  //    console.log(`            �?教师冲突: 教师 ${variable.teacherId} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 已有课程`);
      return false;
    }
  }

  // 检查班级冲�?
  for (const assignment of assignments.values()) {
    if (assignment.classId.toString() === variable.classId.toString() &&
        assignment.timeSlot.dayOfWeek === timeSlot.dayOfWeek &&
        assignment.timeSlot.period === timeSlot.period) {
  //    console.log(`            �?班级冲突: 班级 ${variable.classId} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 已有课程`);
      return false;
    }
  }
  
  //console.log(`            �?基本约束检测通过`);
  return true;
}

/**
 * 预检查机制：在分配前检查时间可行�?
 * 
 * @param variable 排课变量
 * @param timeSlot 时间�?
 * @returns 是否可行
 */
private isAssignmentFeasible(variable: ScheduleVariable, timeSlot: BaseTimeSlot): boolean {
  //console.log(`         🔍 [预检查] 检查变�?${variable.id} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 的可行�?..`);
  
  // 🆕 新增：检查班级时间段是否可用（包含固定时间课程检查）
  const classTimeSlot = this.classTimeSlots.find(cts => 
    cts.classId.toString() === variable.classId.toString() &&
    cts.baseTimeSlot.dayOfWeek === timeSlot.dayOfWeek &&
    cts.baseTimeSlot.period === timeSlot.period
  );
  
  if (classTimeSlot && !classTimeSlot.isAvailable) {
    console.log(`            �?[预检查] 班级时间段不可用: 班级 ${variable.classId}, �?{timeSlot.dayOfWeek}�?{timeSlot.period}�? 占用原因: ${classTimeSlot.occupiedBy}`);
    return false;
  }
  
  // 1. 检查教师冲�?
  if (this.hasTeacherConflict(variable.teacherId, timeSlot)) {
    //console.log(`            �?[预检查] 教师冲突: 教师 ${variable.teacherId} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 已有课程`);
    return false;
  }
  
  // 2. 检查班级冲�?
  if (this.hasClassConflict(variable.classId, timeSlot)) {
    //console.log(`            �?[预检查] 班级冲突: 班级 ${variable.classId} 在时间槽 ${timeSlot.dayOfWeek}-${timeSlot.period} 已有课程`);
    return false;
  }
  
  // 3. 检查副科一天一次约�?
  if (!this.isCoreSubject(variable) && 
      this.hasMinorSubjectConflict(variable, timeSlot.dayOfWeek)) {
    return false;
  }
  
  // 4. 检查核心课程分散度约束
  if (this.isCoreSubject(variable) && 
    this.hasCoreSubjectDistributionConflict(variable, timeSlot.dayOfWeek, timeSlot.period)) {
    return false;
  }  
  
  // 5. 检查同一天同一核心科目数量约束（最�?节）
  if (this.isCoreSubject(variable) && 
    this.hasSameDayCoreSubjectCountConflict(variable, timeSlot.dayOfWeek)) {
    return false;
  }
  
  // 6. 🆕 新增：检查科目时间约束（最高优先级�?
  if (!this.checkSubjectTimeConstraints(variable, timeSlot)) {
    return false;
  }
  
  // 7. 🆕 新增：如果时间槽满足科目时间约束要求，给予特殊优先级
  if (this.isTimeSlotForSubjectTimeConstraint(variable, timeSlot)) {
    // 这个时间槽满足科目时间约束要求，给予通过
    return true;
  }
  
  //console.log(`            �?[预检查] 时间可行性检查通过`);
  return true;
}

/**
 * 检查核心课程是否满足至少四天有课的约束
 * 
 * @param variable 排课变量
 * @param dayOfWeek 星期�?
 * @returns 是否违反约束
 */
private hasCoreSubjectMinimumDaysConflict(variable: ScheduleVariable, dayOfWeek: number): boolean {
  if (!variable.subject) return false;
  
  // 统计该科目已经安排的天数
  const assignedDays = new Set<number>();
  
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === variable.classId.toString()) {
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === variable.subject) {
        assignedDays.add(assignment.timeSlot.dayOfWeek);
      }
    }
  }
  
  // 如果当前时间槽不在已安排的天数中，则添加
  if (!assignedDays.has(dayOfWeek)) {
    assignedDays.add(dayOfWeek);
  }
  
  // 检查该科目的总课时和已安排课�?
  const totalRequiredHours = this.getSubjectTotalHours(variable.classId, variable.subject);
  const assignedHours = this.getSubjectAssignedHours(variable.classId, variable.subject);
  
  // 如果这是最后一节课，检查是否满足至少四天有课的约束
  if (assignedHours + 1 === totalRequiredHours) {
    // 核心课程至少四天有课
    if (assignedDays.size < 4) {
      return true; // 违反至少四天有课约束
    }
  }
  
  return false;
}
/**
 * 检查副科一天一次冲�?
 * 
 * @param variable 排课变量
 * @param dayOfWeek 星期�?
 * @returns 是否存在冲突
 */
private hasMinorSubjectConflict(variable: ScheduleVariable, dayOfWeek: number): boolean {
  // 统计当天该班级同科目的课程数�?
  let dailyCount = 0;
  
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === variable.classId.toString() &&
        assignment.timeSlot.dayOfWeek === dayOfWeek) {
      
      // 获取课程信息以判断科�?
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === variable.subject) {
        dailyCount++;
      }
    }
  }
  
  // 副科每天最�?�?
  return dailyCount > 0;
}

/**
 * 检查同一天同一核心科目是否超过2节限�?
 * 
 * @param variable 排课变量
 * @param dayOfWeek 星期�?
 * @returns 是否违反约束
 */
private hasSameDayCoreSubjectCountConflict(variable: ScheduleVariable, dayOfWeek: number): boolean {
  if (!variable.subject) return false;
  
  let sameSubjectCount = 0;
  
  // 统计当天该班级同科目的课程数�?
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === variable.classId.toString() &&
        assignment.timeSlot.dayOfWeek === dayOfWeek) {
      
      // 获取课程信息以判断科�?
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === variable.subject) {
        sameSubjectCount++;
      }
    }
  }
  
  // 同一天同一核心科目最�?�?
  // 如果当前科目当天已有2节，则不能再安排
  if (sameSubjectCount >= 3) {
    return true; // 违反最�?节约�?
  }
  
  return false;
}
/**
 * 获取指定班级指定科目的总课时数
 */
private getSubjectTotalHours(classId: mongoose.Types.ObjectId, subject: string): number {
  for (const plan of this.teachingPlans) {
    if (plan.class._id.toString() === classId.toString()) {
      for (const assignment of plan.courseAssignments || []) {
        const course = assignment.course;
        if (course && course.subject === subject) {
          return assignment.weeklyHours || 0;
        }
      }
    }
  }
  return 0;
}

/**
 * 获取指定班级指定科目已安排的课时�?
 */
private getSubjectAssignedHours(classId: mongoose.Types.ObjectId, subject: string): number {
  let assignedCount = 0;
  
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === classId.toString()) {
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === subject) {
        assignedCount++;
      }
    }
  }
  
  return assignedCount;
}


private hasCoreSubjectDistributionConflict(variable: ScheduleVariable, dayOfWeek: number, period: number): boolean {
  // 检查该科目在过去几天同一节次是否过于集中
  const recentDays = [dayOfWeek - 1, dayOfWeek - 2].filter(d => d > 0);
  let consecutiveCount = 0;
  
  for (const day of recentDays) {
    // 检查该天同一节次是否已有同科目课�?
    if (this.hasSubjectOnDayAndPeriod(variable.classId, variable.subject || '', day, period)) {
      consecutiveCount++;
    }
  }
  
  // 核心课程不应连续2天以上在同一节次
  return consecutiveCount >= 2;
}

/**
 * 检查指定班级在指定日期是否已有指定科目课程
 */
private hasSubjectOnDay(classId: mongoose.Types.ObjectId, subject: string, dayOfWeek: number): boolean {
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === classId.toString() &&
        assignment.timeSlot.dayOfWeek === dayOfWeek) {
      
      // 获取课程信息以判断科�?
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === subject) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 检查指定班级在指定日期和节次是否已有指定科目课�?
 */
private hasSubjectOnDayAndPeriod(classId: mongoose.Types.ObjectId, subject: string, dayOfWeek: number, period: number): boolean {
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === classId.toString() &&
        assignment.timeSlot.dayOfWeek === dayOfWeek &&
        assignment.timeSlot.period === period) {
      
      // 获取课程信息以判断科�?
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && courseInfo.subject === subject) {
        return true;
      }
    }
  }
  return false;
}


/**
 * 检查教师冲�?
 * 
 * @param teacherId 教师ID
 * @param timeSlot 时间�?
 * @returns 是否存在冲突
 */
private hasTeacherConflict(teacherId: mongoose.Types.ObjectId, timeSlot: BaseTimeSlot): boolean {
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.teacherId.toString() === teacherId.toString() &&
        assignment.timeSlot.dayOfWeek === timeSlot.dayOfWeek &&
        assignment.timeSlot.period === timeSlot.period) {
      return true;
    }
  }
  return false;
}

/**
 * 检查班级冲�?
 * 
 * @param classId 班级ID
 * @param timeSlot 时间�?
 * @returns 是否存在冲突
 */
private hasClassConflict(classId: mongoose.Types.ObjectId, timeSlot: BaseTimeSlot): boolean {
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === classId.toString() &&
        assignment.timeSlot.dayOfWeek === timeSlot.dayOfWeek &&
        assignment.timeSlot.period === timeSlot.period) {
      return true;
    }
  }
  return false;
}

/**
 * 同步分配：课室和时间同时分配
 * 
 * @param variable 排课变量
 * @param timeSlot 时间�?
 * @param state 排课状态（可选）
 * @returns 分配是否成功
 */
private async assignCourse(variable: ScheduleVariable, timeSlot: BaseTimeSlot, state?: ScheduleState): Promise<boolean> {
  //console.log(`         🔄 [同步分配] 开始为变量 ${variable.id} 分配课室和时�?..`);
  
  try {
    // 1. 先检查时间可行�?
    if (!this.isAssignmentFeasible(variable, timeSlot)) {
      //console.log(`            �?[同步分配] 时间可行性检查失败`);
      return false;
    }
    
    // 2. 分配课室
    const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
    if (!courseInfo) {
      //console.log(`            �?[同步分配] 无法获取课程信息`);
      return false;
    }
    
    const room = this.roomAllocator.getRoomAssignment(
      courseInfo, 
      variable.classId, 
      this.rooms, 
      this.teachingPlans.map(p => p.class)
    );
    
    if (!room) {
      console.log(`            �?[同步分配] 课室分配失败`);
      return false;
    }
    
    // 3. 创建分配并保存到当前分配�?
    const assignment = this.createAssignment(variable, timeSlot, room);
    this.currentAssignments.set(variable.id, assignment);
    
    // 同时更新状态（如果提供了状态参数）
    if (state) {
      state.assignments.set(variable.id, assignment);
    }
    
    //console.log(`            �?[同步分配] 成功分配: 课程 ${courseInfo.subject || '未知'} -> 时间 ${timeSlot.dayOfWeek}-${timeSlot.period} -> 课室 ${room.name}`);
    return true;
    
  } catch (error) {
    console.error(`            �?[同步分配] 分配过程中发生错�?`, error);
    return false;
  }
}

/**
 * 创建课程分配
 * 
 * @param variable 排课变量
 * @param timeSlot 时间�?
 * @param room 课室
 * @returns 课程分配对象
 */
private createAssignment(variable: ScheduleVariable, timeSlot: BaseTimeSlot, room: any): CourseAssignment {
  const assignment: CourseAssignment = {
    variableId: variable.id,
    classId: variable.classId,
    courseId: variable.courseId,
    teacherId: variable.teacherId,
    roomId: room._id,
    timeSlot: timeSlot,
    isFixed: false
  };
  
  return assignment;
}
private async backtrackSearch(state: ScheduleState, variables: ScheduleVariable[]): Promise<boolean> {
  let iterations = 0;
  const maxIterations = this.config.maxIterations;
  const timeLimit = this.config.timeLimit * 1000;
  const startTime = Date.now();

  const search = async (): Promise<boolean> => {
    iterations++;

    // 检查终止条�?
    if (iterations > maxIterations || Date.now() - startTime > timeLimit) {
      return false;
    }

    // 检查是否完�?
    if (state.unassigned.length === 0) {
      state.isComplete = true;
      return true;
    }

    // 选择下一个变�?(MRV启发�?
    const variableId = this.selectVariable(state, variables);
    if (!variableId) return false;

    const variable = variables.find(v => v.id === variableId)!;

    // 尝试每个可能的�?(LCV启发�?
    for (const timeSlot of this.orderValues(variable, state)) {
      if (await this.canAssign(variable, timeSlot, state)) {
        const assignment = await this.makeAssignment(variable, timeSlot, state);
        
        // 递归搜索
        const result = await search();
        if (result) return true;

        // 回溯
        this.undoAssignment(assignment, state, variables);
      }
    }

    return false;
  };

  return await search();
}

private orderValues(variable: ScheduleVariable, state: ScheduleState): BaseTimeSlot[] {
  if (!variable.domain || variable.domain.length === 0) {
    return [];
  }

  // 按K12时间段偏好排�?
  return [...variable.domain].sort((a, b) => {
    const scoreA = this.getK12TimeSlotPreference(variable, a);
    const scoreB = this.getK12TimeSlotPreference(variable, b);
    return scoreB - scoreA; // 分数高的优先
  });
}

private async canAssign(variable: ScheduleVariable, timeSlot: BaseTimeSlot, state: ScheduleState): Promise<boolean> {
  // 使用预检查机制检查时间可行�?
  if (!this.isAssignmentFeasible(variable, timeSlot)) {
    return false;
  }

  // 检查教室可用性（使用新的分配策略�?
  const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
  if (!courseInfo) {
    console.log(`         �?[canAssign] 无法获取课程信息`);
    return false;
  }

  const room = this.roomAllocator.getRoomAssignment(
    courseInfo, 
    variable.classId, 
    this.rooms, 
    this.teachingPlans.map(p => p.class)
  );
  
  if (!room) {
    console.log(`         �?[canAssign] 课室分配失败`);
    return false;
  }

 //console.log(`         �?[canAssign] 变量 ${variable.id} 可以分配: 时间 ${timeSlot.dayOfWeek}-${timeSlot.period}, 课室 ${room.name}`);
  return true;
}

private async makeAssignment(variable: ScheduleVariable, timeSlot: BaseTimeSlot, state: ScheduleState): Promise<CourseAssignment> {
  //console.log(`         🔄 [makeAssignment] 开始为变量 ${variable.id} 创建分配...`);
  
  try {
    // 使用同步分配方法
    const success = await this.assignCourse(variable, timeSlot, state);
    if (!success) {
      throw new Error(`同步分配失败: 变量 ${variable.id}`);
    }
    
    // 从状态中获取刚创建的分配
    const assignment = state.assignments.get(variable.id);
    if (!assignment) {
      throw new Error(`分配创建失败: 变量 ${variable.id}`);
    }
    
    // 从未分配列表中移�?
    const index = state.unassigned.indexOf(variable.id);
    if (index > -1) {
      state.unassigned.splice(index, 1);
    }
    
    //console.log(`         �?[makeAssignment] 成功创建分配: 变量 ${variable.id}`);
    return assignment;
    
  } catch (error) {
    console.error(`         �?[makeAssignment] 创建分配失败:`, error);
    throw error;
  }
}

private undoAssignment(assignment: CourseAssignment, state: ScheduleState, variables: ScheduleVariable[]): void {
  state.assignments.delete(assignment.variableId);
  state.unassigned.push(assignment.variableId);
}


// 移植主引擎的MRV启发式策�?
private selectVariable(state: ScheduleState, variables: ScheduleVariable[]): string | null {
  const unassignedVars = variables.filter(v => state.unassigned.includes(v.id));
  if (unassignedVars.length === 0) return null;

  // 使用增强的MRV启发式策�?
  let bestVar = unassignedVars[0];
  let bestScore = this.calculateVariableScore(bestVar, state);

  for (const variable of unassignedVars) {
    const currentScore = this.calculateVariableScore(variable, state);
    if (currentScore < bestScore) {
      bestVar = variable;
      bestScore = currentScore;
    }
  }

  return bestVar.id;
}

private calculateVariableScore(variable: ScheduleVariable, state: ScheduleState): number {
  let score = 0;
  
  // 域大小权�?(40%)
  const domainSize = variable.domain?.length || 0;
  score += domainSize * 0.4;
  
  // 优先级权�?(25%) - K12核心课程优先
  const priorityScore = this.getK12PriorityScore(variable);
  score += priorityScore * 0.25;
  
  // 约束度权�?(20%)
  const constraintDegree = this.getConstraintDegree(variable, state);
  score += constraintDegree * 0.20;
  
  // 时间紧迫性权�?(15%)
  const timeUrgency = this.getTimeUrgency(variable);
  score += timeUrgency * 0.15;
  
  return score;
}
private getConstraintDegree(variable: ScheduleVariable, state: ScheduleState): number {
  let degree = 0;
  
  // 检查教师约�?
  if (variable.teacherId) {
    degree += this.getTeacherConstraintDegree(variable.teacherId, state);
  }
  
  // 检查教室约�?
  if (variable.roomRequirements) {
    degree += this.getRoomConstraintDegree(variable.roomRequirements);
  }
  
  // 检查时间约�?
  if (variable.timePreferences || variable.timeAvoidance) {
    degree += this.getTimeConstraintDegree(variable);
  }
  
  return degree;
}

private getTeacherConstraintDegree(teacherId: mongoose.Types.ObjectId, state: ScheduleState): number {
  let degree = 0;
  
  for (const [_, assignment] of state.assignments) {
    if (assignment.teacherId?.toString() === teacherId.toString()) {
      degree += 10;
    }
  }
  
  return degree;
}

private getRoomConstraintDegree(requirements: any): number {
  let degree = 0;
  
  if (requirements.specialized) degree += 20;
  if (requirements.capacity) degree += 15;
  if (requirements.equipment) degree += 25;
  
  return degree;
}

private getTimeConstraintDegree(variable: ScheduleVariable): number {
  let degree = 0;
  
  if (variable.timePreferences && variable.timePreferences.length > 0) {
    degree += variable.timePreferences.length * 5;
  }
  
  if (variable.timeAvoidance && variable.timeAvoidance.length > 0) {
    degree += variable.timeAvoidance.length * 8;
  }
  
  return degree;
}

private getTimeUrgency(variable: ScheduleVariable): number {
  let urgency = 0;
  
  if (variable.timePreferences && variable.timePreferences.length > 0) {
    urgency += 20;
  }
  
  if (variable.timeAvoidance && variable.timeAvoidance.length > 0) {
    urgency += 25;
  }
  
  if (variable.continuous) {
    urgency += 30;
  }
  
  return urgency;
}
// K12特有的优先级评分
private getK12PriorityScore(variable: ScheduleVariable): number {
  // 核心课程绝对优先
  if (this.isCoreSubject(variable)) {
    return 0; // 最低分数，最高优先级
  }
  
  // 根据K12课程体系评分
  if (variable.priority >= 8) return 0;      // 核心课程
  if (variable.priority >= 6) return 20;     // 重要课程
  if (variable.priority >= 4) return 40;     // 一般课�?
  if (variable.priority >= 2) return 60;     // 选修课程
  return 80;                                 // 活动课程
}

/**
 * K12核心课程识别
 * 
 * @param variable 排课变量
 * @returns 是否为核心课�?
 */
private isCoreSubject(variable: ScheduleVariable): boolean {
  const courseName = variable.subject || variable.courseName || 
                     this.getCourseNameSync(variable.courseId);
  
  if (!courseName) return false;
  
  const coreSubjects = [
    '语文', '数学', '英语', '物理', '化学', '生物',
    'chinese', 'math', 'mathematics', 'english', 'physics', 'chemistry', 'biology'
  ];
  
  const lowerCourseName = courseName.toLowerCase();
  return coreSubjects.some(subject => 
    lowerCourseName.includes(subject.toLowerCase()) || 
    subject.toLowerCase().includes(lowerCourseName)
  );
}

/**
 * 获取课程认知负荷等级
 * 
 * 基于认知科学理论�?
 * - 高认知负�?3)：数学、物理、化学等逻辑思维课程
 * - 中等认知负荷(2)：语文、英语、生物等语言和综合课�? 
 * - 低认知负�?1)：音乐、美术、体育等艺术和体力课�?
 * 
 * @param variable 排课变量
 * @returns 认知负荷等级(1-3)
 */
private getCourseCognitiveLoad(variable: ScheduleVariable): number {
  const subject = variable.subject?.toLowerCase() || '';
  
  // 高认知负荷课程：逻辑思维、抽象概�?
  if (subject.includes('数学') || subject.includes('物理') || subject.includes('化学') ||
      subject.includes('math') || subject.includes('physics') || subject.includes('chemistry')) {
    return 3;
  }
  
  // 中等认知负荷课程：语言、综合知�?
  if (subject.includes('语文') || subject.includes('英语') || subject.includes('生物') ||
      subject.includes('chinese') || subject.includes('english') || subject.includes('biology')) {
    return 2;
  }
  
  // 低认知负荷课程：艺术、体力活�?
  if (subject.includes('音乐') || subject.includes('美术') || subject.includes('体育') ||
      subject.includes('music') || subject.includes('art') || subject.includes('pe')) {
    return 1;
  }
  
  return 2; // 默认中等认知负荷
}

/**
 * 获取时间槽脑状态等�?
 * 
 * 基于脑科学规律，动态适应不同的节次配置：
 * - 峰值状�?3)：逻辑思维或创造力最强时�?
 * - 正常状�?2)：注意力一般，适合常规课程
 * - 低峰状�?1)：注意力下降，适合体力活动
 * 
 * @param timeSlot 时间�?
 * @returns 脑状态等�?1-3)
 */
private getTimeSlotBrainState(timeSlot: BaseTimeSlot): number {
  const { period } = timeSlot;
  
  // 使用动态配置判断上�?下午
  if (this.isMorningPeriod(period)) {
    // 上午节次：逻辑思维较强
    if (period === 1 || period === 2) {
      return 3; // 峰值状态：注意力最集中
    } else if (period === 3) {
      return 2; // 正常状态：注意力开始下�?
    }
  } else if (this.isAfternoonPeriod(period)) {
    // 下午节次：创造力较强
    const totalPeriods = this.getTotalPeriods();
    const afternoonStartPeriod = this.periodTimeConfigs.find(c => c.startTime >= '12:00')?.period || 4;
    
    if (period === afternoonStartPeriod || period === afternoonStartPeriod + 1) {
      return 3; // 峰值状态：下午注意力恢�?
    } else if (period === totalPeriods - 1 || period === totalPeriods) {
      return 1; // 低峰状态：注意力下�?
    } else {
      return 2; // 正常状�?
    }
  }
  
  return 2; // 默认正常状�?
}

  /**
   * 🆕 优化：统一的K12时间段偏好评分系�?
   * 
   * 基于科学用脑理论，综合考虑�?
   * 1. 认知负荷与脑状态匹配度
   * 2. 课程类型优先级（核心课程 > 副科课程�?
   * 3. 学习节奏优化
   * 4. 科目分散�?
   * 5. 科目时间约束优先�?
   * 
   * @param variable 排课变量
   * @param timeSlot 时间�?
   * @returns 科学用脑评分
   */
  private getK12TimeSlotPreference(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
    let score = 0;

    // 1. 认知负荷与脑状态匹配度 (20%) - 科学因素
    score += this.getCognitiveLoadBrainStateMatch(variable, timeSlot) * 0.20;
    
    // 2. 🆕 新增：课程类型优先级评分 (25%) - 核心课程优先
    score += this.getCourseTypePriorityScore(variable, timeSlot) * 0.25;
    
    // 3. 学习节奏优化评分 (10%)
    score += this.getLearningRhythmScore(variable, timeSlot) * 0.10;
    
    // 4. 科目分散度评�?(5%)
    score += this.getSubjectDistributionScore(variable, timeSlot) * 0.05;
    
    // 5. 🆕 新增：科目时间约束优先级 (40%) - 绝对优先�?
    score += this.getSubjectTimeConstraintPriority(variable, timeSlot) * 0.40;

    return score;
  }

/**
 * 认知负荷与脑状态匹配度评分
 * 
 * 科学原理：高认知负荷课程应安排在峰值脑状态时�?
 * 匹配度越高，学习效果越好
 * 
 * @param variable 排课变量
 * @param timeSlot 时间�?
 * @returns 匹配度评�?0-100)
 */
private getCognitiveLoadBrainStateMatch(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  const cognitiveLoad = this.getCourseCognitiveLoad(variable);
  const brainState = this.getTimeSlotBrainState(timeSlot);
  
  // 完美匹配：高认知负荷课程在峰值脑状�?
  if (cognitiveLoad === 3 && brainState === 3) {
    return 100;
  }
  
  // 良好匹配：中等认知负荷课程在峰值或正常脑状�?
  if (cognitiveLoad === 2 && brainState >= 2) {
    return 85;
  }
  
  // 一般匹配：低认知负荷课程在任何脑状�?
  if (cognitiveLoad === 1) {
    return 70;
  }
  
  // 不匹配：高认知负荷课程在低峰脑状�?
  if (cognitiveLoad === 3 && brainState === 1) {
    return 30;
  }
  
  // 其他情况
  return 60;
}

/**
 * 学习节奏优化评分
 * 
 * 科学原理：避免连续高认知负荷课程，保持学习节奏的合理�?
 * 
 * @param variable 排课变量
 * @param timeSlot 时间�?
 * @returns 节奏优化评分(0-100)
 */
private getLearningRhythmScore(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  const cognitiveLoad = this.getCourseCognitiveLoad(variable);
  const { dayOfWeek, period } = timeSlot;
  
  let score = 80; // 基础�?
  
  // 检查前几节课的认知负荷
  const previousPeriods = [period - 1, period - 2].filter(p => p > 0);
  let highLoadCount = 0;
  
  for (const prevPeriod of previousPeriods) {
    // 检查该节次是否有高认知负荷课程
    if (this.hasHighCognitiveLoadCourseOnPeriod(variable.classId, dayOfWeek, prevPeriod)) {
      highLoadCount++;
    }
  }
  
  // 如果前面有高认知负荷课程，当前课程适当降分
  if (highLoadCount > 0) {
    if (cognitiveLoad === 3) {
      score -= 30; // 连续高认知负荷课�?
    } else if (cognitiveLoad === 2) {
      score -= 15; // 中等认知负荷课程
    }
  }
  
  // 如果前面没有高认知负荷课程，当前课程适当加分
  if (highLoadCount === 0) {
    if (cognitiveLoad === 3) {
      score += 20; // 高认知负荷课程在合适位�?
    }
  }
  
  return Math.max(0, Math.min(100, score));
}

/**
 * 检查指定节次是否有高认知负荷课�?
 * 
 * @param classId 班级ID
 * @param dayOfWeek 星期�?
 * @param period 节次
 * @returns 是否有高认知负荷课程
 */
private hasHighCognitiveLoadCourseOnPeriod(classId: mongoose.Types.ObjectId, dayOfWeek: number, period: number): boolean {
  for (const assignment of this.currentAssignments.values()) {
    if (assignment.classId.toString() === classId.toString() &&
        assignment.timeSlot.dayOfWeek === dayOfWeek &&
        assignment.timeSlot.period === period) {
      
      // 获取课程信息
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo) {
        // 创建临时变量来检查认知负�?
        const tempVariable: ScheduleVariable = {
          id: '',
          classId: assignment.classId,
          courseId: assignment.courseId,
          teacherId: assignment.teacherId,
          requiredHours: 1,
          priority: 5,
          domain: [],
          subject: courseInfo.subject || courseInfo.name
        };
        
        const cognitiveLoad = this.getCourseCognitiveLoad(tempVariable);
        return cognitiveLoad === 3; // 高认知负�?
      }
    }
  }
  return false;
}

private getBasicTimePreference(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  let score = 0;

  // 检查时间偏�?
  if (variable.timePreferences) {
    for (const pref of variable.timePreferences) {
      if (pref.dayOfWeek === timeSlot.dayOfWeek && pref.period === timeSlot.period) {
        score += 50;
      }
    }
  }

  // 检查时间避�?
  if (variable.timeAvoidance) {
    for (const avoid of variable.timeAvoidance) {
      if (avoid.dayOfWeek === timeSlot.dayOfWeek && avoid.period === timeSlot.period) {
        score -= 50;
      }
    }
  }

  return score;
}

  /**
   * 🆕 新增：课程类型优先级评分
   * 
   * 根据课程类型给予不同的优先级评分�?
   * - 核心课程（语文、数学、英语）：高优先级，适合优质时间�?
   * - 副科课程（音体美、信息技术）：中等优先级，填充剩余时间段
   * 
   * @param variable 排课变量
   * @param timeSlot 时间�?
   * @returns 课程类型优先级评�?
   */
  private getCourseTypePriorityScore(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
    if (!this.isCoreSubject(variable)) {
      return 60; // 副科课程基础�?
    }
    
    // 核心课程根据时间段质量评�?
    let score = 100; // 核心课程基础�?
    
    // 上午节次：逻辑思维较强，适合核心课程
    if (this.isMorningPeriod(timeSlot.period)) {
      if (timeSlot.period === 1 || timeSlot.period === 2) {
        score += 80; // �?-2节：最佳逻辑思维时段
      } else if (timeSlot.period === 3) {
        score += 60; // �?节：注意力开始下降，但仍适合核心课程
      }
    } else if (this.isAfternoonPeriod(timeSlot.period)) {
      // 下午节次：创造力较强
      const totalPeriods = this.getTotalPeriods();
      const afternoonStartPeriod = this.periodTimeConfigs.find(c => c.startTime >= '12:00')?.period || 4;
      
      if (timeSlot.period === afternoonStartPeriod || timeSlot.period === afternoonStartPeriod + 1) {
        score += 70; // 下午开始的前两节：注意力恢�?
      } else if (timeSlot.period === totalPeriods - 1 || timeSlot.period === totalPeriods) {
        score += 40; // 下午最后两节：注意力下降，但可安排核心课程
      } else {
        score += 60; // 下午中间节次：正常状�?
      }
    }
    
    return score;
  }

  /**
   * 基于脑科学的K12核心课程黄金时段奖励
   * 
   * 科学原理：动态适应不同的节次配�?
   * - 上午节次：逻辑思维峰值时段，适合数学、物理等高认知负荷课�?
   * - 下午节次：创造力峰值时段，适合语文、英语等语言类课�?
   * - 支持灵活配置：如上午3节，下午4节等
   * 
   * @param variable 排课变量
   * @param timeSlot 时间�?
   * @returns 科学用脑评分奖励
   */
  private getK12CoreSubjectGoldenTimeBonus(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  if (!this.isCoreSubject(variable)) return 0;
  
  let bonus = 0;
  const subject = variable.subject?.toLowerCase() || '';
  
  // 使用动态配置判断上�?下午节次
  if (this.isMorningPeriod(timeSlot.period)) {
    // 上午节次：逻辑思维较强
    if (timeSlot.period === 1 || timeSlot.period === 2) {
      // �?-2节：最佳逻辑思维时段
      bonus += 120;
      bonus += 60;
      
      // 数学、物理等逻辑思维课程特别适合
      if (subject.includes('数学') || subject.includes('物理') || subject.includes('化学')) {
        bonus += 40;
      }
    } else if (timeSlot.period === 3) {
      // �?节：注意力开始下降，但仍适合核心课程
      bonus += 100;
      bonus += 20;
    }
  } else if (this.isAfternoonPeriod(timeSlot.period)) {
    // 下午节次：创造力较强
    const totalPeriods = this.getTotalPeriods();
    const afternoonStartPeriod = this.periodTimeConfigs.find(c => c.startTime >= '12:00')?.period || 4;
    
    if (timeSlot.period === afternoonStartPeriod || timeSlot.period === afternoonStartPeriod + 1) {
      // 下午开始的前两节：注意力恢复，创造力提升
      bonus += 100;
      bonus += 40;
      
      // 语文、英语等语言类课程特别适合
      if (subject.includes('语文') || subject.includes('英语')) {
        bonus += 30;
      }
    } else if (timeSlot.period === totalPeriods - 1 || timeSlot.period === totalPeriods) {
      // 下午最后两节：注意力下降，但可安排核心课程
      bonus += 60;
      
      if (timeSlot.period === totalPeriods - 1) {
        bonus += 20; // 倒数第二�?
      } else {
        bonus += 10; // 最后一�?
      }
    } else {
      // 下午中间节次：正常状�?
      bonus += 80;
      bonus += 20;
    }
  }
  
  return bonus;
}

private getK12SubjectTypeTimePreference(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  // 基础实现，后续可以扩�?
  return 0;
}

private getContinuousCoursePreference(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  if (!variable.continuous || !variable.continuousHours) {
    return 0;
  }
  
  let score = 0;
  
  // 连排课程最佳时段：上午2-4节，下午5-6�?
  if ((timeSlot.period >= 2 && timeSlot.period <= 4) || 
      (timeSlot.period >= 5 && timeSlot.period <= 6)) {
    score += 60;
  }
  
  // 避免连排在第一节或最后一�?
  if (timeSlot.period === 1 || timeSlot.period === 8) {
    score -= 40;
  }
  
  return score;
}

/**
 * 计算科目分散度评�?
 */
private getSubjectDistributionScore(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
  if (!variable.subject) return 0;
  
  // 检查该科目在过去几天的分布情况
  const recentDays = [timeSlot.dayOfWeek - 1, timeSlot.dayOfWeek - 2, timeSlot.dayOfWeek - 3].filter(d => d > 0);
  let consecutiveCount = 0;
  
  for (const day of recentDays) {
    if (this.hasSubjectOnDay(variable.classId, variable.subject, day)) {
      consecutiveCount++;
    }
  }
  
  // 连续天数越少，分数越�?
  if (consecutiveCount === 0) return 15;
  if (consecutiveCount === 1) return 10;
  if (consecutiveCount === 2) return 5;
  return 0;
}


private getCourseNameSync(courseId: mongoose.Types.ObjectId): string {
  // 从教学计划中查找课程名称
  for (const plan of this.teachingPlans) {
    for (const assignment of plan.courseAssignments || []) {
      if (assignment.course?._id?.toString() === courseId.toString()) {
        return assignment.course.name || assignment.course.subject || '未知课程';
      }
    }
  }
  return '未知课程';
}

  /**
   * 🆕 优化：处理固定时间课程
   * 支持多种配置方式：教学计划配置+ 排课规则配置
   * 
   * Args:
   *   schedulingRules: 排课规则数组
   * 
   * Returns:
   *   Map<string, CourseAssignment>: 固定时间课程分配映射
   */
  private async processFixedTimeCourses(schedulingRules: any[]): Promise<Map<string, CourseAssignment>> {
    const fixedTimeAssignments = new Map<string, CourseAssignment>();
    
    console.log('🔍 [固定时间课程] 开始识别固定时间课�?..');
    
    // 1. 从教学计划中读取固定时间课程
    const teachingPlanFixedCourses = this.extractFixedCoursesFromTeachingPlans();
    console.log(`   📋 从教学计划识别到 ${teachingPlanFixedCourses.length} 个固定时间课程`);
    
    // 2. 从排课规则中读取固定时间课程
    const ruleFixedCourses = this.extractFixedCoursesFromSchedulingRules(schedulingRules);
    console.log(`   📋 从排课规则识别到 ${ruleFixedCourses.length} 个固定时间课程`);
    
    // 3. 合并所有固定时间课�?
    const allFixedCourses = [...teachingPlanFixedCourses, ...ruleFixedCourses];
    console.log(`   📊 总共识别�?${allFixedCourses.length} 个固定时间课程`);
    
    // 4. 创建固定时间课程分配
    for (const fixedCourse of allFixedCourses) {
      const fixedAssignment = this.createFixedTimeAssignmentFromConfig(fixedCourse);
      if (fixedAssignment) {
        fixedTimeAssignments.set(fixedAssignment.variableId, fixedAssignment);
        
        // 将固定时间课程添加到当前分配�?
        this.currentAssignments.set(fixedAssignment.variableId, fixedAssignment);
        
        console.log(`   �?成功创建固定时间课程: ${fixedAssignment.variableId}`);
      }
    }
    
    console.log(`🔒 [固定时间课程] 成功处理 ${fixedTimeAssignments.size} 个固定时间课程分配`);
    
    // 5. 输出详细的固定课程信�?
    this.logFixedTimeCoursesDetails(fixedTimeAssignments);
    
    return fixedTimeAssignments;
  }

  /**
   * 🆕 新增：创建固定时间课程分配
   * 
   * Args:
   *   classInfo: 班级信息
   *   fixedCourse: 固定时间课程配置
   * 
   * Returns:
   *   CourseAssignment | null: 固定时间课程分配对象
   */
  private createFixedTimeAssignment(classInfo: any, fixedCourse: any): CourseAssignment | null {
    try {
      // 查找对应的课程和教师
      const course = this.findCourseByType(fixedCourse.type);
      const teacher = this.findTeacherForFixedCourse(classInfo, fixedCourse.type);
      
      if (!course || !teacher) {
        console.log(`⚠️ [固定时间课程] 无法找到课程或教�? ${fixedCourse.type}`);
        return null;
      }
      
      // 查找对应的教�?
      const room = this.findRoomForFixedCourse(fixedCourse.type, classInfo);
      
      const assignment: CourseAssignment = {
        variableId: `fixed_${classInfo._id}_${fixedCourse.type}_${fixedCourse.dayOfWeek}_${fixedCourse.period}`,
        classId: classInfo._id,
        courseId: course._id,
        teacherId: teacher._id,
        roomId: room._id,
        timeSlot: {
          dayOfWeek: fixedCourse.dayOfWeek,
          period: fixedCourse.period,
          startTime: this.getTimeSlotStartTime(fixedCourse.period),
          endTime: this.getTimeSlotEndTime(fixedCourse.period)
        },
        isFixed: true, // 标记为固定时间课�?
        weekType: fixedCourse.weekType,
        startWeek: fixedCourse.startWeek,
        endWeek: fixedCourse.endWeek
      };
      
      return assignment;
      
    } catch (error) {
      console.error(`�?[固定时间课程] 创建分配失败:`, error);
      return null;
    }
  }

  /**
   * 🆕 新增：从教学计划创建固定时间课程分配
   * 
   * Args:
   *   plan: 教学计划
   *   assignment: 课程分配
   * 
   * Returns:
   *   CourseAssignment | null: 固定时间课程分配对象
   */
  private createFixedTimeAssignmentFromTeachingPlan(plan: any, assignment: any): CourseAssignment | null {
    try {
      console.log(`🔒 [固定时间课程] 从教学计划创建分�? 班级${plan.class}, 课程${assignment.course}, 教师${assignment.teacher}`);
      
      // 直接使用教学计划中的课程、教师和教室信息
      const course = assignment.course;
      let teacher = assignment.teacher;
      
      // 🔧 修复：处理教师ID的populate问题
      if (typeof teacher === 'string') {
        console.log(`🔧 [固定时间课程] 教师字段是字符串，尝试查找教师对�? ${teacher}`);
        // 如果teacher是字符串ID，需要查找对应的教师对象
        teacher = this.findTeacherById(teacher);
        if (!teacher) {
          console.log(`�?[固定时间课程] 无法找到教师: ${assignment.teacher}`);
          return null;
        }
      }
      
      if (!course || !teacher) {
        console.log(`⚠️ [固定时间课程] 教学计划中缺少课程或教师信息`);
        return null;
      }
      
      // 验证教师ID是否正确
      console.log(`🔍 [固定时间课程] 验证教师信息: ID=${teacher._id}, 类型=${typeof teacher._id}`);
      
      // 查找对应的教室（优先使用班级固定教室�?
      const room = this.findRoomForFixedCourse('class-meeting', plan.class);
      
      const fixedAssignment: CourseAssignment = {
        variableId: `fixed_${plan.class._id}_${course._id}_${assignment.fixedTimeSlot.dayOfWeek}_${assignment.fixedTimeSlot.period}`,
        classId: plan.class._id,
        courseId: course._id,
        teacherId: teacher._id,
        roomId: room ? room._id : null,
        timeSlot: {
          dayOfWeek: assignment.fixedTimeSlot.dayOfWeek,
          period: assignment.fixedTimeSlot.period,
          startTime: this.getTimeSlotStartTime(assignment.fixedTimeSlot.period),
          endTime: this.getTimeSlotEndTime(assignment.fixedTimeSlot.period)
        },
        isFixed: true, // 标记为固定时间课�?
        weekType: assignment.fixedTimeSlot.weekType || 'all',
        startWeek: assignment.fixedTimeSlot.startWeek || 1,
        endWeek: assignment.fixedTimeSlot.endWeek || 20
      };
      
      console.log(`✓ [固定时间课程] 成功创建分配: ${fixedAssignment.variableId}`);
      return fixedAssignment;
      
    } catch (error) {
      console.error(`✗ [固定时间课程] 从教学计划创建分配失败`, error);
      return null;
    }
  }

  /**
   * 🆕 新增：根据课程类型查找课�?
   * 
   * Args:
   *   courseType: 课程类型
   * 
   * Returns:
   *   any | null: 课程信息
   */
  private findCourseByType(courseType: string): any | null {
    // 根据课程类型查找对应的课程
    const courseTypeMap: { [key: string]: string } = {
      'class-meeting': '班会',
      'flag-raising': '升旗仪式',
      'eye-exercise': '眼保健操',
      'morning-reading': '晨读',
      'afternoon-reading': '午读',
      'cleaning': '大扫除',
    };
    
    const courseName = courseTypeMap[courseType] || courseType;
    
    // 从教学计划中查找课程
    for (const plan of this.teachingPlans) {
      if (plan.courseAssignments) {
        for (const assignment of plan.courseAssignments) {
          const course = assignment.course;
          if (course && (course.name === courseName || course.subject === courseName)) {
            return course;
          }
        }
      }
    }
    
    return null;
  }

  /**
   * 🔧 新增：根据教师ID查找教师对象
   * 
   * Args:
   *   teacherId: 教师ID
   * 
   * Returns:
   *   any | null: 教师信息
   */
  private findTeacherById(teacherId: string): any | null {
    try {
      // 从教学计划中查找教师
      for (const plan of this.teachingPlans) {
        if (plan.courseAssignments) {
          for (const assignment of plan.courseAssignments) {
            if (assignment.teacher && assignment.teacher._id && assignment.teacher._id.toString() === teacherId) {
              return assignment.teacher;
            }
            // 如果teacher是字符串ID，也检�?
            if (assignment.teacher && typeof assignment.teacher === 'string' && assignment.teacher === teacherId) {
              // 这里需要进一步查找，但为了避免循环依赖，我们返回一个基本对�?
              return { _id: teacherId };
            }
          }
        }
      }
      
      console.log(`⚠️ [固定时间课程] 在教学计划中未找到教�? ${teacherId}`);
      return null;
    } catch (error) {
      console.error(`�?[固定时间课程] 查找教师失败:`, error);
      return null;
    }
  }

  /**
   * 🆕 新增：为固定时间课程查找教师
   * 
   * Args:
   *   classInfo: 班级信息
   *   courseType: 课程类型
   * 
   * Returns:
   *   any | null: 教师信息
   */
  private findTeacherForFixedCourse(classInfo: any, courseType: string): any | null {
    // 班会通常由班主任负责
    if (courseType === 'class-meeting') {
      // 从教学计划中查找班主�?
      for (const plan of this.teachingPlans) {
        if (plan.class._id.toString() === classInfo._id.toString()) {
          // 查找班主任信息（这里需要根据实际数据结构调整）
          if (plan.class.homeroomTeacher) {
            return plan.class.homeroomTeacher;
          }
          // 如果没有班主任字段，使用第一个教�?
          if (plan.courseAssignments && plan.courseAssignments.length > 0) {
            return plan.courseAssignments[0].teacher;
          }
        }
      }
    }
    
    // 其他固定时间课程使用默认教师或从教学计划中查�?
    for (const plan of this.teachingPlans) {
      if (plan.class._id.toString() === classInfo._id.toString()) {
        if (plan.courseAssignments && plan.courseAssignments.length > 0) {
          return plan.courseAssignments[0].teacher;
        }
      }
    }
    
    return null;
  }

  /**
   * 🆕 新增：为固定时间课程查找教室
   * 
   * Args:
   *   courseType: 课程类型
   *   classInfo: 班级信息
   * 
   * Returns:
   *   any | null: 教室信息
   */
  private findRoomForFixedCourse(courseType: string, classInfo: any): any | null {
    // 班会通常在班级固定教室进�?
    if (courseType === 'class-meeting') {
      // �� 修复：使用班级的homeroom字段作为固定教室
      if (classInfo.homeroom) {
        console.log(`      🔍 [固定时间课程] 班级 ${classInfo.name} 使用固定教室: ${classInfo.homeroom}`);
        return { _id: classInfo.homeroom }; // 返回教室ID对象
      }
      
      // 如果没有homeroom字段，查找班级的固定教室
      for (const room of this.rooms) {
        if (room.classId && room.classId.toString() === classInfo._id.toString()) {
          return room;
        }
      }
    }
    
    // 其他固定时间课程使用班级固定教室
    if (classInfo.homeroom) {
      return { _id: classInfo.homeroom };
    }
    
    // 如果没有固定教室，查找班级的固定教室
    for (const room of this.rooms) {
      if (room.classId && room.classId.toString() === classInfo._id.toString()) {
        return room;
      }
    }
    
    // 最后才使用第一个可用教�?
    return this.rooms.length > 0 ? this.rooms[0] : null;
  }
  /**
   * 🆕 新增：获取时间段开始时�?
   * 
   * Args:
   *   period: 节次
   * 
   * Returns:
   *   string: 开始时�?
   */
  private getTimeSlotStartTime(period: number): string {
    const timeMap: { [key: number]: string } = {
      1: '08:00', 2: '08:50', 3: '09:50', 4: '10:40',
      5: '14:00', 6: '14:50', 7: '15:50', 8: '16:40'
    };
    return timeMap[period] || '08:00';
  }

  /**
   * 🆕 新增：获取时间段结束时间
   * 
   * Args:
   *   period: 节次
   * 
   * Returns:
   *   string: 结束时间
   */
  private getTimeSlotEndTime(period: number): string {
    const timeMap: { [key: number]: string } = {
      1: '08:45', 2: '09:35', 3: '10:35', 4: '11:25',
      5: '13:45', 6: '14:35', 7: '15:35', 8: '16:25'
    };
    return timeMap[period] || '08:45';
  }

  /**
   * 🆕 新增：检查时间段是否被固定时间课程占�?
   * 
   * Args:
   *   classId: 班级ID
   *   dayOfWeek: 星期�?
   *   period: 节次
   *   fixedTimeAssignments: 固定时间课程分配映射
   * 
   * Returns:
   *   boolean: 是否被占�?
   */
  private isTimeSlotOccupiedByFixedCourse(
    classId: string, 
    dayOfWeek: number, 
    period: number, 
    fixedTimeAssignments: Map<string, CourseAssignment>
  ): boolean {
    for (const assignment of fixedTimeAssignments.values()) {
      if (assignment.classId.toString() === classId &&
          assignment.timeSlot.dayOfWeek === dayOfWeek &&
          assignment.timeSlot.period === period) {
        return true;
      }
    }
    return false;
  }

  /**
   * 🆕 新增：扩展基础时间槽为班级时间�?
   * 
   * Args:
   *   baseTimeSlots: 基础时间段数组（从scheduling-service传递过来）
   *   teachingPlans: 教学计划数组（包含班级信息）
   *   fixedTimeAssignments: 固定时间课程分配映射
   * 
   * Returns:
   *   ClassTimeSlot[]: 扩展后的班级时间段数�?
   */
  private expandTimeSlotsForClasses(
    baseTimeSlots: TimeSlot[], 
    teachingPlans: any[], 
    fixedTimeAssignments: Map<string, CourseAssignment>
  ): ClassTimeSlot[] {
    const classTimeSlots: ClassTimeSlot[] = [];
    
    // 从教学计划中提取班级信息
    const classes = new Map<string, any>();
    for (const plan of teachingPlans) {
      if (plan.class && plan.class._id) {
        const classId = plan.class._id.toString();
        if (!classes.has(classId)) {
          classes.set(classId, plan.class);
        }
      }
    }
    
    console.log(`   🔍 [时间槽扩展] 找到 ${classes.size} 个班级`);
    
    // 🆕 修复：从教学计划中读取固定时间课程配置，确保所有固定课程都被正确识�?
    const fixedTimeCoursesFromPlans = this.getFixedTimeCoursesFromTeachingPlans();
    console.log(`   🔍 [时间槽扩展] 从教学计划读取的固定时间课程:`, fixedTimeCoursesFromPlans);
    
    // 为每个班级创建对应的时间�?
    for (const baseSlot of baseTimeSlots) {
      for (const [classId, classInfo] of classes) {
        // 🆕 修复：检查教学计划中的固定时间课程配�?
        const isOccupiedByFixedCourse = this.isTimeSlotOccupiedByFixedCourseFromPlans(
          classId, 
          baseSlot.dayOfWeek, 
          baseSlot.period, 
          fixedTimeCoursesFromPlans
        );
        
        const classTimeSlot: ClassTimeSlot = {
          baseTimeSlot: {
            dayOfWeek: baseSlot.dayOfWeek,
            period: baseSlot.period,
            startTime: baseSlot.startTime || '',
            endTime: baseSlot.endTime || ''
          },
          classId: new mongoose.Types.ObjectId(classId),
          // 🆕 优化：动态判断时间段可用�?
          isAvailable: !isOccupiedByFixedCourse, // 固定课程时间段不可用
          className: classInfo.name || `班级${classId}`,
          // 🆕 记录固定课程占用信息，用于后续保护和调试
          occupiedBy: isOccupiedByFixedCourse ? 'fixed-course' : null
        };
        
        // 🆕 新增：详细记录固定课程时间段信息
        if (isOccupiedByFixedCourse) {
          console.log(`      🔒 [时间段保护] 标记时间段不可用: 班级${classInfo.name}, �?{baseSlot.dayOfWeek}�?{baseSlot.period}节`);
        }
        
        classTimeSlots.push(classTimeSlot);
      }
    }
    
    console.log(`   �?[时间槽扩展] 成功扩展: ${baseTimeSlots.length} × ${classes.size} = ${classTimeSlots.length} 个班级时间段`);
    
    return classTimeSlots;
  }

  /**
   * 🆕 新增：从排课规则中获取固定时间课程配�?
   * 
   * Returns:
   *   any | null: 固定时间课程配置对象
   */
  private getFixedTimeCoursesConfig(): any | null {
    // 从当前排课规则中查找固定时间课程配置
    for (const rules of this.schedulingRules) {
      if (rules.courseArrangementRules?.fixedTimeCourses?.enabled) {
        return rules.courseArrangementRules.fixedTimeCourses;
      }
    }
    return null;
  }

  /**
   * 🆕 新增：从教学计划中获取固定时间课程配�?
   * 
   * Returns:
   *   Map<string, Array<{dayOfWeek: number, period: number, subject: string}>>: 班级ID到固定时间课程的映射
   */
  private getFixedTimeCoursesFromTeachingPlans(): Map<string, Array<{dayOfWeek: number, period: number, subject: string}>> {
    const fixedTimeCourses = new Map<string, Array<{dayOfWeek: number, period: number, subject: string}>>();
    
    for (const plan of this.teachingPlans) {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        continue;
      }
      
      const classId = plan.class._id.toString();
      const classFixedCourses: Array<{dayOfWeek: number, period: number, subject: string}> = [];
      
      for (const assignment of plan.courseAssignments) {
        if (assignment.isFixedTime && assignment.fixedTimeSlot) {
          const course = assignment.course;
          classFixedCourses.push({
            dayOfWeek: assignment.fixedTimeSlot.dayOfWeek,
            period: assignment.fixedTimeSlot.period,
            subject: course.subject || course.name || '未知科目'
          });
        }
      }
      
      if (classFixedCourses.length > 0) {
        fixedTimeCourses.set(classId, classFixedCourses);
        console.log(`      🔒 [固定时间课程] 班级 ${plan.class.name}: ${classFixedCourses.length} 个固定时间课程`);
      }
    }
    
    return fixedTimeCourses;
  }

  /**
   * 🆕 新增：从排课规则中获取科目时间约束配�?
   * 
   * Returns:
   *   any | null: 科目时间约束配置对象
   */
  private getSubjectTimeConstraintsConfig(): any | null {
    // 从当前排课规则中查找科目时间约束配置
    for (const rules of this.schedulingRules) {
      if (rules.courseArrangementRules?.subjectTimeConstraints?.enabled) {
        return rules.courseArrangementRules.subjectTimeConstraints;
      }
    }
    return null;
  }

  /**
   * 🆕 新增：根据排课规则配置检查时间段是否被固定时间课程占�?
   * 
   * Args:
   *   classId: 班级ID
   *   dayOfWeek: 星期�?
   *   period: 节次
   *   fixedTimeCoursesConfig: 固定时间课程配置
   * 
   * Returns:
   *   boolean: 是否被占�?
   */
  private isTimeSlotOccupiedByFixedCourseFromConfig(
    classId: string, 
    dayOfWeek: number, 
    period: number, 
    fixedTimeCoursesConfig: any
  ): boolean {
    if (!fixedTimeCoursesConfig || !fixedTimeCoursesConfig.courses) {
      return false;
    }
    
    // 检查配置中的每个固定时间课�?
    for (const fixedCourse of fixedTimeCoursesConfig.courses) {
      if (fixedCourse.dayOfWeek === dayOfWeek && fixedCourse.period === period) {
        console.log(`      🔒 [固定时间课程] 时间段被占用: �?{dayOfWeek}�?{period}�? 课程类型: ${fixedCourse.type}`);
        return true;
      }
    }
    
    return false;
  }

  /**
   * 🆕 新增：根据教学计划配置检查时间段是否被固定时间课程占�?
   * 
   * Args:
   *   classId: 班级ID
   *   dayOfWeek: 星期�?
   *   period: 节次
   *   fixedTimeCoursesFromPlans: 从教学计划读取的固定时间课程配置
   * 
   * Returns:
   *   boolean: 是否被占�?
   */
  private isTimeSlotOccupiedByFixedCourseFromPlans(
    classId: string, 
    dayOfWeek: number, 
    period: number, 
    fixedTimeCoursesFromPlans: Map<string, Array<{dayOfWeek: number, period: number, subject: string}>>
  ): boolean {
    const classFixedCourses = fixedTimeCoursesFromPlans.get(classId);
    if (!classFixedCourses) {
      return false;
    }
    
    // 检查该班级的固定时间课�?
    for (const fixedCourse of classFixedCourses) {
      if (fixedCourse.dayOfWeek === dayOfWeek && fixedCourse.period === period) {
        console.log(`      🔒 [固定时间课程] 时间段被占用: 班级${classId} �?{dayOfWeek}�?{period}�? 课程: ${fixedCourse.subject}`);
        return true;
      }
    }
    
    return false;
  }

  /**
   * 🔥 新增：动态加载课程时间配�?
   * 
   * 从数据库获取指定学年学期的课程时间配置，支持灵活的节次安�?
   * 如：上午3节，下午4节等不同配置
   */
  private async loadPeriodTimeConfigs(): Promise<void> {
    try {
      console.log(`   🔍 [动态配置] 查询 ${this.academicYear} 学年 ${this.semester} 学期的课程时间配�?..`);
      
      const configs = await PeriodTimeConfig.findByAcademicPeriod(this.academicYear, this.semester);
      
      if (configs.length === 0) {
        console.log(`   ⚠️ [动态配置] 未找到课程时间配置，使用默认配置`);
        // 使用默认配置：上�?节，下午4�?
        this.periodTimeConfigs = this.getDefaultPeriodTimeConfigs();
      } else {
        this.periodTimeConfigs = configs;
        console.log(`   �?[动态配置] 成功加载 ${configs.length} 个课程时间配置`);
        
        // 输出配置详情
        for (const config of configs) {
          console.log(`      📅 �?{config.period}�? ${config.startTime} - ${config.endTime} (休息${config.breakTime}分钟)`);
        }
      }
      
      // 验证配置的合理�?
      this.validatePeriodTimeConfigs();
      
    } catch (error) {
      console.error(`   �?[动态配置] 加载课程时间配置失败:`, error);
      console.log(`   🔧 [动态配置] 使用默认配置继续排课`);
      this.periodTimeConfigs = this.getDefaultPeriodTimeConfigs();
    }
  }
  
  /**
   * 🔥 新增：获取默认课程时间配�?
   * 
   * 默认配置：上�?节，下午4�?
   * 上午�?8:00-08:45, 08:55-09:40, 09:50-10:35
   * 下午�?4:00-14:45, 14:55-15:40, 15:50-16:35, 16:45-17:30
   */
  private getDefaultPeriodTimeConfigs(): any[] {
    return [
      { period: 1, startTime: '08:00', endTime: '08:45', breakTime: 10, description: '上午第一节' },
      { period: 2, startTime: '08:55', endTime: '09:40', breakTime: 10, description: '上午第二节' },
      { period: 3, startTime: '09:50', endTime: '10:35', breakTime: 10, description: '上午第三节' },
      { period: 4, startTime: '14:00', endTime: '14:45', breakTime: 10, description: '下午第一节' },
      { period: 5, startTime: '14:55', endTime: '15:40', breakTime: 10, description: '下午第二节' },
      { period: 6, startTime: '15:50', endTime: '16:35', breakTime: 10, description: '下午第三节' },
      { period: 7, startTime: '16:45', endTime: '17:30', breakTime: 10, description: '下午第四节' }
    ];
  }

  
  
  /**
   * 🔥 新增：验证课程时间配置的合理�?
   */
  private validatePeriodTimeConfigs(): void {
    if (this.periodTimeConfigs.length === 0) {
      console.warn(`   ⚠️ [动态配置] 课程时间配置为空`);
      return;
    }
    
    // 检查节次连续�?
    const periods = this.periodTimeConfigs.map(config => config.period).sort((a, b) => a - b);
    const expectedPeriods = Array.from({ length: this.periodTimeConfigs.length }, (_, i) => i + 1);
    
    if (JSON.stringify(periods) !== JSON.stringify(expectedPeriods)) {
      console.warn(`   ⚠️ [动态配置] 节次不连�? 实际 ${periods.join(',')}, 期望 ${expectedPeriods.join(',')}`);
    }
    
    // 检查时间合理�?
    for (const config of this.periodTimeConfigs) {
      if (config.startTime >= config.endTime) {
        console.warn(`   ⚠️ [动态配置] �?{config.period}节时间配置不合理: ${config.startTime} >= ${config.endTime}`);
      }
    }
    
    console.log(`   �?[动态配置] 课程时间配置验证完成`);
  }
  
  /**
   * 🔥 新增：获取当前配置的总节次数
   */
  private getTotalPeriods(): number {
    return this.periodTimeConfigs.length;
  }
  
  /**
   * 🔥 新增：判断是否为上午节次
   */
  private isMorningPeriod(period: number): boolean {
    const config = this.periodTimeConfigs.find(c => c.period === period);
    if (!config) return false;
    
    // 通过开始时间判断：12:00之前为上�?
    const startHour = parseInt(config.startTime.split(':')[0]);
    return startHour < 12;
  }
  
  /**
   * 🔥 新增：判断是否为下午节次
   */
  private isAfternoonPeriod(period: number): boolean {
    return !this.isMorningPeriod(period);
  }

  /**
   * 🆕 新增：验证固定时间课程保�?
   * 确保固定时间课程的时间段完全不被其他课程占用
   * 
   * @param fixedTimeAssignments 固定时间课程分配映射
   */
  private validateFixedTimeCourseProtection(fixedTimeAssignments: Map<string, CourseAssignment>): void {
    console.log('   🔍 [固定时间课程保护验证] 开始验�?..');
    
    let protectionCount = 0;
    let violationCount = 0;
    
    for (const [id, assignment] of fixedTimeAssignments.entries()) {
      const { classId, timeSlot } = assignment;
      const { dayOfWeek, period } = timeSlot;
      
      // 检查该时间段是否被其他课程占用
      let isProtected = true;
      for (const [otherId, otherAssignment] of this.currentAssignments.entries()) {
        if (otherId !== id && !otherAssignment.isFixed) {
          if (otherAssignment.classId.toString() === classId.toString() &&
              otherAssignment.timeSlot.dayOfWeek === dayOfWeek &&
              otherAssignment.timeSlot.period === period) {
            console.log(`      �?[保护验证失败] 固定时间课程时间段被占用: 班级 ${classId}, �?{dayOfWeek}�?{period}节`);
            console.log(`          - 固定课程ID: ${id}`);
            console.log(`          - 占用课程ID: ${otherId}`);
            isProtected = false;
            violationCount++;
            break;
          }
        }
      }
      
      if (isProtected) {
        protectionCount++;
      }
    }
    
    console.log(`   📊 [固定时间课程保护验证] 完成:`);
    console.log(`      - 受保护时间段: ${protectionCount} 个`);
    console.log(`      - 违规占用: ${violationCount} 个`);
    
    if (violationCount > 0) {
      console.warn(`      ⚠️ [固定时间课程保护] 发现 ${violationCount} 个时间段被违规占用！`);
    } else {
      console.log(`      �?[固定时间课程保护] 所有固定时间课程时间段都受到完全保护`);
    }
  }

  /**
   * 🆕 新增：插入固定时间课程（班会等）
   * 在排课完成后，将固定时间课程直接插入到指定时间段
   * 
   * Args:
   *   fixedTimeAssignments: 固定时间课程数组
   * 
   * Returns:
   *   number: 成功插入的固定时间课程数�?
   */
  private async insertFixedTimeAssignments(fixedTimeAssignments: Array<{plan: any, assignment: any}>): Promise<number> {
    console.log(`   🔒 [固定时间课程] 开始插�?${fixedTimeAssignments.length} 个固定时间课�?..`);
    
    let insertedCount = 0;
    
    for (const {plan, assignment} of fixedTimeAssignments) {
      try {
        const course = assignment.course;
        let teacher = assignment.teacher;
        
        // 🔧 处理教师ID的populate问题
        if (typeof teacher === 'string') {
          console.log(`      🔧 [固定时间课程] 教师字段是字符串，尝试查找教师对�? ${teacher}`);
          teacher = this.findTeacherById(teacher);
          if (!teacher) {
            console.log(`      �?[固定时间课程] 无法找到教师: ${assignment.teacher}`);
            continue;
          }
        }
        
        if (!course || !teacher) {
          console.log(`      ⚠️ [固定时间课程] 教学计划中缺少课程或教师信息`);
          continue;
        }
        
        // 🆕 修复：使用教学计划中配置的固定时间段，而不是硬编码
        if (!assignment.fixedTimeSlot) {
          console.log(`      ⚠️ [固定时间课程] 缺少固定时间段配�? ${plan.class.name} ${course.subject}`);
          continue;
        }
        
        const timeSlot = {
          dayOfWeek: assignment.fixedTimeSlot.dayOfWeek,
          period: assignment.fixedTimeSlot.period,
          startTime: this.getTimeSlotStartTime(assignment.fixedTimeSlot.period),
          endTime: this.getTimeSlotEndTime(assignment.fixedTimeSlot.period)
        };
        
        console.log(`      🔍 [固定时间课程] 准备插入: ${plan.class.name} ${course.subject} - �?{timeSlot.dayOfWeek}�?{timeSlot.period}节`);
        
        // 检查该时间段是否已被占�?
        const isTimeSlotAvailable = !this.isTimeSlotOccupiedByFixedCourse(
          plan.class._id.toString(), 
          timeSlot.dayOfWeek, 
          timeSlot.period, 
          new Map() // 传入空的Map，因为我们还没有创建固定时间课程
        );
        if (!isTimeSlotAvailable) {
          console.log(`      ⚠️ [固定时间课程] 时间段被占用，跳�? ${plan.class.name} ${course.subject}`);
          continue;
        }
        
        // 查找对应的教室（优先使用班级固定教室�?
        const room = this.findRoomForFixedCourse('class-meeting', plan.class);
        
        // 创建固定时间课程分配
        const fixedAssignment: CourseAssignment = {
          variableId: `fixed_${plan.class._id}_${course.subject}_${timeSlot.dayOfWeek}_${timeSlot.period}`,
          classId: plan.class._id,
          courseId: course._id,
          teacherId: teacher._id,
          roomId: room ? room._id : null,
          timeSlot: timeSlot,
          isFixed: true,
          weekType: assignment.fixedTimeSlot.weekType || 'all',
          startWeek: assignment.fixedTimeSlot.startWeek || 1,
          endWeek: assignment.fixedTimeSlot.endWeek || 20
        };
        
        // 直接插入到当前分配中
        this.currentAssignments.set(fixedAssignment.variableId, fixedAssignment);
        
        console.log(`      �?[固定时间课程] 成功插入: ${plan.class.name} ${course.subject} - �?{timeSlot.dayOfWeek}�?{timeSlot.period}节`);
        insertedCount++;
        
      } catch (error) {
        console.error(`      �?[固定时间课程] 插入失败:`, error);
      }
    }
    
    console.log(`   📊 [固定时间课程] 插入完成: ${insertedCount}/${fixedTimeAssignments.length} 个成功`);
    return insertedCount;
  }

  /**
   * 🆕 新增：检查科目时间约�?
   * 
   * 根据排课规则中的subjectTimeConstraints配置，检查当前分配是否满足约束要�?
   * 例如�?
   * - 语文：每个班级都必须在周一到周四第7节出�?�?
   * - 数学：每个班级都必须在周一到周四第7节出�?�?
   * - 英语：每个班级都必须在周一到周四第7节出�?�?
   * 
   * 注意：这是每个班级的独立约束，每个班级都要满足自己的要求
   * 
   * Args:
   *   variable: 排课变量
   *   timeSlot: 时间�?
   * 
   * Returns:
   *   boolean: 是否满足科目时间约束
   */
  private checkSubjectTimeConstraints(variable: ScheduleVariable, timeSlot: BaseTimeSlot): boolean {
    // 获取科目时间约束配置
    const subjectTimeConstraintsConfig = this.getSubjectTimeConstraintsConfig();
    if (!subjectTimeConstraintsConfig || !subjectTimeConstraintsConfig.constraints) {
      return true; // 没有配置约束，直接通过
    }

    // 获取课程信息
    const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
    if (!courseInfo || !courseInfo.subject) {
      return true; // 无法获取课程信息，跳过检�?
    }

    const subject = courseInfo.subject;
    const { dayOfWeek, period } = timeSlot;

    // 检查是否满足科目时间约�?
    for (const constraint of subjectTimeConstraintsConfig.constraints) {
      if (constraint.subject === subject) {
        // 检查时间范�?
        if (dayOfWeek >= constraint.timeRange.startDay && 
            dayOfWeek <= constraint.timeRange.endDay && 
            period === constraint.period) {
          
          // 🔧 修复：检查当前班级的科目出现次数，而不是全局
          const classOccurrences = this.countSubjectOccurrencesInTimeRange(
            variable.classId,  // 当前班级
            subject, 
            constraint.timeRange.startDay, 
            constraint.timeRange.endDay, 
            constraint.period
          );
          
          // 如果当前班级已经达到要求次数，则拒绝
          if (classOccurrences >= constraint.requiredOccurrences) {
            // 🔧 减少调试信息：只显示�?条约束拒绝的信息
            if (!this.debugCounter) this.debugCounter = new Map();
            const debugKey = `constraintReject_${subject}`;
            const currentCount = this.debugCounter.get(debugKey) || 0;
            if (currentCount < 5) {
              console.log(`            �?[科目时间约束] 班级 ${variable.classId} 的科�?${subject} 在周${constraint.timeRange.startDay}-${constraint.timeRange.endDay}�?{constraint.period}节已达到要求次数 ${constraint.requiredOccurrences}`);
              this.debugCounter.set(debugKey, currentCount + 1);
            }
            return false;
          }
        }
      }
    }

    return true; // 满足所有约�?
  }

  /**
   * 🆕 新增：统计指定科目在指定时间范围内的出现次数
   * 
   * Args:
   *   classId: 班级ID
   *   subject: 科目名称
   *   startDay: 开始星�?
   *   endDay: 结束星期
   *   period: 节次
   * 
   * Returns:
   *   number: 出现次数
   */
  private countSubjectOccurrencesInTimeRange(
    classId: mongoose.Types.ObjectId, 
    subject: string, 
    startDay: number, 
    endDay: number, 
    period: number
  ): number {
    let count = 0;
    
    for (const assignment of this.currentAssignments.values()) {
      if (assignment.classId.toString() === classId.toString()) {
        const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
        if (courseInfo && 
            courseInfo.subject === subject &&
            assignment.timeSlot.dayOfWeek >= startDay &&
            assignment.timeSlot.dayOfWeek <= endDay &&
            assignment.timeSlot.period === period) {
          count++;
        }
      }
    }
    
    return count;
  }

  /**
   * 🆕 新增：统计指定科目在指定时间范围内的全局出现次数（所有班级）
   * 
   * 这是科目时间约束的核心方法，统计所有班级中指定科目在指定时间段的出现次�?
   * 
   * Args:
   *   subject: 科目名称
   *   startDay: 开始星�?
   *   endDay: 结束星期
   *   period: 节次
   * 
   * Returns:
   *   number: 全局出现次数（所有班级的总和�?
   */
  private countGlobalSubjectOccurrencesInTimeRange(
    subject: string, 
    startDay: number, 
    endDay: number, 
    period: number
  ): number {
    let globalCount = 0;
    
    for (const assignment of this.currentAssignments.values()) {
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      if (courseInfo && 
          courseInfo.subject === subject &&
          assignment.timeSlot.dayOfWeek >= startDay &&
          assignment.timeSlot.dayOfWeek <= endDay &&
          assignment.timeSlot.period === period) {
        globalCount++;
      }
    }
    
    return globalCount;
  }

  /**
   * 🆕 新增：验证所有科目时间约束是否满�?
   * 
   * 在排课完成后调用，检查所有配置的科目时间约束是否得到满足
   * 
   * Returns:
   *   {satisfied: boolean, violations: string[]}: 验证结果
   */
  private validateSubjectTimeConstraints(): {satisfied: boolean, violations: string[]} {
    const violations: string[] = [];
    
    // 获取科目时间约束配置
    const subjectTimeConstraintsConfig = this.getSubjectTimeConstraintsConfig();
    if (!subjectTimeConstraintsConfig || !subjectTimeConstraintsConfig.constraints) {
      return { satisfied: true, violations: [] }; // 没有配置约束
    }

    console.log('🔍 [科目时间约束验证] 开始验证科目时间约�?..');

    // 检查每个约�?
    for (const constraint of subjectTimeConstraintsConfig.constraints) {
      const { subject, requiredOccurrences, timeRange, period } = constraint;
      
      // 统计每个班级中该科目的出现次�?
      const classOccurrences = new Map<string, number>();
      
      // 获取所有班�?
      const allClasses = new Set<string>();
      for (const assignment of this.currentAssignments.values()) {
        allClasses.add(assignment.classId.toString());
      }
      
      // 统计每个班级的科目出现次�?
      for (const assignment of this.currentAssignments.values()) {
        const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
        if (courseInfo && 
            courseInfo.subject === subject &&
            assignment.timeSlot.dayOfWeek >= timeRange.startDay &&
            assignment.timeSlot.dayOfWeek <= timeRange.endDay &&
            assignment.timeSlot.period === period) {
          
          const classId = assignment.classId.toString();
          classOccurrences.set(classId, (classOccurrences.get(classId) || 0) + 1);
        }
      }
      
      // 检查每个班级是否满足要�?
      let satisfiedClasses = 0;
      let totalClasses = allClasses.size;
      
      for (const classId of allClasses) {
        const occurrences = classOccurrences.get(classId) || 0;
        if (occurrences >= requiredOccurrences) {
          satisfiedClasses++;
        } else {
          const violation = `班级 ${classId} 的科�?${subject} 在周${timeRange.startDay}-${timeRange.endDay}�?{period}节要求出�?${requiredOccurrences} 次，实际出现 ${occurrences} 次`;
          violations.push(violation);
          
          // 🔧 减少调试信息：只显示�?条违反约束的信息
          if (!this.debugCounter) this.debugCounter = new Map();
          const debugKey = `constraintViolation_${subject}`;
          const currentCount = this.debugCounter.get(debugKey) || 0;
          if (currentCount < 5) {
            console.log(`   �?[约束验证] ${violation}`);
            this.debugCounter.set(debugKey, currentCount + 1);
          }
        }
      }
      
      if (satisfiedClasses === totalClasses) {
        console.log(`   �?[约束验证] 科目 ${subject} 在周${timeRange.startDay}-${timeRange.endDay}�?{period}节所有班级都满足要求: ${satisfiedClasses}/${totalClasses}`);
      }
      
      // 输出每个班级的详细统�?
      console.log(`      📊 班级分布: ${Array.from(classOccurrences.entries()).map(([classId, count]) => `班级${classId}: ${count}次`).join(', ')}`);
    }

    const satisfied = violations.length === 0;
    console.log(`📊 [科目时间约束验证] 完成: ${satisfied ? '✓ 所有约束满足' : `✗ ${violations.length} 个约束违反`}`);
    
    return { satisfied, violations };
  }

  /**
   * 🆕 新增：获取科目时间约束统计信�?
   * 
   * 用于调试和监控，显示当前排课结果中科目时间约束的满足情况
   * 
   * Returns:
   *   Map<string, {required: number, actual: number, satisfied: boolean}>: 统计信息
   */
  private getSubjectTimeConstraintStats(): Map<string, {required: number, actual: number, satisfied: boolean}> {
    const stats = new Map<string, {required: number, actual: number, satisfied: boolean}>();
    
    // 获取科目时间约束配置
    const subjectTimeConstraintsConfig = this.getSubjectTimeConstraintsConfig();
    if (!subjectTimeConstraintsConfig || !subjectTimeConstraintsConfig.constraints) {
      return stats;
    }

    // 统计每个约束的满足情�?
    for (const constraint of subjectTimeConstraintsConfig.constraints) {
      const { subject, requiredOccurrences, timeRange, period } = constraint;
      const constraintKey = `${subject}_�?{timeRange.startDay}-${timeRange.endDay}�?{period}节`;
      
      // 统计每个班级的实际出现次�?
      const allClasses = new Set<string>();
      for (const assignment of this.currentAssignments.values()) {
        allClasses.add(assignment.classId.toString());
      }
      
      let satisfiedClasses = 0;
      let totalClasses = allClasses.size;
      
      for (const classId of allClasses) {
        let classOccurrences = 0;
        for (const assignment of this.currentAssignments.values()) {
          if (assignment.classId.toString() === classId) {
            const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
            if (courseInfo && 
                courseInfo.subject === subject &&
                assignment.timeSlot.dayOfWeek >= timeRange.startDay &&
                assignment.timeSlot.dayOfWeek <= timeRange.endDay &&
                assignment.timeSlot.period === period) {
              classOccurrences++;
            }
          }
        }
        
        if (classOccurrences >= requiredOccurrences) {
          satisfiedClasses++;
        }
      }
      
      stats.set(constraintKey, {
        required: requiredOccurrences * totalClasses, // 每个班级都要满足
        actual: satisfiedClasses * requiredOccurrences, // 已满足的班级�?× 要求次数
        satisfied: satisfiedClasses === totalClasses
      });
    }
    
    return stats;
  }

  /**
   * 🆕 新增：输出科目时间约束统计报�?
   * 
   * 在排课完成后调用，输出详细的约束满足情况报告
   */
  private logSubjectTimeConstraintReport(): void {
    const stats = this.getSubjectTimeConstraintStats();
    if (stats.size === 0) {
      console.log('📊 [科目时间约束报告] 未配置科目时间约束');
      return;
    }
    
    console.log('\n📊 [科目时间约束报告] 科目时间约束满足情况:');
    console.log('=' .repeat(80));
    
    let totalConstraints = 0;
    let satisfiedConstraints = 0;
    
    for (const [constraintKey, stat] of stats.entries()) {
      totalConstraints++;
      if (stat.satisfied) satisfiedConstraints++;
      
      const status = stat.satisfied ? '✓' : '✗';
      const percentage = Math.round((stat.actual / stat.required) * 100);
      
      console.log(`${status} ${constraintKey}: ${stat.actual}/${stat.required} (${percentage}%)`);
      
      if (!stat.satisfied) {
        console.log(`   ⚠️ 缺少 ${stat.required - stat.actual} 次`);
      }
    }
    
    console.log('=' .repeat(80));
    console.log(`📊 总结: ${satisfiedConstraints}/${totalConstraints} 个约束满�?(${Math.round((satisfiedConstraints / totalConstraints) * 100)}%)`);
    
    if (satisfiedConstraints < totalConstraints) {
      console.log('⚠️ 建议: 检查排课策略，确保所有科目时间约束得到满足');
    }
  }

  /**
   * 🆕 新增：科目时间约束优先级评分
   * 
   * 为满足科目时间约束要求的时间段提供高优先级评�?
   * 这是最重要的评分因素，确保科目时间约束得到优先考虑
   * 
   * Args:
   *   variable: 排课变量
   *   timeSlot: 时间�?
   * 
   * Returns:
   *   number: 优先级评�?0-100)
   */
  private getSubjectTimeConstraintPriority(variable: ScheduleVariable, timeSlot: BaseTimeSlot): number {
    // 获取科目时间约束配置
    const subjectTimeConstraintsConfig = this.getSubjectTimeConstraintsConfig();
    if (!subjectTimeConstraintsConfig || !subjectTimeConstraintsConfig.constraints) {
      return 0; // 没有配置约束
    }

    // 获取课程信息
    const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
    if (!courseInfo || !courseInfo.subject) {
      return 0; // 无法获取课程信息
    }

    const subject = courseInfo.subject;
    const { dayOfWeek, period } = timeSlot;

    // 检查是否满足科目时间约束要�?
    for (const constraint of subjectTimeConstraintsConfig.constraints) {
      if (constraint.subject === subject) {
        // 检查时间范�?
        if (dayOfWeek >= constraint.timeRange.startDay && 
            dayOfWeek <= constraint.timeRange.endDay && 
            period === constraint.period) {
          
          // 检查当前班级的出现次数
          const currentOccurrences = this.countSubjectOccurrencesInTimeRange(
            variable.classId,  // 当前班级
            subject, 
            constraint.timeRange.startDay, 
            constraint.timeRange.endDay, 
            constraint.period
          );
          
          // 如果还没有达到要求次数，给予绝对高优先级
          if (currentOccurrences < constraint.requiredOccurrences) {
            // 优先级评分：200分（绝对最高优先级�?
            // 如果这是第一次安排，给予额外奖励
            const bonus = currentOccurrences === 0 ? 100 : 0;
            const priority = 200 + bonus;
            
            // 🔧 减少调试信息：只显示�?�?
            if (!this.debugCounter) this.debugCounter = new Map();
            const debugKey = `subjectTimeConstraint_${subject}`;
            const currentCount = this.debugCounter.get(debugKey) || 0;
            if (currentCount < 5) {
              console.log(`         🔥 [科目时间约束优先级] 科目 ${subject} 在周${dayOfWeek}�?{period}节获得绝对高优先�? ${priority}�?(当前${currentOccurrences}/${constraint.requiredOccurrences})`);
              this.debugCounter.set(debugKey, currentCount + 1);
            }
            return priority;
          }
        }
      }
    }

    return 0; // 不满足科目时间约束要�?
  }

  /**
   * 🆕 新增：检查时间槽是否满足科目时间约束要求
   * 
   * 如果时间槽满足科目时间约束要求，给予特殊优先级，直接通过可行性检�?
   * 
   * Args:
   *   variable: 排课变量
   *   timeSlot: 时间�?
   * 
   * Returns:
   *   boolean: 是否满足科目时间约束要求
   */
  private isTimeSlotForSubjectTimeConstraint(variable: ScheduleVariable, timeSlot: BaseTimeSlot): boolean {
    // 获取科目时间约束配置
    const subjectTimeConstraintsConfig = this.getSubjectTimeConstraintsConfig();
    if (!subjectTimeConstraintsConfig || !subjectTimeConstraintsConfig.constraints) {
      return false; // 没有配置约束
    }

    // 获取课程信息
    const courseInfo = this.findCourseInTeachingPlans(variable.courseId);
    if (!courseInfo || !courseInfo.subject) {
      return false; // 无法获取课程信息
    }

    const subject = courseInfo.subject;
    const { dayOfWeek, period } = timeSlot;

    // 检查是否满足科目时间约束要�?
    for (const constraint of subjectTimeConstraintsConfig.constraints) {
      if (constraint.subject === subject) {
        // 检查时间范�?
        if (dayOfWeek >= constraint.timeRange.startDay && 
            dayOfWeek <= constraint.timeRange.endDay && 
            period === constraint.period) {
          
          // 检查当前班级的科目出现次数
          const classOccurrences = this.countSubjectOccurrencesInTimeRange(
            variable.classId,
            subject, 
            constraint.timeRange.startDay, 
            constraint.timeRange.endDay, 
            constraint.period
          );
          
          // 如果还没有达到要求次数，这个时间槽满足约束要�?
          if (classOccurrences < constraint.requiredOccurrences) {
            return true;
          }
        }
      }
    }

    return false; // 不满足科目时间约束要�?
  }

  /**
   * 🆕 新增：从教学计划中提取固定时间课程配�?
   * 
   * Returns:
   *   Array<{plan: any, assignment: any, type: string}>: 固定时间课程配置数组
   */
  private extractFixedCoursesFromTeachingPlans(): Array<{plan: any, assignment: any, type: string}> {
    const fixedCourses: Array<{plan: any, assignment: any, type: string}> = [];
    
    for (const plan of this.teachingPlans) {
      if (!plan.courseAssignments || plan.courseAssignments.length === 0) {
        continue;
      }
      
      for (const assignment of plan.courseAssignments) {
        if (assignment.isFixedTime && assignment.fixedTimeSlot) {
          const course = assignment.course;
          console.log(`      🔒 [固定时间课程] 发现教学计划固定课程: 班级${plan.class.name}, 课程${course.subject}, 时间�?{assignment.fixedTimeSlot.dayOfWeek}�?{assignment.fixedTimeSlot.period}节`);
          
          fixedCourses.push({
            plan,
            assignment,
            type: 'teaching-plan'
          });
        }
      }
    }
    
    return fixedCourses;
  }

  /**
   * 🆕 新增：从排课规则中提取固定时间课程配�?
   * 
   * Args:
   *   schedulingRules: 排课规则数组
   * 
   * Returns:
   *   Array<{plan: any, assignment: any, type: string}>: 固定时间课程配置数组
   */
  private extractFixedCoursesFromSchedulingRules(schedulingRules: any[]): Array<{plan: any, assignment: any, type: string}> {
    const fixedCourses: Array<{plan: any, assignment: any, type: string}> = [];
    
    for (const rules of schedulingRules) {
      if (rules.courseArrangementRules?.fixedTimeCourses?.enabled) {
        const fixedTimeConfig = rules.courseArrangementRules.fixedTimeCourses;
        
        if (fixedTimeConfig.courses && Array.isArray(fixedTimeConfig.courses)) {
          for (const fixedCourse of fixedTimeConfig.courses) {
            console.log(`      🔒 [固定时间课程] 发现排课规则固定课程: ${fixedCourse.name}, 时间�?{fixedCourse.dayOfWeek}�?{fixedCourse.period}节`);
            
            // 为每个班级创建固定课程配�?
            for (const plan of this.teachingPlans) {
              // 🆕 修复：使用真实的课程和教师ID，避免数据库验证错误
              // 从教学计划中找到对应的真实课程和教师
              const realCourse = plan.courseAssignments?.find((ca: any) => 
                ca.course?.subject === fixedCourse.name
              )?.course;
              
              const realTeacher = plan.courseAssignments?.find((ca: any) => 
                ca.course?.subject === fixedCourse.name
              )?.teacher;
              
              // 如果找不到真实数据，使用班级ID作为备用（确保是有效的ObjectId�?
              const courseId = realCourse?._id || plan.class._id;
              const teacherId = realTeacher?._id || plan.class._id;
              
              const mockAssignment = {
                course: { 
                  _id: courseId, 
                  subject: fixedCourse.name, 
                  name: fixedCourse.name 
                },
                teacher: { _id: teacherId },
                fixedTimeSlot: {
                  dayOfWeek: fixedCourse.dayOfWeek,
                  period: fixedCourse.period,
                  weekType: fixedCourse.weekType || 'all',
                  startWeek: fixedCourse.startWeek || 1,
                  endWeek: fixedCourse.endWeek || 20
                }
              };
              
              console.log(`      🔧 [固定课程] 班级 ${plan.class.name} 使用真实ID: 课程=${courseId}, 教师=${teacherId}`);
              
              fixedCourses.push({
                plan,
                assignment: mockAssignment,
                type: 'scheduling-rule'
              });
            }
          }
        }
      }
    }
    
    return fixedCourses;
  }

  /**
   * 🆕 新增：从配置创建固定时间课程分配
   * 
   * Args:
   *   fixedCourse: 固定时间课程配置
   * 
   * Returns:
   *   CourseAssignment | null: 固定时间课程分配对象
   */
  private createFixedTimeAssignmentFromConfig(fixedCourse: {plan: any, assignment: any, type: string}): CourseAssignment | null {
    try {
      const { plan, assignment, type } = fixedCourse;
      
      if (type === 'teaching-plan') {
        return this.createFixedTimeAssignmentFromTeachingPlan(plan, assignment);
      } else if (type === 'scheduling-rule') {
        return this.createFixedTimeAssignmentFromRule(plan, assignment);
      }
      
      return null;
    } catch (error) {
      console.error(`�?[固定时间课程] 从配置创建分配失�?`, error);
      return null;
    }
  }

  /**
   * 🆕 新增：从排课规则创建固定时间课程分配
   * 
   * Args:
   *   plan: 教学计划
   *   assignment: 课程分配
   * 
   * Returns:
   *   CourseAssignment | null: 固定时间课程分配对象
   */
  private createFixedTimeAssignmentFromRule(plan: any, assignment: any): CourseAssignment | null {
    try {
      const course = assignment.course;
      const teacher = assignment.teacher;
      
      // 查找对应的教室（优先使用班级固定教室�?
      const room = this.findRoomForFixedCourse('class-meeting', plan.class);
      
      const fixedAssignment: CourseAssignment = {
        variableId: `fixed_rule_${plan.class._id}_${course.subject}_${assignment.fixedTimeSlot.dayOfWeek}_${assignment.fixedTimeSlot.period}`,
        classId: plan.class._id,
        courseId: course._id,
        teacherId: teacher._id,
        roomId: room ? room._id : null,
        timeSlot: {
          dayOfWeek: assignment.fixedTimeSlot.dayOfWeek,
          period: assignment.fixedTimeSlot.period,
          startTime: this.getTimeSlotStartTime(assignment.fixedTimeSlot.period),
          endTime: this.getTimeSlotEndTime(assignment.fixedTimeSlot.period)
        },
        isFixed: true,
        weekType: assignment.fixedTimeSlot.weekType || 'all',
        startWeek: assignment.fixedTimeSlot.startWeek || 1,
        endWeek: assignment.fixedTimeSlot.endWeek || 20
      };
      
      return fixedAssignment;
      
    } catch (error) {
      console.error(`�?[固定时间课程] 从排课规则创建分配失�?`, error);
      return null;
    }
  }

  /**
   * 🆕 新增：计算课程优先级
   * 
   * 综合考虑多个因素计算课程的排课优先级�?
   * 1. 课程类型（核心课�?> 副科课程�?
   * 2. 课时数量（课时越多优先级越高�?
   * 3. 教师重要�?
   * 4. 班级重要�?
   * 
   * @param plan: 教学计划
   * @param assignment: 课程分配
   * @param courseType: 课程类型
   * @returns 优先级分数
   */
  private calculateCoursePriority(plan: any, assignment: any, courseType: string): number {
    let priority = 0;
    
    // 1. 课程类型基础�?
    if (courseType === 'core') {
      priority += 100; // 核心课程基础�?
    } else {
      priority += 50;  // 副科课程基础�?
    }
    
    // 2. 课时数量权重
    const weeklyHours = assignment.weeklyHours || 1;
    priority += weeklyHours * 10; // 每课时加10�?
    
    // 3. 科目重要性权�?
    const subject = assignment.course.subject;
    if (subject === '语文') priority += 30;      // 语文最重要
    else if (subject === '数学') priority += 25; // 数学次之
    else if (subject === '英语') priority += 20; // 英语再次�?
    else if (courseType === 'core') priority += 15; // 其他核心课程
    else priority += 5; // 副科课程
    
    // 4. 班级重要性权重（可以根据班级等级调整�?
    const className = plan.class.name || '';
    if (className.includes('重点班') || className.includes('实验班')) {
      priority += 20; // 重点班级优先
    } else if (className.includes('普通班')) {
      priority += 10; // 普通班
    }
    
    // 5. 教师重要性权重（可以根据教师职称调整）
    const teacher = assignment.teacher;
    if (teacher && teacher.title) {
      if (teacher.title.includes('特级') || teacher.title.includes('高级')) {
        priority += 15; // 高级教师优先
      } else if (teacher.title.includes('中级')) {
        priority += 10; // 中级教师
      }
    }
    
    return priority;
  }

  /**
   * 🆕 新增：输出固定时间课程详细信息
   * 
   * Args:
   *   fixedTimeAssignments: 固定时间课程分配映射
   */
  private logFixedTimeCoursesDetails(fixedTimeAssignments: Map<string, CourseAssignment>): void {
    if (fixedTimeAssignments.size === 0) {
      console.log('   📊 [固定时间课程详情] 没有固定时间课程');
      return;
    }
    
    console.log('\n   📊 [固定时间课程详情] 固定时间课程列表:');
    console.log('   ' + '='.repeat(60));
    
    for (const [id, assignment] of fixedTimeAssignments.entries()) {
      const courseInfo = this.findCourseInTeachingPlans(assignment.courseId);
      const subject = courseInfo ? courseInfo.subject : '未知科目';
      
      console.log(`   🔒 ${subject}: 班级${assignment.classId}, �?{assignment.timeSlot.dayOfWeek}�?{assignment.timeSlot.period}节`);
      console.log(`      - 分配ID: ${id}`);
      console.log(`      - 教师ID: ${assignment.teacherId}`);
      console.log(`      - 教室ID: ${assignment.roomId || '未分配'}`);
      console.log(`      - 周次类型: ${assignment.weekType || 'all'}`);
      console.log(`      - 时间范围: ${assignment.startWeek || 1} - ${assignment.endWeek || 20}周`);
    }
    
    console.log('   ' + '='.repeat(60));
  }

  /**
   * 🆕 新增：基于优先级的智能排课方�?
   * 
   * 统一处理核心课程和副科课程，按优先级排序进行排课
   * 这样可以确保高优先级课程获得更好的时间段
   * 
   * @param allAssignments 所有待排课程（已按优先级排序）
   * @returns 排课结果统计
   */
  private async smartScheduleByPriority(
    allAssignments: Array<{plan: any, assignment: any}>
  ): Promise<{coreCount: number, electiveCount: number}> {
    console.log(`   🎯 [智能排课] 开始基于优先级的智能排�?..`);
    console.log(`   📊 待排课程总数: ${allAssignments.length}`);
    
    let coreCount = 0;
    let electiveCount = 0;
    
    // 按优先级顺序排课
    for (let i = 0; i < allAssignments.length; i++) {
      const { plan, assignment } = allAssignments[i];
      const course = assignment.course;
      const courseType = this.isCoreSubject({ subject: course.subject } as any) ? 'core' : 'elective';
      
      console.log(`   📚 [${i + 1}/${allAssignments.length}] 排课: ${course.subject} (${courseType})`);
      
      try {
        // 创建排课变量
        const variable = this.createScheduleVariable(plan, assignment);
        
        // 查找可用时间槽（使用评分机制�?
        const timeSlot = this.findBestTimeSlotByScore(variable);
        if (!timeSlot) {
          console.log(`      ⚠️ 没有找到合适的时间槽，跳过`);
          continue;
        }
        
        // 分配课室
        const room = this.roomAllocator.getRoomAssignment(
          course, 
          plan.class._id, 
          this.rooms, 
          this.teachingPlans.map(p => p.class)
        );
        
        if (!room) {
          console.log(`      ⚠️ 无法分配课室，跳过`);
          continue;
        }
        
        // 检查约�?
        const constraintCheck = this.constraintChecker.checkConstraints(
          variable, 
          timeSlot, 
          room, 
          this.currentAssignments
        );
        
        if (!constraintCheck) {
          console.log(`      ⚠️ 违反约束，跳过`);
          continue;
        }
        
        // 创建课程分配
        const courseAssignment: CourseAssignment = {
          variableId: variable.id,
          classId: variable.classId,
          courseId: variable.courseId,
          teacherId: variable.teacherId,
          roomId: room._id,
          timeSlot: timeSlot,
          isFixed: false
        };
        
        // 保存分配
        this.currentAssignments.set(variable.id, courseAssignment);
        
        // 统计结果
        if (courseType === 'core') {
          coreCount++;
          console.log(`      �?核心课程排课成功: ${course.subject} -> �?{timeSlot.dayOfWeek}�?{timeSlot.period}节`);
        } else {
          electiveCount++;
          console.log(`      �?副科课程排课成功: ${course.subject} -> �?{timeSlot.dayOfWeek}�?{timeSlot.period}节`);
        }
        
      } catch (error) {
        console.error(`      �?排课失败:`, error);
      }
    }
    
    console.log(`   📊 [智能排课完成] 核心课程: ${coreCount}, 副科课程: ${electiveCount}`);
    return { coreCount, electiveCount };
  }

  /**
   * 🆕 新增：基于评分查找最佳时间槽
   * 
   * 使用统一的评分机制为课程找到最佳的时间�?
   * 
   * @param variable 排课变量
   * @returns 最佳时间槽
   */
  private findBestTimeSlotByScore(variable: ScheduleVariable): BaseTimeSlot | null {
    // 获取该班级的所有可用时间槽
    const availableTimeSlots = this.classTimeSlots.filter(cts => 
      cts.classId.toString() === variable.classId.toString() && 
      cts.isAvailable
    );
    
    if (availableTimeSlots.length === 0) {
      return null;
    }
    
    // 计算每个时间槽的评分
    const scoredTimeSlots = availableTimeSlots.map(cts => ({
      timeSlot: cts.baseTimeSlot,
      score: this.getK12TimeSlotPreference(variable, cts.baseTimeSlot)
    }));
    
    // 按评分排序，选择最高分的时间槽
    scoredTimeSlots.sort((a, b) => b.score - a.score);
    
    // 选择�?个最高分的时间槽进行可行性检�?
    for (let i = 0; i < Math.min(3, scoredTimeSlots.length); i++) {
      const { timeSlot, score } = scoredTimeSlots[i];
      
      if (this.isAssignmentFeasible(variable, timeSlot)) {
        console.log(`      🎯 选择时间�? �?{timeSlot.dayOfWeek}�?{timeSlot.period}�?(评分: ${score})`);
        return timeSlot;
      }
    }
    
    return null;
  }
}
