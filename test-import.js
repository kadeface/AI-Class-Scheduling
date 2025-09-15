const testData = [
  {
    "课程名称*": "测试课程",
    "课程代码*": "TEST001",
    "学科*": "语文",
    "周课时*": 1,
    "需要连排*": false,
    "连排课时": "-",
    "教室类型要求": "普通教室",
    "设备要求": "投影仪",
    "描述": "测试课程"
  }
];

async function testImport() {
  try {
    console.log('开始测试导入...');
    const response = await fetch('http://localhost:3001/api/import/courses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(testData)
    });
    
    const result = await response.json();
    console.log('响应状态:', response.status);
    console.log('响应结果:', JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('请求失败:', error);
  }
}

testImport();