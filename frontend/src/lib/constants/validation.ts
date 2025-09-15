/**
 * 前端验证常量配置
 * 与后端保持同步
 */

export const VALIDATION_LIMITS = {
  COURSE: {
    WEEKLY_HOURS: {
      MIN: 1,
      MAX: 20,
      MESSAGE: '周课时必须是1-20之间的数'
    },
    CONTINUOUS_HOURS: {
      MIN: 2,
      MAX: 6,
      MESSAGE: '连排课时必须2-6之间的数'
    }
  }
} as const;

export const ValidationUtils = {
  validateWeeklyHours: (value: number) => {
    return value >= VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MIN && 
           value <= VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MAX;
  },
  
  getWeeklyHoursErrorMessage: () => {
    return VALIDATION_LIMITS.COURSE.WEEKLY_HOURS.MESSAGE;
  }
};
