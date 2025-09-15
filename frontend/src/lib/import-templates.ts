/**
 * 导入模板定义
 * 
 * 定义各种资源的CSV导入模板、验证规则和示例数据
 */

import { 
  CreateTeacherRequest, 
  CreateClassRequest, 
  CreateCourseRequest, 
  CreateRoomRequest,
  SUBJECTS,
  EQUIPMENT_TYPES
} from './api';
import { safeTrim } from './utils';
import { VALIDATION_LIMITS, ValidationUtils } from './constants/validation';

/**
 * 导入模板接口
 */
export interface ImportTemplate<T> {
  name: string;
  headers: string[];
  requiredFields: string[];
  exampleData: Record<string, string>[];
  validator: (rowData: Record<string, string>, rowIndex: number) => { data?: T; errors: string[] };
  formatter: (item: T) => string[];
}

/**
 * 教师导入模板
 */
export const teacherImportTemplate: ImportTemplate<CreateTeacherRequest> = {
  name: '教师信息',
  headers: [
    '姓名*',         // name
    '工号*',         // employeeId
    '部门*',         // department
    '职务*',         // position
    '任教学科*',     // subjects
    '周最大课�?',   // maxHoursPerWeek
    '状�?',         // status
    '备注',          // 可�?
  ],
  requiredFields: [
    '姓名*', '工号*', '部门*', '职务*', '任教学科*', '周最大课�?', '状�?'
  ],
  exampleData: [
    {
      '姓名*': '张老师',
      '工号*': 'T001',
      '部门*': '数学教研组',
      '职务*': '高级教师',
      '任教学科*': '数学,物理',
      '周最大课时': '20',
      '状态': 'true',
      '备注': '骨干教师',
    },
  ],
  validator: (rowData, rowIndex) => {
    const errors: string[] = [];
    
    // 验证必填字段
    if (!safeTrim(rowData['姓名*'])) {
      errors.push('姓名不能为空');
    }
    
    if (!safeTrim(rowData['工号*'])) {
      errors.push('工号不能为空');
    }
    
    if (!safeTrim(rowData['部门*'])) {
      errors.push('部门不能为空');
    }
    
    if (!safeTrim(rowData['职务*'])) {
      errors.push('职务不能为空');
    }
    
    // 解析 subjects 字段
    const subjectsRaw = safeTrim(rowData['任教学科*']);
    const subjects = subjectsRaw
      ? subjectsRaw.split(',').map(safeTrim).filter(Boolean)
      : [];

    if (subjects.length === 0) {
      errors.push('任教学科不能为空');
    }
    
    if (!safeTrim(rowData['周最大课时'])) {
      errors.push('周最大课时不能为空');
    }
    
    let status = safeTrim(rowData['状态']);
    if (status === 'true' || status === '在职' || status === '启用' || status === '1') {
      status = 'active';
    } else if (status === 'false' || status === '离职' || status === '禁用' || status === '0') {
      status = 'inactive';
    }
    
    // 验证数据格式
    const maxHoursPerWeek = parseInt(safeTrim(rowData['周最大课时']));
    if (isNaN(maxHoursPerWeek) || maxHoursPerWeek < 1 || maxHoursPerWeek > 40) {
      errors.push('周最大课时必须是1-40之间的数');
    }
    
    // 验证学科
    const invalidSubjects = subjects.filter(subject => !SUBJECTS.includes(subject));
    if (invalidSubjects.length > 0) {
      errors.push(`无效的学科 ${invalidSubjects.join(', ')}。可选学科 ${SUBJECTS.join(', ')}`);
    }
    
    if (errors.length > 0) {
      return { errors };
    }
    
    const data: CreateTeacherRequest = {
      name: safeTrim(rowData['姓名*']),
      employeeId: safeTrim(rowData['工号*']),
      department: safeTrim(rowData['部门*']),
      position: safeTrim(rowData['职务*']),
      subjects: subjects,
      maxWeeklyHours: maxHoursPerWeek,
      status: status,
      unavailableSlots: [],
      preferences: {},
    };
    
    return { data, errors: [] };
  },
  formatter: (item) => [
    item.name,
    item.employeeId,
    item.department,
    item.position,
    Array.isArray(item.subjects) ? item.subjects.join(',') : item.subjects || '',
    item.maxWeeklyHours.toString(),
    item.status,
    '',
  ],
};

/**
 * 班级导入模板
 */
