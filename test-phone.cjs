const fs = require('fs');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';
const content = fs.readFileSync(filePath, 'utf-8');

// Simple CSV parser
function parseCSV(content) {
    const lines = content.split('\n').filter(line => line.trim());
    const headers = lines[0].split(',').map(h => h.trim());
    const records = [];
    
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        const record = {};
        headers.forEach((h, idx) => {
            record[h] = values[idx] ? values[idx].trim() : '';
        });
        records.push(record);
    }
    return records;
}

const records = parseCSV(content);

console.log('总行数:', records.length);

// 检查前10条记录的 Phone 列
console.log('\n=== 前10条记录的 Phone 列 ===');
records.slice(0, 10).forEach((record, i) => {
    console.log(`${i+1}. Phone列: "${record.Phone || ''}"`);
});

// 检查第200-210条
console.log('\n=== 第200-210条记录的 Phone 列 ===');
records.slice(199, 210).forEach((record, i) => {
    console.log(`${200+i}. Phone列: "${record.Phone || ''}"`);
});

// 统计各种电话格式
const withPrefix = records.filter(r => r.Phone && r.Phone.includes('电话')).length;
const withTraditional = records.filter(r => r.Phone && r.Phone.includes('電話')).length;
const directNumber = records.filter(r => r.Phone && r.Phone.startsWith('+')).length;
const emptyPhone = records.filter(r => !r.Phone || !r.Phone.trim()).length;

console.log('\n=== 电话格式统计 ===');
console.log('中文"电话:"前缀:', withPrefix);
console.log('繁体"電話號碼:"前缀:', withTraditional);
console.log('直接号码(+开头):', directNumber);
console.log('空电话:', emptyPhone);
console.log('其他格式:', records.length - withPrefix - withTraditional - directNumber - emptyPhone);
