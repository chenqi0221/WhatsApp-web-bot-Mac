const fs = require('fs');
const path = require('path');
const csv = require('csv-parse/sync');
const logger = require('../utils/logger');
const recipientHistoryRepo = require('../db/repositories/recipient-history-repository');
const { getDb } = require('../db/connection');

// In-memory storage for imported contacts (per session)
const importedContactsMap = new Map();

const SETTINGS_KEY = 'last_imported_contacts';

/**
 * 持久化导入的联系人数据到 settings 表
 */
function persistImportedContacts(sessionId, data) {
    try {
        const db = getDb();
        const payload = JSON.stringify({ sessionId, ...data });
        db.prepare(`
            INSERT INTO settings (key, value, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = datetime('now')
        `).run(SETTINGS_KEY, payload);
        logger.info(`Persisted ${data.contacts?.length || 0} imported contacts to settings`);
    } catch (e) {
        logger.error('Persist imported contacts failed:', e.message);
    }
}

/**
 * 从 settings 表恢复导入的联系人数据
 */
function restoreImportedContacts(sessionId) {
    try {
        const db = getDb();
        const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(SETTINGS_KEY);
        if (row && row.value) {
            const data = JSON.parse(row.value);
            if (data.sessionId === sessionId || !data.sessionId) {
                importedContactsMap.set(sessionId, {
                    contacts: data.contacts || [],
                    importedAt: data.importedAt || new Date().toISOString(),
                    source: data.source || 'restored',
                    total: data.total || (data.contacts?.length || 0),
                });
                logger.info(`Restored ${data.contacts?.length || 0} imported contacts from settings`);
                return true;
            }
        }
    } catch (e) {
        logger.error('Restore imported contacts failed:', e.message);
    }
    return false;
}

/**
 * 清除持久化的导入联系人数据
 */
function clearPersistedContacts() {
    try {
        const db = getDb();
        db.prepare('DELETE FROM settings WHERE key = ?').run(SETTINGS_KEY);
        logger.info('Cleared persisted imported contacts');
    } catch (e) {
        logger.error('Clear persisted contacts failed:', e.message);
    }
}

/**
 * 对导入的联系人进行已群发去重
 * @returns {Object} { uniqueContacts, skippedContacts, skippedCount }
 */
function dedupAgainstHistory(contacts) {
    const checkResult = recipientHistoryRepo.batchCheck(contacts.map(c => ({
        number: c.phone,
        phone: c.phone,
        id: c.id,
        wa_id: c.id,
        name: c.name,
    })));

    const sentPhones = new Set(checkResult.sent.map(s => s.number || s.phone));
    const skippedContacts = [];
    const uniqueContacts = contacts.filter(c => {
        if (sentPhones.has(c.phone)) {
            const history = checkResult.sent.find(s => (s.number || s.phone) === c.phone);
            skippedContacts.push({
                ...c,
                skipReason: 'already_sent',
                lastSentAt: history?.history?.last_sent_at || null,
                lastAccountId: history?.history?.last_account_id || null,
            });
            return false;
        }
        return true;
    });

    return { uniqueContacts, skippedContacts, skippedCount: skippedContacts.length };
}

function parseCSV(content) {
    const records = csv.parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
    });
    return records;
}