export const classImportTemplate: ImportTemplate<CreateClassRequest> = {
  name: '班级信息',
  headers: [
    '班级名称*',     // name
    '年级*',         // grade
    '学生人数*',     // studentCount
    '学年*',         // academicYear
    '状态*',         // status
    '班主任*',        // classTeacher（可选）
    '备注',          // 可�?
  ],
  requiredFields: [
    '班级名称*', '年级*', '学生人数*', '学年*', '状态*'
  ],
  exampleData: [
    {
      '班级名称*': '高一(1)班',
      '年级*': '10',
      '学生人数*': '45',
      '学年*': '2024-2025',
      '状态*': 'true',
      '班主任*': '张老师',
      '备注': '重点班',
    },
  ],
  validator: (rowData, rowIndex) => {
    const errors: string[] = [];
    
    // 验证必填字段
    if (!safeTrim(rowData['班级名称*'])) {
      errors.push('班级名称不能为空');
    }
    
    if (!safeTrim(rowData['年级*'])) {
      errors.push('年级不能为空');
    }
    
    if (!safeTrim(rowData['学生人数*'])) {
      errors.push('学生人数不能为空');
    }
    
    if (!safeTrim(rowData['学年*'])) {
      errors.push('学年不能为空');
    }
    
    if (!safeTrim(rowData['状态*'])) {
      errors.push('状态不能为空');
    }
    
    // 验证数据格式
    const grade = parseInt(safeTrim(rowData['年级*']));
    if (isNaN(grade) || grade < 1 || grade > 12) {
      errors.push('年级必须1-12之间的数');
    }
    
    const studentCount = parseInt(safeTrim(rowData['学生人数*']));
    if (isNaN(studentCount) || studentCount < 1 || studentCount > 60) {
      errors.push('学生人数必须1-60之间的数');
    }
    
    // 验证学年格式
    const academicYear = safeTrim(rowData['学年*']);
    if (!/^\d{4}-\d{4}$/.test(academicYear)) {
      errors.push('学年格式错误，应为YYYY-YYYY格式，如2024-2025');
    }
    
    if (errors.length > 0) {
      return { errors };
    }
    
    const data: CreateClassRequest = {
      name: safeTrim(rowData['班级名称*']),
      grade: grade,
      studentCount: studentCount,
      academicYear: academicYear,
      semester: 1,
      classTeacher: safeTrim(rowData['班主任*']) || undefined,
    };
    
    return { data, errors: [] };
  },
  formatter: (item) => [
    item.name,
    item.grade.toString(),
    item.studentCount.toString(),
    item.academicYear,
    item.semester.toString(),
    item.classTeacher || '',
    '',
  ],
};

/**
 * 课程导入模板
 */
export const courseImportTemplate: ImportTemplate<Record<string, string>> = {
  name: '课程信息',
  headers: [
    '课程名称*',         // name
    '课程代码*',         // courseCode
    '学科*',             // subject
    '周课时*',           // weeklyHours
    '需要连排*',         // requiresContinuous
    '连排课时',          // continuousHours（可选）
    '教室类型要求',      // roomRequirements.types（可选）
    '设备要求',          // roomRequirements.equipment（可选）
    '描述',              // 可选
  ],
  requiredFields: [
    '课程名称*', '课程代码*', '学科*', '周课时*', '需要连排*'
  ],
  exampleData: [
    {
      '课程名称*': '一年级数学',
      '课程代码*': 'MATH001',
      '学科*': '数学',
      '周课时*': '4',
      '需要连排*': '是',
      '连排课时': '2',
      '教室类型要求': '多媒体教室',
      '设备要求': '投影仪,电脑',
      '描述': '基础数学课程',
    },
  ],
  validator: (rowData, rowIndex) => {
    const errors: string[] = [];
    
    // 验证必填字段
    if (!safeTrim(rowData['课程名称*'])) {
      errors.push('课程名称不能为空');
    }
    
    if (!safeTrim(rowData['课程代码*'])) {
      errors.push('课程代码不能为空');
    }
    
    if (!safeTrim(rowData['学科*'])) {
      errors.push('学科不能为空');
    }
    
    if (!safeTrim(rowData['周课时*'])) {
      errors.push('周课时不能为空');
    }
    
    // 验证数据格式
    const weeklyHours = parseInt(safeTrim(rowData['周课时*']));
    if (isNaN(weeklyHours) || !ValidationUtils.validateWeeklyHours(weeklyHours)) {
      errors.push(ValidationUtils.getWeeklyHoursErrorMessage());
    }
    
    // 验证学科
    const subject = safeTrim(rowData['学科*']);
    if (!SUBJECTS.includes(subject)) {
      errors.push(`无效的学科 ${subject}。可选学科 ${SUBJECTS.join(', ')}`);
    }
    
    // 验证连排设置
    const requiresContinuous = safeTrim(rowData['需要连接'])?.toLowerCase();
    const isContinuous = requiresContinuous === '是' || requiresContinuous === 'true' || requiresContinuous === '1';
    
    let continuousHours = 2;
    if (isContinuous && rowData['连排课时']) {
      continuousHours = parseInt(safeTrim(rowData['连排课时']));
      if (isNaN(continuousHours) || continuousHours < 2 || continuousHours > 6) {
        errors.push('连排课时必须1-6之间的数');
      }
    }
    
    // 验证教室类型
    const roomTypes = safeTrim(rowData['教室类型要求'])?.split(',').map(safeTrim).filter(Boolean) || [];
    const invalidRoomTypes = roomTypes.filter(type => !roomTypes.includes(type));
    if (invalidRoomTypes.length > 0) {
      errors.push(`无效的教室类型 ${invalidRoomTypes.join(', ')}。可选类型 ${roomTypes.join(', ')}`);
    }
    
    // 验证设备要求
    const equipment = safeTrim(rowData['设备要求'])?.split(',').map(safeTrim).filter(Boolean) || [];
    const invalidEquipment = equipment.filter(eq => !EQUIPMENT_TYPES.includes(eq));
    if (invalidEquipment.length > 0) {
      errors.push(`无效的设备类型 ${invalidEquipment.join(', ')}。可选类型 ${EQUIPMENT_TYPES.join(', ')}`);
    }
    
    if (errors.length > 0) {
      return { errors };
    }
    
    // 只返回结构化英文 key 字段，所有值都转为字符串
    const data: Record<string, string> = {
      name: safeTrim(rowData['课程名称*']),
      courseCode: safeTrim(rowData['课程代码*']),
      subject: subject,
      weeklyHours: weeklyHours.toString(),
      requiresContinuous: isContinuous ? 'true' : 'false',
      continuousHours: isContinuous ? continuousHours.toString() : '',
      roomTypes: roomTypes.join(','),
      equipment: equipment.join(','),
      description: safeTrim(rowData['描述']) || '',
    };
    
    return { data, errors: [] };
  },
  formatter: (item: any) => [
    item.name,
    item.courseCode,
    item.subject,
    item.weeklyHours,
    item.requiresContinuous,
    item.continuousHours,
    item.roomTypes,
    item.equipment,
    item.description,
  ],
};

