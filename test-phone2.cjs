const fs = require('fs');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';
const content = fs.readFileSync(filePath, 'utf-8');

// 获取第一行数据
const lines = content.split('\n').filter(line => line.trim());
const headers = lines[0].split(',');
const firstData = lines[1];

console.log('表头:', headers);
console.log('\n第一行数据:', firstData);
console.log('\n第一行数据分割后:');
const values = firstData.split(',');
values.forEach((v, i) => {
    console.log(`  列${i} (${headers[i] || '未知'}): "${v}"`);
});
