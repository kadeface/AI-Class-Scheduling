import { Request, Response } from 'express';
import * as XLSX from 'xlsx';
import { Teacher } from '../models/Teacher';
import { Class } from '../models/Class';
import { Course } from '../models/Course';
import { Room } from '../models/Room';
import { Model } from 'mongoose';

type ImportType = 'teachers' | 'classes' | 'courses' | 'rooms';

const IMPORT_SCHEMAS = {
  teachers: {
    required: [
      'name', 'employeeId', 'department', 'position', 'subjects', 'maxWeeklyHours', 'status'
    ],
    all: [
      'name', 'employeeId', 'department', 'position', 'subjects', 'maxWeeklyHours',
      'unavailableSlots', 'phone', 'email', 'status', 'createdAt', 'updatedAt', 'user'
    ],
  },
  classes: {
    required: [
      'name', 'grade', 'studentCount', 'academicYear', 'classTeacher'
    ],
    all: [
      'name', 'grade', 'studentCount', 'classTeacher', 'academicYear', 'status', 'createdAt', 'updatedAt'
    ],
  },
  courses: {
    required: [
      'name', 'subject', 'courseCode', 'weeklyHours', 'requiresContinuous', 'roomTypes', 'equipment'
    ],
    all: [
      'name', 'subject', 'courseCode', 'weeklyHours', 'requiresContinuous', 'continuousHours',
      'roomRequirements', 'isWeeklyAlternating', 'description', 'isActive', 'createdAt', 'updatedAt'
    ],
  },
  rooms: {
    required: [
      'name', 'roomNumber', 'type', 'capacity'
    ],
    all: [
      'name', 'roomNumber', 'type', 'capacity', 'building', 'floor', 'equipment',
      'assignedClass', 'isActive', 'unavailableSlots', 'createdAt', 'updatedAt'
    ],
  },
};

const MODEL_MAP: Record<ImportType, Model<any>> = {
  teachers: Teacher,
  classes: Class,
  courses: Course,
  rooms: Room,
};

const FIELD_TYPES: Record<ImportType, Record<string, string | string[] | object>> = {
  teachers: {
    name: 'string',
    employeeId: 'string',
    department: 'string',
    position: 'string',
    subjects: 'array',
    maxWeeklyHours: 'number',
    status: ['active', 'inactive'],
    unavailableSlots: 'string', // 可进一步细分
    phone: 'string',
    email: 'string',
    user: 'string',
  },
  classes: {
    name: 'string',
    grade: 'number',
    studentCount: 'number',
    classTeacher: 'string',
    academicYear: 'string',
    status: ['active', 'graduated', 'disbanded'],
  },
  courses: {
    name: 'string',
    subject: 'string',
    courseCode: 'string',
    weeklyHours: 'number',
    requiresContinuous: 'boolean',
    continuousHours: 'number',
    roomRequirements: 'object',
    isWeeklyAlternating: 'boolean',
    description: 'string',
    isActive: 'boolean',
  },
  rooms: {
    name: 'string',
    roomNumber: 'string',
    type: [
      '普通教室', '多媒体教室', '实验室', '计算机房', '语音室', '美术室', '音乐室', '舞蹈室', '体育室', '操场', '体育馆', '图书馆', '会议室'
    ],
    capacity: 'number',
    building: 'string',
    floor: 'number',
    equipment: 'string',
    assignedClass: 'string',
    isActive: 'boolean',
  },
};

interface TeacherLean {
  _id: any;
  name: string;
}