function extractContact(record) {
    // Try common column names for name
    const nameKeys = [
        'name', 'Name',
        '联系人', '联系人名称', '商家名称',
        'title', 'Title',
        'company', 'Company',
        'English', 'english', 'Chinese', 'chinese',  // B2B scraper format
        '商家名', '店铺名称', '店名',
    ];
    let name = '';
    for (const key of nameKeys) {
        if (record[key] && String(record[key]).trim()) {
            name = String(record[key]).trim();
            break;
        }
    }

    // Try common column names for phone
    const phoneKeys = ['phone', 'Phone', '电话', '手机号', '手机号码', '电话号', 'mobile', 'Mobile', 'tel', 'Tel'];
    let phone = '';
    for (const key of phoneKeys) {
        if (record[key] && record[key].trim()) {
            phone = record[key].trim();
            break;
        }
    }

    // If no explicit phone column, try to find any column that looks like a phone number
    if (!phone) {
        for (const [key, value] of Object.entries(record)) {
            const str = String(value).trim();
            // Match phone-like numbers (at least 7 digits, optional + prefix)
            if (/^\+?\d[\d\s\-\(\)]{6,}$/.test(str)) {
                phone = str;
                break;
            }
        }
    }

    // Clean phone number: remove non-digit except leading +
    let cleanPhone = phone;
    if (phone.startsWith('+')) {
        cleanPhone = '+' + phone.substring(1).replace(/\D/g, '');
    } else {
        cleanPhone = phone.replace(/\D/g, '');
    }

    // Restore WhatsApp check status from CSV if present
    const statusKeys = ['whatsappstatus', 'WhatsAppStatus', 'WhatsApp Status', 'whatsapp_status'];
    let whatsappStatus = 'unchecked';
    for (const key of statusKeys) {
        if (record[key]) {
            const val = String(record[key]).trim().toLowerCase();
            if (val === 'yes' || val === '有' || val === 'true' || val === '1') {
                whatsappStatus = 'yes';
            } else if (val === 'no' || val === '无' || val === 'false' || val === '0') {
                whatsappStatus = 'no';
            }
            break;
        }
    }

    const checkedAtKeys = ['checkedat', 'CheckedAt', 'Checked At', 'checked_at', '检查时间'];
    let checkedAt = null;
    for (const key of checkedAtKeys) {
        if (record[key]) {
            checkedAt = String(record[key]).trim();
            break;
        }
    }

    return { name, phone, cleanPhone, whatsappStatus, checkedAt, raw: record };
}

