const fs = require('fs');
const csv = require('csv-parse/sync');

const filePath = 'C:\\Users\\admin\\Desktop\\B2B Global 获客系统\\lengdangb2b_total.csv';
const content = fs.readFileSync(filePath, 'utf-8');

const records = csv.parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
});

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

    let cleanPhone = phone;
    if (phone.startsWith('+')) {
        cleanPhone = '+' + phone.substring(1).replace(/\D/g, '');
    } else {
        cleanPhone = phone.replace(/\D/g, '');
    }

    return { name: record.Name, phone, cleanPhone };
}

const extracted = records.map(extractContact);
const validPhone = extracted.filter(c => c.cleanPhone && c.cleanPhone.length >= 7);

// 统计重复
const phoneGroups = {};
validPhone.forEach(c => {
    if (!phoneGroups[c.cleanPhone]) phoneGroups[c.cleanPhone] = [];
    phoneGroups[c.cleanPhone].push(c);
});

// 找出重复最多的
const duplicates = Object.entries(phoneGroups)
    .filter(([phone, items]) => items.length > 1)
    .sort((a, b) => b[1].length - a[1].length);

console.log('=== 重复最多的电话号码 TOP 20 ===\n');
duplicates.slice(0, 20).forEach(([phone, items], i) => {
    console.log(`${i+1}. 电话: ${phone}`);
    console.log(`   重复次数: ${items.length}`);
    console.log(`   商家名称:`);
    items.forEach((item, idx) => {
        console.log(`     ${idx+1}. ${item.name || '无名'}`);
    });
    console.log('');
});

console.log(`\n总重复组数: ${duplicates.length}`);
console.log(`总重复次数: ${duplicates.reduce((sum, [_, items]) => sum + items.length, 0)}`);
