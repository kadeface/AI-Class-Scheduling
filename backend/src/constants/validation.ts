/**
 * 数据验证常量配置
 * 集中管理所有验证规则，便于维护和修改
 */

export const VALIDATION_LIMITS = {
  // 课程相关限制
  COURSE: {
    WEEKLY_HOURS: {
      MIN: 1,
      MAX: 20,
      MESSAGE: '周课时必须在1-20之间'
    },
    CONTINUOUS_HOURS: {
      MIN: 2,
      MAX: 8,
      MESSAGE: '连排课时必须在2-8之间'
    },
    NAME_MAX_LENGTH: 100,
    DESCRIPTION_MAX_LENGTH: 500
  },
  
  // 教师相关限制
  TEACHER: {
    MAX_WEEKLY_HOURS: {
      MIN: 1,
      MAX: 40,
      MESSAGE: '周最大课时必须在1-40之间'
    },
    NAME_MAX_LENGTH: 50,
    EMPLOYEE_ID_MAX_LENGTH: 20
  },
  
  // 教学计划相关限制
  TEACHING_PLAN: {
    WEEKLY_HOURS: {
      MIN: 0,
      MAX: 20,
      MESSAGE: '每周课时数必须在0-20之间'
    },
    TOTAL_WEEKLY_HOURS: {
      MIN: 0,
      MAX: 60,
      MESSAGE: '总周课时数不能超过60'
    }
  }
} as const;

/**
 * 验证函数工具
 */
export const ValidationUtils = {
  /**
   * 验证周课时范围
   */
  validateWeeklyHours: (value: number, min = VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MIN, max = VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MAX) => {
    return value >= min && value <= max;
  },
  
  /**
   * 获取周课时错误消息
   */
  getWeeklyHoursErrorMessage: (min = VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MIN, max = VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MAX) => {
    return `周课时必须在${min}-${max}之间`;
  }
};
