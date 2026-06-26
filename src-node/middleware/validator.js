const { BadRequestError } = require('./error-handler');

function validate(schema) {
    return (req, res, next) => {
        const errors = [];

        for (const [field, rules] of Object.entries(schema)) {
            const value = req.body?.[field] ?? req.query?.[field] ?? req.params?.[field];

            if (rules.required && (value === undefined || value === null || value === '')) {
                errors.push(`缺少必填参数: ${field}`);
                continue;
            }

            if (value === undefined || value === null) continue;

            if (rules.type === 'number') {
                const num = Number(value);
                if (isNaN(num)) {
                    errors.push(`${field} 必须是数字`);
                } else if (rules.min !== undefined && num < rules.min) {
                    errors.push(`${field} 不能小于 ${rules.min}`);
                } else if (rules.max !== undefined && num > rules.max) {
                    errors.push(`${field} 不能大于 ${rules.max}`);
                }
            }

            if (rules.type === 'string' && rules.maxLength && String(value).length > rules.maxLength) {
                errors.push(`${field} 不能超过 ${rules.maxLength} 个字符`);
            }

            if (rules.enum && !rules.enum.includes(value)) {
                errors.push(`${field} 必须是以下之一: ${rules.enum.join(', ')}`);
            }
        }

        if (errors.length > 0) {
            throw new BadRequestError(errors.join('; '));
        }

        next();
    };
}

module.exports = { validate };