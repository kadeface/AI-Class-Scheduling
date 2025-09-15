const mongoose = require('mongoose');

// 定义Room Schema
const RoomSchema = new mongoose.Schema({
  name: String,
  roomNumber: String,
  type: String,
  capacity: Number,
  building: String,
  floor: Number,
  equipment: String,
  isActive: Boolean
}, { timestamps: true });

const Room = mongoose.model('Room', RoomSchema);

// 类型映射表 - 根据房间名称推断正确的类型
const typeMapping = {
  '美术教室': '美术室',
  '美术室': '美术室',
  '电脑教室': '计算机房',
  '计算机房': '计算机房',
  '电脑房': '计算机房',
  '音乐教室': '音乐室',
  '音乐室': '音乐室',
  '舞蹈教室': '舞蹈室',
  '舞蹈室': '舞蹈室',
  '体育教室': '体育室',
  '体育室': '体育室',
  '操场': '操场',
  '体育馆': '体育馆',
  '图书馆': '图书馆',
  '会议室': '会议室',
  '实验室': '实验室',
  '语音室': '语音室',
  '多媒体教室': '多媒体教室',
  '普通教室': '普通教室'
};

async function fixRoomEncoding() {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai-class-scheduling');
    console.log('数据库连接成功');
    
    const rooms = await Room.find({});
    console.log(`找到 ${rooms.length} 个房间`);
    
    let updatedCount = 0;
    
    for (const room of rooms) {
      let needsUpdate = false;
      const updates = {};
      
      // 检查并修复房间名称
      if (room.name && room.name.includes('')) {
        // 根据房间号推断名称
        if (room.roomNumber === '512') {
          updates.name = '美术教室2';
          updates.type = '美术室';
          needsUpdate = true;
        } else if (room.roomNumber === '511') {
          updates.name = '美术教室1';
          updates.type = '美术室';
          needsUpdate = true;
        } else if (room.roomNumber === '311') {
          updates.name = '音乐教室1';
          updates.type = '音乐室';
          needsUpdate = true;
        } else if (room.roomNumber === '312') {
          updates.name = '音乐教室2';
          updates.type = '音乐室';
          needsUpdate = true;
        } else if (room.roomNumber === '411') {
          updates.name = '电脑教室1';
          updates.type = '计算机房';
          needsUpdate = true;
        } else if (room.roomNumber === '412') {
          updates.name = '电脑教室2';
          updates.type = '计算机房';
          needsUpdate = true;
        } else if (room.roomNumber === '510') {
          updates.name = '五年级';
          updates.type = '普通教室';
          needsUpdate = true;
        } else if (room.roomNumber.startsWith('101')) {
          updates.name = `操场${room.roomNumber.slice(-1)}`;
          updates.type = '操场';
          needsUpdate = true;
        }
      }
      
      // 检查并修复类型
      if (room.type && room.type.includes('')) {
        // 根据房间名称推断类型
        for (const [key, value] of Object.entries(typeMapping)) {
          if (room.name && room.name.includes(key)) {
            updates.type = value;
            needsUpdate = true;
            break;
          }
        }
      }
      
      // 检查并修复建筑信息
      if (room.building && room.building.includes('')) {
        updates.building = '第一教学楼';
        needsUpdate = true;
      }
      
      // 检查并修复设备信息
      if (room.equipment && room.equipment.includes('')) {
        updates.equipment = '投影仪,电脑,音响设备';
        needsUpdate = true;
      }
      
      if (needsUpdate) {
        await Room.updateOne({ _id: room._id }, { $set: updates });
        console.log(`更新房间: ${room.roomNumber} -> ${updates.name || room.name} (${updates.type || room.type})`);
        updatedCount++;
      }
    }
    
    console.log(`\n修复完成，共更新了 ${updatedCount} 个房间`);
    
    // 显示修复后的结果
    const fixedRooms = await Room.find({}).select('name roomNumber type capacity building equipment');
    console.log('\n修复后的房间列表:');
    fixedRooms.forEach((room, index) => {
      console.log(`${index + 1}. ${room.name} (${room.roomNumber}) - ${room.type} - 容量:${room.capacity} - 建筑:${room.building || '无'}`);
    });
    
    await mongoose.disconnect();
    console.log('\n数据库连接已关闭');
  } catch (error) {
    console.error('错误:', error);
  }
}

fixRoomEncoding();