export class ImportController {
  /**
   * 批量导入数据（支持校验模式）
   */
  static async importData(req: Request, res: Response) {
    let data: any[] = [];
    let type: ImportType = req.params.type as ImportType;

    if (Array.isArray(req.body)) {
      data = req.body;
    } else {
      res.status(400).json({
        success: false,
        message: '请直接上传结构化JSON数组数据，不支持文件上传',
      });
      return;
    }

    // 在这里加一行日�?
    console.log('【导入收到的数据】', JSON.stringify(data, null, 2));
    console.log('【导入类型】', type);
    console.log('【数据条数】', data.length);
    console.log('【第一条数据的字段】', data[0] ? Object.keys(data[0]) : '无数据');

    // 4. 校验数据是否为空
    if (!data.length) {
      res.status(400).json({
        success: false,
        message: '文件内容为空，请检查数据',
      });
      return;
    }

    // 5. 字段名映射（中文字段名转英文字段名）- 在验证之前进行
    console.log('【字段映射前】', Object.keys(data[0]));
    if (type === 'courses') {
      data.forEach((row, idx) => {
        const fieldMapping: Record<string, string> = {
          '课程名称*': 'name',
          '课程代码*': 'courseCode', 
          '学科*': 'subject',
          '周课时*': 'weeklyHours',
          '需要连排*': 'requiresContinuous',
          '连排课时': 'continuousHours',
          '教室类型要求': 'roomTypes',
          '设备要求': 'equipment',
          '描述': 'description'
        };
        
        // 转换字段名
        const mappedRow: any = {};
        Object.keys(row).forEach(key => {
          const mappedKey = fieldMapping[key] || key;
          let value = row[key];
          
          // 特殊处理连排课时字段：将 "-" 转换为 undefined
          if (mappedKey === 'continuousHours' && (value === '-' || value === '')) {
            value = undefined;
          }
          
          mappedRow[mappedKey] = value;
        });
        
        // 替换原数据
        Object.keys(row).forEach(key => delete row[key]);
        Object.assign(row, mappedRow);
      });
      console.log('【字段映射后】', Object.keys(data[0]));
    }

    // 6. 获取表头（映射后）
    const headers = Object.keys(data[0]);

    const schema = IMPORT_SCHEMAS[type];
    if (!schema) {
      res.status(400).json({ success: false, message: '不支持的导入类型' });
      return;
    }

    // 校验表头
    const missingHeaders = schema.required.filter((h: string) => !headers.includes(h));
    if (missingHeaders.length) {
      res.status(400).json({
        success: false,
        message: `缺少必填字段: ${missingHeaders.join(', ')}`,
        headers,
      });
      return;
    }

    const errors: { row: number; error: string }[] = [];
    const typeDefs = FIELD_TYPES[type];

    // 1. 收集所有班主任姓名
    const teacherNames = Array.from(
      new Set(data.map(row => row.classTeacher).filter(Boolean))
    );

    // 2. 一次性查找所有教师
    const teachers = await Teacher.find({ name: { $in: teacherNames } }, { _id: 1, name: 1 }).lean();
    const teacherMap = new Map(teachers.map((t: TeacherLean) => [t.name, t._id]));

    // 3. 替换 classTeacher 字段ObjectId
    data.forEach(row => {
      if (row.classTeacher && teacherMap.has(row.classTeacher)) {
        row.classTeacher = teacherMap.get(row.classTeacher);
      } else if (row.classTeacher) {
        // 如果找不到，建议置为 undefined 或报错
        row.classTeacher = undefined;
        // 或者收集错误信息
        // errors.push({ row: ..., error: `班主任${row.classTeacher} 不存在` });
      }
    });

    // 先进行数据转换，再进行验证
    data.forEach((row, idx) => {
      
      // 1. 先组装roomRequirements（仅针对课程类型）
      if (type === 'courses' && (row.roomTypes || row.equipment)) {
        row.roomRequirements = {
          types: row.roomTypes ? row.roomTypes.split(',').map((s: string) => s.trim()).filter(Boolean) : [],
          equipment: row.equipment ? row.equipment.split(',').map((s: string) => s.trim()).filter(Boolean) : [],
          capacity: 45,
        };
        
        // 保留原始字段用于验证
        if (row.roomTypes) {
          row.roomTypes = row.roomTypes;
        }
        if (row.equipment) {
          row.equipment = row.equipment;
        }
      }
      
      // 2. 数据转换
      Object.keys(row).forEach((field) => {
        const def = typeDefs[field];
        if (def === 'number' && row[field] !== undefined && row[field] !== null) {
          const numValue = Number(row[field]);
          if (!isNaN(numValue)) {
            row[field] = numValue;
          }
        }
        if (def === 'boolean' && row[field] !== undefined) {
          if (typeof row[field] === 'string') {
            const val = row[field].toLowerCase();
            row[field] = ['true', '1', 'active', '启用', '是'].includes(val);
          } else {
            row[field] = ['true', '1', 1, true].includes(row[field]);
          }
        }
        if (def === 'array' && typeof row[field] === 'string' && field !== 'equipment') {
          row[field] = row[field].split(',').map((s: string) => s.trim()).filter(Boolean);
        }
      });
      
      // 特殊处理 rooms 类型的 equipment 字段
      if (type === 'rooms') {
        if (!row.equipment) {
          row.equipment = '';
        } else if (Array.isArray(row.equipment)) {
          row.equipment = row.equipment.join(',');
        }
      }
    });

    // 3. 验证转换后的数据
    data.forEach((row, idx) => {
      // 必填字段校验
      schema.required.forEach((field: string) => {
        if (row[field] === undefined || row[field] === null || (typeof row[field] === 'string' && row[field].trim() === '')) {
            errors.push({ row: idx + 2, error: `字段 "${field}" 不能为空` });
          }
      });
      
      // 类型与格式校验
      Object.keys(row).forEach((field) => {
        const def = typeDefs[field];
        const value = row[field];
        
        if (def === 'number' && value !== undefined && value !== null && isNaN(Number(value))) {
          errors.push({ row: idx + 2, error: `字段 "${field}" 必须为数字` });
        }
        if (def === 'boolean' && value !== undefined && !['true', 'false', '1', '0', true, false].includes(value)) {
          errors.push({ row: idx + 2, error: `字段 "${field}" 必须为布尔值(true/false/1/0)` });
        }
        if (def === 'array' && value && typeof value === 'string') {
          if (value.trim() === '') {
            errors.push({ row: idx + 2, error: `字段 "${field}" 不能为空` });
          }
        }
        if (Array.isArray(def) && value && !def.includes(value)) {
          errors.push({ row: idx + 2, error: `字段 "${field}" 必须为以下值之一: ${def.join(', ')}` });
        }
      });
    });

    if (errors.length) {
      console.log('【数据校验错误】', errors);
      console.log('【第一条数据详情】', data[0]);
      console.log('【字段映射后的数据】', JSON.stringify(data[0], null, 2));
      console.log('【必填字段检查】', schema.required.map(field => ({ field, value: data[0][field], isEmpty: data[0][field] === undefined || data[0][field] === null || (typeof data[0][field] === 'string' && data[0][field].trim() === '') })));
      res.status(400).json({
        success: false,
        message: '数据校验未通过',
        errors,
        rowCount: data.length,
      });
      return;
    }

    // 1. 唯一性字段定义
    const UNIQUE_FIELDS: Record<ImportType, string[] | [string, string][]> = {
      teachers: ['employeeId'],
      classes: [['name', 'academicYear']],
      courses: ['courseCode'],
      rooms: ['roomNumber'],
    };

    // 2. 查询数据库已存在的唯一性字段集
    let existingSet = new Set<string>();
    let existingCoursesMap = new Map<string, any>();
    if (type === 'teachers') {
      const existing = await Teacher.find({}, { employeeId: 1 }).lean();
      existingSet = new Set(existing.map((t: any) => t.employeeId));
    } else if (type === 'courses') {
      const existing = await Course.find({}, { courseCode: 1, isActive: 1 }).lean();
      existingSet = new Set(existing.map((c: any) => c.courseCode));
      existingCoursesMap = new Map(existing.map((c: any) => [c.courseCode, c]));
    } else if (type === 'rooms') {
      const existing = await Room.find({}, { roomNumber: 1 }).lean();
      existingSet = new Set(existing.map((r: any) => r.roomNumber));
      console.log('【数据库中已存在的房间号】', Array.from(existingSet));
    } else if (type === 'classes') {
      const existing = await Class.find({}, { name: 1, academicYear: 1 }).lean();
      existingSet = new Set(existing.map((c: any) => `${c.name}__${c.academicYear}`));
    }

        // 3. 检查导入数据唯一性冲突（courses类型支持复活）
    const uniqueErrors: { row: number; error: string }[] = [];
    let toInsert: any[] = [];
    let toUpdate: any[] = [];
    if (type === 'courses') {
      data.forEach((row, idx) => {
        const existing = existingCoursesMap.get(row.courseCode);
        if (existing) {
          if (!existing.isActive) {
            // 软删除，允许复活
            toUpdate.push({ ...row, _id: existing._id });
          } else {
            uniqueErrors.push({ row: idx + 2, error: `课程编码 "${row.courseCode}" 已存在，不能重复导入` });
          }
        } else {
          toInsert.push(row);
        }
      });
    } else {
      data.forEach((row, idx) => {
        if (type === 'teachers' && existingSet.has(row.employeeId)) {
          uniqueErrors.push({ row: idx + 2, error: `工号 "${row.employeeId}" 已存在，不能重复导入` });
        }
        if (type === 'rooms') {
          console.log(`【检查房间号】第${idx + 2}行: roomNumber="${row.roomNumber}" (类型: ${typeof row.roomNumber})`);
          if (existingSet.has(row.roomNumber)) {
            console.log(`【房间号冲突】第${idx + 2}行: "${row.roomNumber}" 已存在`);
            uniqueErrors.push({ row: idx + 2, error: `教室编号 "${row.roomNumber}" 已存在，不能重复导入` });
          }
        }
        if (type === 'classes' && existingSet.has(`${row.name}__${row.academicYear}`)) {
          uniqueErrors.push({ row: idx + 2, error: `班级 "${row.name}" 学年 "${row.academicYear}" 已存在，不能重复导入` });
        }
      });
    }

    if (uniqueErrors.length) {
      console.log('【唯一性校验错误】', uniqueErrors);
      res.status(400).json({
        success: false,
        message: '唯一性校验未通过',
        errors: uniqueErrors,
        rowCount: data.length,
      });
      return;
    }

    const validateOnly = req.query.validateOnly === 'true';

    // 6. 返回解析结果（后续可在此处做字段校验、数据校验等�?
    if (validateOnly) {
      res.json({
        success: true,
        message: '校验通过，仅校验未导入',
        headers,
        rowCount: data.length,
        preview: data.slice(0, 5),
      });
      return;
    }

    // 实际导入
    let insertCount = 0;
    try {
      // 数据已经在验证阶段转换过了，这里只需要处理一些特殊情况
      data.forEach(row => {
        // 修正 continuousHours 字段处理
        if (row.requiresContinuous) {
          row.continuousHours = Number(row.continuousHours) || 2;
        } else {
          delete row.continuousHours;
        }
      });
      console.log('【实际插入数据库的数据】', JSON.stringify(data, null, 2));
      let updateCount = 0;
      if (type === 'courses') {
        console.log('toInsert:', toInsert.length, toInsert);
        const result = await Course.insertMany(toInsert, { ordered: false });
        console.log('insert result:', result.length);
        insertCount = result.length;
        // 复活软删除课程
        for (const row of toUpdate) {
          const {_id, ...updateData} = row;
          updateData.isActive = true;
          await Course.updateOne(
            { _id },
            { $set: { ...updateData, isActive: true } }
          );
          updateCount++;
        }
        res.json({
          success: true,
          message: `成功导入${insertCount}条新课程，复活${updateCount}条已软删除课程`,
          inserted: insertCount,
          revived: updateCount,
        });
        return;
      } else {
        const result = await MODEL_MAP[type].insertMany(data, { ordered: false });
        res.json({
          success: true,
          message: `成功导入${result.length}条数据`,
          rowCount: result.length,
        });
      }
    } catch (err) {
      const errorObj = err as any;
      if (errorObj.writeErrors) {
        const details = errorObj.writeErrors.map((e: any) => ({
          row: e.index + 2, // +2因为表头-index
          error: e.errmsg
        }));
        res.status(400).json({
          success: false,
          message: '部分数据导入失败',
          errors: details,
          inserted: typeof insertCount !== 'undefined' ? insertCount : 0
        });
        return;
      }
      res.status(500).json({
        success: false,
        message: '批量导入数据库时发生错误',
        error: (err as Error).message,
      });
    }
  }

  /**
   * 清空指定类型数据
   */
  static async clearData(req: Request, res: Response) {
    const type = req.params.type as ImportType;
    const Model = MODEL_MAP[type];
    if (!Model) {
      res.status(400).json({ success: false, message: '不支持的清空类型' });
      return;
    }

    try {
      const result = await Model.deleteMany({});
      console.log(`【清空数据】${type} 类型，删除了 ${result.deletedCount} 条记录`);
      res.json({
        success: true,
        message: `已彻底删除 ${result.deletedCount} 条 ${type} 数据`,
        deletedCount: result.deletedCount
      });
    } catch (error) {
      console.error('清空数据失败:', error);
      res.status(500).json({
        success: false,
        message: '清空数据时发生错误',
        error: (error as Error).message
      });
    }
  }
}
