const fs = require('fs');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';
const content = fs.readFileSync(filePath, 'utf-8');

// 使用 csv-parse 库
const csv = require('csv-parse/sync');
const records = csv.parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
});

console.log('总行数:', records.length);
console.log('\n=== 前5条记录 ===');
records.slice(0, 5).forEach((record, i) => {
    console.log(`\n${i+1}. Name: ${record.Name}`);
    console.log(`   Phone: "${record.Phone}"`);
    console.log(`   Address: "${record.Address}"`);
});
