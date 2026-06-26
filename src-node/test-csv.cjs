const fs = require('fs');
const csv = require('csv-parse/sync');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';
const content = fs.readFileSync(filePath, 'utf-8');

const records = csv.parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
});

console.log('总行数:', records.length);

const withPhone = records.filter(r => r.Phone && r.Phone.trim()).length;
const withPrefix = records.filter(r => r.Phone && (r.Phone.includes('电话') || r.Phone.includes('電話'))).length;
const direct = records.filter(r => r.Phone && r.Phone.startsWith('+')).length;
const emptyPhone = records.filter(r => !r.Phone || !r.Phone.trim()).length;

console.log('有电话:', withPhone);
console.log('中文/繁体前缀:', withPrefix);
console.log('直接号码:', direct);
console.log('空电话:', emptyPhone);
console.log('其他格式:', records.length - withPhone);

// 模拟 extractContact 逻辑
function extractContact(record) {
    const phoneKeys = ['phone', 'Phone', '电话', '手机号', '手机号码', '电话号', 'mobile', 'Mobile', 'tel', 'Tel'];
    let phone = '';
    for (const key of phoneKeys) {
        if (record[key] && record[key].trim()) {
            phone = record[key].trim();
            break;
        }
    }

    if (!phone) {
        for (const [key, value] of Object.entries(record)) {
            const str = String(value).trim();
            if (/^\+?\d[\d\s\-\(\)]{6,}$/.test(str)) {
                phone = str;
                break;
            }
        }
    }

    let cleanPhone = phone;
    if (phone.startsWith('+')) {
        cleanPhone = '+' + phone.substring(1).replace(/\D/g, '');
    } else {
        cleanPhone = phone.replace(/\D/g, '');
    }

    return { phone, cleanPhone };
}

const extracted = records.map(extractContact);
const validPhone = extracted.filter(c => c.cleanPhone && c.cleanPhone.length >= 7);
const invalidPhone = extracted.filter(c => c.phone && (!c.cleanPhone || c.cleanPhone.length < 7));

console.log('\n提取后有效电话(>=7位):', validPhone.length);
console.log('提取后无效电话(<7位):', invalidPhone.length);

// 去重统计
const seen = new Set();
const duplicates = [];
const unique = [];

validPhone.forEach(c => {
    if (seen.has(c.cleanPhone)) {
        duplicates.push(c);
    } else {
        seen.add(c.cleanPhone);
        unique.push(c);
    }
});

console.log('\n去重前:', validPhone.length);
console.log('重复数:', duplicates.length);
console.log('去重后:', unique.length);
