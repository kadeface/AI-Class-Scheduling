/**
 * 教室/场室数据模型
 * 
 * 定义各类教学场所的数据结构，包括普通教室、专用教室、体育场地等
 */

import mongoose, { Document, Schema } from 'mongoose';

/**
 * 教室接口定义
 */
export interface IRoom extends Document {
  name: string;
  roomNumber: string;
  type: string;
  capacity: number;
  building?: string;
  floor?: number;
  equipment: string;
  assignedClass?: mongoose.Types.ObjectId;
  isActive: boolean;
  unavailableSlots?: {
    dayOfWeek: number;
    periods: number[];
    reason?: string;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 不可用时间段Schema
 */
const UnavailableSlotSchema = new Schema({
  dayOfWeek: {
    type: Number,
    required: true,
    min: [0, '星期必须在0-6之间'],
    max: [6, '星期必须在0-6之间']
  },
  periods: [{
    type: Number,
    required: true,
    min: [1, '节次必须大于0'],
    max: [12, '节次不能超过12']
  }],
  reason: {
    type: String,
    trim: true,
    maxlength: [200, '原因说明不能超过200个字符']
  }
}, { _id: false });

/**
 * 教室Schema定义
 */
const RoomSchema = new Schema<IRoom>({
  name: {
    type: String,
    required: [true, '教室名称不能为空'],
    trim: true,
    maxlength: [100, '教室名称不能超过100个字符']
  },
  
  roomNumber: {
    type: String,
    required: [true, '教室编号不能为空'],
    trim: true,
    maxlength: [50, '教室编号不能超过50个字符']
  },
  
  type: {
    type: String,
    required: [true, '教室类型不能为空'],
    trim: true,
    maxlength: [50, '教室类型不能超过50个字符'],
    index: true  // 添加索引优化查询性能
  },
  
  capacity: {
    type: Number,
    required: [true, '教室容量不能为空'],
    min: [1, '教室容量不能小于1'],
    max: [500, '教室容量不能超过500']
  },
  
  building: {
    type: String,
    trim: true,
    maxlength: [50, '楼栋名称不能超过50个字符']
  },
  
  floor: {
    type: Number,
    min: [-3, '楼层不能低于-3'],
    max: [50, '楼层不能超过50']
  },
  
  equipment: {
    type: String,
    required: false,
    trim: true,
    maxlength: [500, '设备描述不能超过500个字符']
  },
  
  assignedClass: {
    type: Schema.Types.ObjectId,
    ref: 'Class',
    required: false
  },
  
  isActive: {
    type: Boolean,
    default: true
  },
  
  unavailableSlots: [UnavailableSlotSchema]
}, {
  timestamps: true,
  versionKey: false
});

/**
 * 创建索引
 */
RoomSchema.index({ roomNumber: 1 }, { unique: true });
RoomSchema.index({ type: 1, capacity: 1 });
RoomSchema.index({ building: 1, floor: 1 });
RoomSchema.index({ isActive: 1 });
RoomSchema.index({ assignedClass: 1 });

/**
 * 虚拟字段：教室完整位置
 */
RoomSchema.virtual('fullLocation').get(function(this: IRoom) {
  if (this.building && this.floor !== undefined) {
    return `${this.building}${this.floor}楼${this.name}`;
  }
  return this.name;
});

/**
 * 静态方法：根据类型和容量查找可用教室
 * 
 * Args:
 *   type: 教室类型
 *   minCapacity: 最小容量要求
 *   equipment?: 设备要求
 * 
 * Returns:
 *   Promise<IRoom[]>: 符合条件的教室列表
 */
RoomSchema.statics.findAvailableRooms = function(
  type: string, 
  minCapacity: number, 
  equipment?: string[]
) {
  const query: any = {
    type,
    capacity: { $gte: minCapacity },
    isActive: true
  };
  
  if (equipment && equipment.length > 0) {
    // 对于字符串类型的equipment字段，使用正则表达式匹配
    const equipmentRegex = equipment.map(eq => new RegExp(eq, 'i'));
    query.equipment = { $in: equipmentRegex };
  }
  
  return this.find(query).populate('assignedClass');
};

export const Room = mongoose.model<IRoom>('Room', RoomSchema);
