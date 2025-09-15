/**
 * 课表展示相关的类型定�?
 */

/**
 * 课程时段接口定义
 */
export interface CourseSlot {
  scheduleId?: string;  // 添加课程安排记录ID，用于调课操�?
  courseId: string;
  courseName: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  classId: string; // 班级ID
  className: string; // 班级名称
  roomId: string;
  roomName: string;
  duration: number;
  notes?: string;
  isConsecutiveContinuation?: boolean; // 标记是否为连排课程的延续部分
}

/**
 * 周课表接口定�?
 */
export interface WeekSchedule {
  [dayOfWeek: number]: {
    [period: number]: CourseSlot | null;
  };
}

/**
 * 课表数据接口
 */
export interface ScheduleViewData {
  id: string;
  type: 'class' | 'teacher' | 'room';
  targetId: string;
  targetName: string;
  academicYear: string;
  semester: string;
  weekSchedule: WeekSchedule;
  metadata: {
    totalCourses: number;
    totalHours: number;
    conflicts: number;
    lastUpdated: Date;
  };
}

/**
 * 视图模式类型
 */
export type ViewMode = 'class' | 'teacher' | 'room';

/**
 * 筛选条件接�?
 */
export interface ScheduleFilters {
  academicYear: string;  // 改为必需字段
  semester: string;      // 改为必需字段
  grade?: number;
  subject?: string;
  teacher?: string;
}

/**
 * 课表选项接口
 */
export interface ScheduleOption {
  _id: string;
  name: string;
  grade?: number;
  subjects?: string[];
  roomNumber?: string;
  type?: string;
}

/**
 * 学科颜色映射
 */
export const SUBJECT_COLORS: Record<string, string> = {
  '语文': '#ff6b6b',
  '数学': '#4ecdc4',
  '英语': '#45b7d1',
  '物理': '#96ceb4',
  '化学': '#feca57',
  '生物': '#ff9ff3',
  '历史': '#54a0ff',
  '地理': '#5f27cd',
  '政治': '#00d2d3',
  '体育': '#ff6348',
  '音乐': '#ff9f43',
  '美术': '#ee5a24',
  '信息技�?: '#10ac84'
};

/**
 * 时间段配置接�?
 */
export interface PeriodTimeConfig {
  _id: string;
  period: number;
  startTime: string;
  endTime: string;
  breakTime?: number;
  isActive: boolean;
  academicYear: string;
  semester: string;
  description?: string;
}

/**
 * 时间配置
 */
export const TIME_CONFIG = {
  DAYS: [
    { value: 1, label: '周一', short: '一' },
    { value: 2, label: '周二', short: '�? },
    { value: 3, label: '周三', short: '�? },
    { value: 4, label: '周四', short: '�? },
    { value: 5, label: '周五', short: '�? }
  ],
  // 默认时间段配置，当无法获取动态配置时使用
  DEFAULT_PERIODS: [
    { value: 1, label: '�?�?, time: '08:00-08:45' },
    { value: 2, label: '�?�?, time: '08:55-09:40' },
    { value: 3, label: '�?�?, time: '10:00-10:45' },
    { value: 4, label: '�?�?, time: '10:55-11:40' },
    { value: 5, label: '�?�?, time: '14:00-14:45' },
    { value: 6, label: '�?�?, time: '14:55-15:40' },
    { value: 7, label: '�?�?, time: '16:00-16:45' },
    { value: 8, label: '�?�?, time: '16:55-17:40' }
  ]
};

/**
 * API响应接口
 */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
} 