/**
 * 场室导入模板
 */
export const roomImportTemplate: ImportTemplate<CreateRoomRequest> = {
  name: '场室信息',
  headers: [
    '场室名称*',     // name
    '房间号*',       // roomNumber
    '类型*',         // type
    '容量*',         // capacity
    '设备',          // equipment（可选）
    '建筑',          // building（可选）
    '楼层',          // floor（可选）
    '状态',          // isActive（可选）
    '备注',          // 可选
  ],
  requiredFields: [
    '场室名称*', '房间号*', '类型*', '容量*'
  ],
  exampleData: [
    {
      '场室名称*': '多媒体教室',
      '房间号*': 'A101',
      '类型*': '多媒体教室',
      '容量*': '50',
      '设备': '投影仪,电脑,音响设备',
      '建筑': 'A栋教学楼',
      '楼层': '1',
      '状态': 'true',
      '备注': '新装修',
    },
  ],
  validator: (rowData, rowIndex) => {
    // 简化前端验证：只做基础的数据解析和格式转换
    // 详细验证交给后端处理
    
    const data: CreateRoomRequest = {
      name: safeTrim(rowData['场室名称*']),
      roomNumber: safeTrim(rowData['房间号*']),
      type: safeTrim(rowData['类型*']),  // 不再验证具体类型
      capacity: parseInt(safeTrim(rowData['容量*'])) || 0,
      building: safeTrim(rowData['建筑']) || undefined,
      floor: rowData['楼层'] ? parseInt(safeTrim(rowData['楼层'])) : undefined,
      equipment: safeTrim(rowData['设备']) || '',
      isActive: rowData['状态'] ? safeTrim(rowData['状态']).toLowerCase() === 'true' : true,
    };
    
    return { data, errors: [] };
  },
  formatter: (item) => {
    const row = item as any;
    return [
      row.name,
      row.roomNumber,
      row.type,
      row.capacity,
      row.equipment,
      row.building,
      row.floor,
      row.isActive || true,
      '',
    ];
  },
};

/**
 * 获取所有导入模板
 */
export const importTemplates = {
  teacher: teacherImportTemplate,
  class: classImportTemplate,
  course: courseImportTemplate,
  room: roomImportTemplate,
} as const;

export type ImportResourceType = keyof typeof importTemplates;

export const teacherFieldDescriptions = {
  '姓名*': '必填，教师姓名',
  '工号*': '必填，唯一工号',
  '部门*': '必填，所属部门,教研组',
  '职务*': '必填，如"高级教师"',
  '任教学科*': '必填，多个学科用英文逗号分隔',
  '周最大课时': '必填1-40之间的数',
  '状态': '必填，true=在职，false=离职',
  '备注': '可选，其他说明',
};
