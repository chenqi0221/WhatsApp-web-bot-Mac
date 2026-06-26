const fs = require('fs');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';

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

function extractContact(record) {
    const nameKeys = [
        'name', 'Name',
        '联系人', '联系人名称', '商家名称',
        'title', 'Title',
        'company', 'Company',
        'English', 'english', 'Chinese', 'chinese',
        '商家名', '店铺名称', '店名',
    ];
    let name = '';
    for (const key of nameKeys) {
        if (record[key] && String(record[key]).trim()) {
            name = String(record[key]).trim();
            break;
        }
    }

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

    return { name, phone, cleanPhone, raw: record };
}

const content = fs.readFileSync(filePath, 'utf-8');
const records = parseCSV(content);

console.log('=== CSV 分析结果 ===');
console.log('总行数:', records.length);

const extracted = records.map(extractContact);

// 统计
const withPhone = extracted.filter(c => c.phone);
const withoutPhone = extracted.filter(c => !c.phone);
const validPhone = extracted.filter(c => c.cleanPhone && c.cleanPhone.length >= 7);
const invalidPhone = extracted.filter(c => c.phone && (!c.cleanPhone || c.cleanPhone.length < 7));

console.log('\n有电话列:', withPhone.length);
console.log('无电话列:', withoutPhone.length);
console.log('有效电话(>=7位):', validPhone.length);
console.log('无效电话(<7位):', invalidPhone.length);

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

// 显示重复的电话
console.log('\n=== 重复的电话 ===');
const dupPhones = {};
validPhone.forEach(c => {
    if (!dupPhones[c.cleanPhone]) dupPhones[c.cleanPhone] = [];
    dupPhones[c.cleanPhone].push(c);
});

Object.entries(dupPhones)
    .filter(([phone, items]) => items.length > 1)
    .forEach(([phone, items]) => {
        console.log(`\n电话 ${phone} 出现 ${items.length} 次:`);
        items.forEach((item, i) => {
            console.log(`  ${i+1}. ${item.name || '无名'} | 原始: ${item.phone}`);
        });
    });

// 显示无效电话
console.log('\n=== 无效电话 (< 7位) ===');
invalidPhone.forEach((c, i) => {
    console.log(`${i+1}. ${c.name || '无名'} | 原始: ${c.phone} | 清理后: ${c.cleanPhone} | 长度: ${c.cleanPhone ? c.cleanPhone.length : 0}`);
});

// 显示无电话的记录
console.log('\n=== 无电话的记录 (前10条) ===');
withoutPhone.slice(0, 10).forEach((c, i) => {
    console.log(`${i+1}. ${c.name || '无名'}`);
});
if (withoutPhone.length > 10) {
    console.log(`... 还有 ${withoutPhone.length - 10} 条`);
}
