const mongoose = require('mongoose');

// 定义Room Schema（简化版）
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

async function checkRooms() {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai-class-scheduling');
    console.log('数据库连接成功');
    
    const rooms = await Room.find({}).select('name roomNumber type capacity building floor equipment isActive').lean();
    console.log('总房间数:', rooms.length);
    
    // 统计房间类型
    const typeStats = {};
    rooms.forEach(room => {
      typeStats[room.type] = (typeStats[room.type] || 0) + 1;
    });
    
    console.log('\n房间类型统计:');
    Object.entries(typeStats).forEach(([type, count]) => {
      console.log(`  ${type}: ${count}个`);
    });
    
    console.log('\n前20个房间详情:');
    rooms.slice(0, 20).forEach((room, index) => {
      console.log(`${index + 1}. 名称: ${room.name}, 房间号: ${room.roomNumber}, 类型: ${room.type}, 容量: ${room.capacity}, 建筑: ${room.building || '无'}, 楼层: ${room.floor || '无'}`);
    });
    
    // 检查是否有重复的房间号
    const roomNumbers = rooms.map(r => r.roomNumber);
    const duplicates = roomNumbers.filter((item, index) => roomNumbers.indexOf(item) !== index);
    if (duplicates.length > 0) {
      console.log('\n重复的房间号:', [...new Set(duplicates)]);
    }
    
    await mongoose.disconnect();
    console.log('\n数据库连接已关闭');
  } catch (error) {
    console.error('错误:', error);
  }
}

checkRooms();