function createImportedContactsRoutes(app) {
    // Scan project root for CSV files
    app.get('/api/imported-contacts/scan-csv', (req, res) => {
        try {
            const projectRoot = path.resolve(__dirname, '..', '..');
            const files = fs.readdirSync(projectRoot);
            const csvFiles = files
                .filter(f => f.toLowerCase().endsWith('.csv'))
                .map(f => ({
                    name: f,
                    path: path.join(projectRoot, f),
                }));

            res.json({ success: true, files: csvFiles });
        } catch (e) {
            logger.error('Scan CSV error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Preview CSV file contents
    app.post('/api/imported-contacts/preview-csv', (req, res) => {
        try {
            const { filePath } = req.body;
            if (!filePath || !fs.existsSync(filePath)) {
                return res.json({ success: false, error: '文件不存在' });
            }

            const content = fs.readFileSync(filePath, 'utf-8');
            const records = parseCSV(content);

            // Extract contacts from first 20 rows for preview
            const contacts = records.slice(0, 20).map(extractContact).map((c, index) => ({
                id: `imported_${index}`,
                name: c.name || c.cleanPhone,
                phone: c.cleanPhone,
                rawName: c.name,
                source: path.basename(filePath),
                whatsappStatus: c.whatsappStatus || 'unchecked',
                checkedAt: c.checkedAt || null,
            }));
            const columns = records.length > 0 ? Object.keys(records[0]) : [];

            res.json({
                success: true,
                total: records.length,
                preview: contacts,
                contacts: contacts,
                columns,
                fileName: path.basename(filePath),
            });
        } catch (e) {
            logger.error('Preview CSV error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Import contacts from CSV file
    app.post('/api/imported-contacts/import', (req, res) => {
        try {
            const { filePath, sessionId = 'default' } = req.body;
            if (!filePath || !fs.existsSync(filePath)) {
                return res.json({ success: false, error: '文件不存在' });
            }

            const content = fs.readFileSync(filePath, 'utf-8');
            const records = parseCSV(content);

            const contacts = records
                .map(extractContact)
                .filter(c => c.cleanPhone && c.cleanPhone.length >= 7)
                .map((c, index) => ({
                    id: `imported_${index}`,
                    name: c.name || c.cleanPhone,
                    phone: c.cleanPhone,
                    rawName: c.name,
                    source: path.basename(filePath),
                    whatsappStatus: c.whatsappStatus || 'unchecked',
                    checkedAt: c.checkedAt || null,
                }));

            // Deduplicate by phone
            const seen = new Set();
            const phoneUniqueContacts = contacts.filter(c => {
                if (seen.has(c.phone)) return false;
                seen.add(c.phone);
                return true;
            });

            // Deduplicate against broadcast history
            const { uniqueContacts, skippedContacts, skippedCount } = dedupAgainstHistory(phoneUniqueContacts);

            const data = {
                contacts: uniqueContacts,
                importedAt: new Date().toISOString(),
                source: path.basename(filePath),
                total: uniqueContacts.length,
            };
            importedContactsMap.set(sessionId, data);
            persistImportedContacts(sessionId, data);

            logger.info(`Imported ${uniqueContacts.length} contacts from ${filePath}, skipped ${skippedCount} already sent`);

            res.json({
                success: true,
                count: uniqueContacts.length,
                imported: uniqueContacts.length,
                skipped: skippedCount,
                skippedContacts: skippedContacts.slice(0, 50),
                contacts: uniqueContacts,
            });
        } catch (e) {
            logger.error('Import CSV error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Preview CSV from uploaded content
    app.post('/api/imported-contacts/preview-content', (req, res) => {
        try {
            const { content, fileName } = req.body;
            if (!content) {
                return res.json({ success: false, error: '文件内容为空' });
            }

            const records = parseCSV(content);

            // Extract contacts from first 20 rows for preview
            const contacts = records.slice(0, 20).map(extractContact).map((c, index) => ({
                id: `imported_${index}`,
                name: c.name || c.cleanPhone,
                phone: c.cleanPhone,
                rawName: c.name,
                source: fileName || 'uploaded.csv',
                whatsappStatus: c.whatsappStatus || 'unchecked',
                checkedAt: c.checkedAt || null,
            }));
            const columns = records.length > 0 ? Object.keys(records[0]) : [];

            res.json({
                success: true,
                total: records.length,
                preview: contacts,
                contacts: contacts,
                columns,
                fileName: fileName || 'uploaded.csv',
            });
        } catch (e) {
            logger.error('Preview content error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Import from uploaded file content
    app.post('/api/imported-contacts/import-content', (req, res) => {
        try {
            const { content, fileName, sessionId = 'default' } = req.body;
            if (!content) {
                return res.json({ success: false, error: '文件内容为空' });
            }

            const records = parseCSV(content);

            const contacts = records
                .map(extractContact)
                .filter(c => c.cleanPhone && c.cleanPhone.length >= 7)
                .map((c, index) => ({
                    id: `imported_${index}`,
                    name: c.name || c.cleanPhone,
                    phone: c.cleanPhone,
                    rawName: c.name,
                    source: fileName || 'uploaded.csv',
                    whatsappStatus: c.whatsappStatus || 'unchecked',
                    checkedAt: c.checkedAt || null,
                }));

            // Deduplicate by phone
            const seen = new Set();
            const phoneUniqueContacts = contacts.filter(c => {
                if (seen.has(c.phone)) return false;
                seen.add(c.phone);
                return true;
            });

            // Deduplicate against broadcast history
            const { uniqueContacts, skippedContacts, skippedCount } = dedupAgainstHistory(phoneUniqueContacts);

            const data = {
                contacts: uniqueContacts,
                importedAt: new Date().toISOString(),
                source: fileName || 'uploaded.csv',
                total: uniqueContacts.length,
            };
            importedContactsMap.set(sessionId, data);
            persistImportedContacts(sessionId, data);

            logger.info(`Imported ${uniqueContacts.length} contacts from uploaded file, skipped ${skippedCount} already sent`);

            res.json({
                success: true,
                count: uniqueContacts.length,
                imported: uniqueContacts.length,
                skipped: skippedCount,
                skippedContacts: skippedContacts.slice(0, 50),
                contacts: uniqueContacts,
            });
        } catch (e) {
            logger.error('Import content error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Get imported contacts
    app.get('/api/imported-contacts', (req, res) => {
        const sessionId = req.query.sessionId || 'default';
        let data = importedContactsMap.get(sessionId);
        // Try restore from settings if not in memory
        if (!data) {
            const restored = restoreImportedContacts(sessionId);
            if (restored) {
                data = importedContactsMap.get(sessionId);
            }
        }
        if (!data) {
            return res.json({ success: true, contacts: [], total: 0 });
        }
        res.json({
            success: true,
            contacts: data.contacts,
            total: data.total,
            source: data.source,
            importedAt: data.importedAt,
        });
    });

    // Clear imported contacts
    app.post('/api/imported-contacts/clear', (req, res) => {
        const sessionId = req.body.sessionId || 'default';
        importedContactsMap.delete(sessionId);
        clearPersistedContacts();
        res.json({ success: true });
    });

    // Check if a phone number has WhatsApp
    app.post('/api/imported-contacts/check-whatsapp', async (req, res) => {
        const { phone, sessionId = 'default' } = req.body;
        if (!phone) {
            return res.json({ success: false, error: '请提供电话号码' });
        }

        if (!req.clientRef.client) {
            return res.json({ success: false, error: 'WhatsApp 客户端未连接' });
        }

        try {
            // Format phone number
            let cleanPhone = phone.replace(/[^0-9]/g, '');
            if (!cleanPhone.startsWith('86') && cleanPhone.length === 11) {
                cleanPhone = '86' + cleanPhone;
            }

            // Use whatsapp-web.js getNumberId to check if registered
            const numberId = await req.clientRef.client.getNumberId(cleanPhone);

            const hasWhatsApp = !!numberId;
            let waName = null;

            // If registered, try to get the contact's WhatsApp display name
            if (hasWhatsApp && numberId._serialized) {
                try {
                    logger.debug('About to call getContactById', {
                        module: 'contact-check',
                        phone: cleanPhone,
                        serialized: numberId._serialized,
                        step: 'getContactById',
                    });

                    const contactInfo = await req.clientRef.client.getContactById(numberId._serialized);

                    logger.debug('getContactById result', {
                        module: 'contact-check',
                        phone: cleanPhone,
                        hasContact: !!contactInfo,
                        step: 'getContactById',
                    });

                    if (contactInfo) {
                        logger.debug('Contact detailed fields', {
                            module: 'contact-check',
                            phone: cleanPhone,
                            pushname: contactInfo.pushname,
                            name: contactInfo.name,
                            shortName: contactInfo.shortName,
                            displayName: contactInfo.displayName,
                            verifiedName: contactInfo.verifiedName,
                            number: contactInfo.number,
                            isUser: contactInfo.isUser,
                            isBusiness: contactInfo.isBusiness,
                        });

                        waName = contactInfo.pushname || contactInfo.name || contactInfo.shortName || contactInfo.displayName || contactInfo.verifiedName || null;

                        logger.debug('Final waName determined', {
                            module: 'contact-check',
                            phone: cleanPhone,
                            waName: waName,
                            source: 'getContactById',
                        });
                    }

                    // If getContactById didn't return a name, try getChatById
                    if (!waName) {
                        try {
                            logger.debug('Trying getChatById', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                serialized: numberId._serialized,
                                step: 'getChatById',
                            });

                            const chatInfo = await req.clientRef.client.getChatById(numberId._serialized);

                            logger.debug('getChatById result', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                hasChat: !!chatInfo,
                                step: 'getChatById',
                            });

                            if (chatInfo) {
                                logger.debug('Chat detailed fields', {
                                    module: 'contact-check',
                                    phone: cleanPhone,
                                    name: chatInfo.name,
                                    isGroup: chatInfo.isGroup,
                                    contactPushname: chatInfo.contact?.pushname,
                                    contactName: chatInfo.contact?.name,
                                    contactShortName: chatInfo.contact?.shortName,
                                });

                                waName = chatInfo.name || chatInfo.contact?.pushname || chatInfo.contact?.name || chatInfo.contact?.shortName || null;

                                logger.debug('Final waName determined', {
                                    module: 'contact-check',
                                    phone: cleanPhone,
                                    waName: waName,
                                    source: 'getChatById',
                                });
                            }
                        } catch (chatErr) {
                            logger.error('Failed to get chat info', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                error: chatErr.message,
                                step: 'getChatById',
                            });
                        }
                    }

                    // If still no name, try using pupPage.evaluate to access WhatsApp Web Store directly
                    if (!waName) {
                        try {
                            logger.debug('Trying Store API', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                serialized: numberId._serialized,
                                step: 'storeApi',
                            });

                            const storeContact = await req.clientRef.client.pupPage.evaluate((contactId) => {
                                const contact = window.Store.Contact.get(contactId);
                                return contact ? {
                                    name: contact.name,
                                    pushname: contact.pushname,
                                    shortName: contact.shortName,
                                    displayName: contact.displayName,
                                    verifiedName: contact.verifiedName,
                                    formattedName: contact.formattedName,
                                    plaintextDisabled: contact.plaintextDisabled,
                                } : null;
                            }, numberId._serialized);

                            logger.debug('Store API result', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                hasStoreContact: !!storeContact,
                                storeContact: storeContact,
                                step: 'storeApi',
                            });

                            if (storeContact) {
                                waName = storeContact.pushname || storeContact.name || storeContact.shortName || storeContact.displayName || storeContact.verifiedName || storeContact.formattedName || null;

                                logger.debug('Final waName determined', {
                                    module: 'contact-check',
                                    phone: cleanPhone,
                                    waName: waName,
                                    source: 'storeApi',
                                });
                            }
                        } catch (storeErr) {
                            logger.error('Failed to get Store info', {
                                module: 'contact-check',
                                phone: cleanPhone,
                                error: storeErr.message,
                                step: 'storeApi',
                            });
                        }
                    }
                } catch (contactErr) {
                    logger.error('Failed to get contact info', {
                        module: 'contact-check',
                        phone: cleanPhone,
                        error: contactErr.message,
                        step: 'getContactById',
                    });
                }
            } else {
                logger.debug('Skipping getContactById', {
                    module: 'contact-check',
                    phone: cleanPhone,
                    hasWhatsApp: hasWhatsApp,
                    hasSerialized: !!numberId?._serialized,
                });
            }

            // Save result back to imported contacts
            const data = importedContactsMap.get(sessionId);
            if (data) {
                const contact = data.contacts.find(c => c.phone === phone || c.phone.replace(/[^0-9]/g, '') === cleanPhone);
                if (contact) {
                    contact.whatsappStatus = hasWhatsApp ? 'yes' : 'no';
                    contact.checkedAt = new Date().toISOString();
                    // Update name with WhatsApp display name if available and current name is empty or just the phone number
                    if (waName && (!contact.rawName || contact.rawName === contact.phone)) {
                        contact.name = waName;
                        contact.rawName = waName;
                        logger.info(`[check-whatsapp] Updated contact name for ${phone} to: ${waName}`);
                    }
                    logger.info(`Check WhatsApp result saved: ${phone} -> ${contact.whatsappStatus}, name=${contact.name}`);
                }
            }

            res.json({
                success: true,
                hasWhatsApp,
                phone: cleanPhone,
                numberId: numberId ? numberId._serialized : null,
                waName,
                debug: {
                    hasWhatsApp,
                    serialized: numberId?._serialized || null,
                    waName,
                }
            });
        } catch (e) {
            logger.error('Check WhatsApp error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });
}

function getImportedContacts(sessionId = 'default') {
    let data = importedContactsMap.get(sessionId);
    if (!data) {
        const restored = restoreImportedContacts(sessionId);
        if (restored) {
            data = importedContactsMap.get(sessionId);
        }
    }
    return data ? data.contacts : [];
}

module.exports = { createImportedContactsRoutes, getImportedContacts };