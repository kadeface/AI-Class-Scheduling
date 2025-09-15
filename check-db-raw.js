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

async function checkRawData() {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai-class-scheduling');
    console.log('数据库连接成功');
    
    const rooms = await Room.find({}).select('name roomNumber type capacity building floor equipment isActive').lean();
    console.log(`找到 ${rooms.length} 个房间`);
    
    // 显示前10个房间的原始数据
    console.log('\n前10个房间的原始数据:');
    rooms.slice(0, 10).forEach((room, index) => {
      console.log(`${index + 1}. 名称: "${room.name}" (${Buffer.from(room.name, 'utf8').toString('hex')})`);
      console.log(`   房间号: "${room.roomNumber}"`);
      console.log(`   类型: "${room.type}" (${Buffer.from(room.type, 'utf8').toString('hex')})`);
      console.log(`   建筑: "${room.building}" (${Buffer.from(room.building, 'utf8').toString('hex')})`);
      console.log(`   设备: "${room.equipment}" (${Buffer.from(room.equipment, 'utf8').toString('hex')})`);
      console.log('---');
    });
    
    // 统计类型
    const typeStats = {};
    rooms.forEach(room => {
      typeStats[room.type] = (typeStats[room.type] || 0) + 1;
    });
    
    console.log('\n类型统计:');
    Object.entries(typeStats).forEach(([type, count]) => {
      console.log(`  "${type}" (${Buffer.from(type, 'utf8').toString('hex')}): ${count}个`);
    });
    
    await mongoose.disconnect();
    console.log('\n数据库连接已关闭');
  } catch (error) {
    console.error('错误:', error);
  }
}

checkRawData();