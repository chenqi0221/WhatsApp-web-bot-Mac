const {
    getBroadcastProgress,
    stopBroadcast,
    runBroadcast,
    getSessionSentContacts,
    clearSessionSentContacts,
} = require('../services/broadcast');
const { canSend } = require('../services/rate-limiter');
const { resolveClient } = require('../services/client-manager');
const { getImportedContacts } = require('./imported-contacts');
const dedupService = require('../services/dedup-service');
const blockedContactService = require('../services/blocked-contact-service');
const broadcastDetailRepo = require('../db/repositories/broadcast-detail-repository');
const { getDb } = require('../db/connection');
const { listAccounts } = require('../services/account-store');
const logger = require('../utils/logger');

// 安全序列化辅助函数：过滤循环引用和非纯数据对象（如 Client 实例）
function safeResponse(data) {
    const seen = new WeakSet();
    function traverse(value) {
        if (value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
            return value;
        }
        if (typeof value === 'object') {
            if (seen.has(value)) {
                return '[Circular]';
            }
            seen.add(value);
            const ctor = value.constructor;
            if (ctor !== Object && ctor !== Array) {
                return undefined;
            }
            if (Array.isArray(value)) {
                return value.map(traverse).filter(v => v !== undefined);
            }
            const result = {};
            for (const key of Object.keys(value)) {
                const v = traverse(value[key]);
                if (v !== undefined) {
                    result[key] = v;
                }
            }
            return result;
        }
        return undefined;
    }
    return traverse(data);
}

function getRotationAccountIds(body) {
    if (body.rotationAccountIds && Array.isArray(body.rotationAccountIds) && body.rotationAccountIds.length > 0) {
        return body.rotationAccountIds;
    }
    return null;
}

function buildRotationQueue(accountIds) {
    const accounts = listAccounts();
    const accountMap = {};
    for (const acc of accounts) {
        accountMap[acc.id] = acc;
    }

    const queue = [];
    for (const id of accountIds) {
        const resolved = resolveClient(id);
        if (resolved && resolved.client && resolved.state && resolved.state.status === 'ready') {
            const acc = accountMap[id];
            const check = canSend(id);
            queue.push({
                id,
                remaining: check.remaining,
                dailyMax: check.dailyMax,
                sent: check.sent,
                level: acc ? acc.level : 'NEW_ACCOUNT',
                name: acc ? acc.name : id,
            });
        }
    }
    return queue;
}

function rebuildRotationQueue(accountIds) {
    return buildRotationQueue(accountIds);
}

function createBroadcastRoutes(app, io) {
    app.get('/api/broadcast-status', (req, res) => {
        const clientId = req.clientRef.currentClientId || 'default'
        res.json(safeResponse(getBroadcastProgress(clientId)))
    })

    app.post('/api/broadcast/stop', (req, res) => {
        const clientId = req.clientRef.currentClientId || 'default'
        stopBroadcast(clientId)
        res.json({ success: true })
    })

    app.post('/api/broadcast/clear-sent', (req, res) => {
        clearSessionSentContacts()
        res.json({ success: true, message: '已清空本次会话发送记录' })
    })

    app.get('/api/broadcast/rotation-queue', (req, res) => {
        const { ids } = req.query;
        if (!ids) {
            return res.json({ success: false, error: 'Missing ids parameter' });
        }
        const accountIds = ids.split(',').map(s => s.trim()).filter(Boolean);
        const queue = buildRotationQueue(accountIds);
        res.json(safeResponse({ success: true, queue }));
    })

    app.post('/api/broadcast', async (req, res) => {
        const {
            message,
            interval = 10000,
            randomInterval = true,
            randomizeMsg = true,
            lengthRandomize = true,
            simulateTyping = false,
            simulateMouse = false,
            respectHours = true,
            randomPause = true,
            excludeGroups = true,
            personalize,
            targetType = 'chats',
            manualNumbers,
            autoRotation = false,
            rotationAccountIds = null,
        } = req.body

        let messages = []
        if (Array.isArray(message)) {
            messages = message
        } else if (typeof message === 'string' && message.includes('\n')) {
            messages = message
                .split('\n')
                .map((line) => line.trim())
                .filter((line) => line.length > 0)
        } else if (message) {
            messages = [String(message)]
        }

        messages = messages.filter(m => m && typeof m === 'string' && m.trim())
        if (messages.length === 0) {
            return res.json({ success: false, error: '请至少输入一条消息内容' })
        }

        if (
            !req.clientRef.client ||
            req.clientState.status !== 'ready' ||
            !req.clientRef.client.pupPage
        ) {
            return res.json({ success: false, error: 'WhatsApp 客户端未就绪，请先扫码登录' })
        }

        const accountId = (req.clientRef.currentClientId || 'default').replace(/_default$/, '')

        const sendCheck = canSend(accountId)
        if (!sendCheck.allowed) {
            return res.json({
                success: false,
                error: `今日发送已达上限(${sendCheck.dailyMax}条)，请明天再试`,
            })
        }

        try {
            let targetItems = []

            if (targetType === 'manual') {
                if (!manualNumbers || manualNumbers.trim().length === 0) {
                    return res.json({ success: false, error: '请输入手机号码' })
                }
                const numbers = manualNumbers
                    .split(/[,\n]/)
                    .map((n) => n.trim())
                    .filter((n) => n.length > 0)
                targetItems = numbers.map((num) => ({
                    id: num.includes('@') ? num : num + '@c.us',
                    name: num,
                    number: num.replace(/[^0-9]/g, ''),
                    lid: null,
                }))
            } else if (targetType === 'imported') {
                const imported = getImportedContacts('default')
                if (!imported || imported.length === 0) {
                    return res.json({ success: false, error: '尚未导入联系人，请先点击「导入联系人」按钮导入 CSV 文件' })
                }
                const withWhatsApp = imported.filter((c) => c.whatsappStatus === 'yes')
                if (withWhatsApp.length === 0) {
                    return res.json({ success: false, error: '导入的联系人中没有检测到 WhatsApp 账号，请先点击「检查 WhatsApp」按钮进行检测' })
                }
                targetItems = withWhatsApp.map((c) => ({
                    id: c.phone.includes('@') ? c.phone : c.phone.replace(/[^0-9]/g, '') + '@c.us',
                    name: c.name || c.phone,
                    number: c.phone.replace(/[^0-9]/g, ''),
                    lid: null,
                }))
                logger.info(`Broadcast imported: ${withWhatsApp.length}/${imported.length} contacts with WhatsApp`)
            } else if (targetType === 'contacts' || targetType === 'nohistory') {
                const contactsData = await req.clientRef.client.pupPage.evaluate(async () => {
                    let contacts = []
                    if (window.require) {
                        try {
                            const Collections = window.require('WAWebCollections')
                            if (Collections && Collections.Contact) {
                                if (Collections.Contact._index) {
                                    const allContacts = Object.values(Collections.Contact._index)
                                    contacts = allContacts.filter((c) => {
                                        try {
                                            const attrs = c.attributes || (c.serialize ? c.serialize() : c)
                                            return attrs && attrs.phoneNumber
                                        } catch (e) { return false }
                                    })
                                }
                                if ((!contacts || contacts.length === 0) && Collections.Contact.findAll) {
                                    contacts = await Collections.Contact.findAll()
                                }
                            }
                        } catch (e) { /**/ }
                    }
                    const result = []
                    const seenNumbers = new Set()
                    for (const c of contacts || []) {
                        try {
                            let attrs = c.attributes || (c.serialize ? c.serialize() : c)
                            let number = attrs.phone || attrs.phoneNumber || attrs.id?.user || attrs.userid
                            if (typeof number === 'object' && number !== null && number.user) {
                                number = number.user
                            }
                            if (!number && attrs.id && attrs.id._serialized) {
                                number = attrs.id._serialized.split('@')[0]
                            }
                            if (!number || typeof number !== 'string' || number.length <= 5) continue
                            const cleanNumber = number.replace(/[^0-9]/g, '')
                            if (!cleanNumber || cleanNumber.length <= 5) continue
                            if (seenNumbers.has(cleanNumber)) continue
                            seenNumbers.add(cleanNumber)
                            result.push({
                                number: cleanNumber,
                                name: attrs.displayName || attrs.pushname || attrs.shortName || attrs.name || cleanNumber,
                                isMe: attrs.isMe,
                                lid: attrs.id?.user || null,
                                id: attrs.id?._serialized || null,
                            })
                        } catch (e) { /**/ }
                    }
                    return { contacts: result }
                })

                const allContacts = contactsData.contacts.filter((c) => !c.isMe)
                const chats = await req.clientRef.client.getChats()

                if (!allContacts || allContacts.length === 0) {
                    return res.json({ success: false, error: '无法获取联系人列表，请确认 WhatsApp 已完全加载' })
                }

                logger.info(`Broadcast ${targetType}: fetched ${allContacts.length} contacts, ${chats?.length || 0} chats`)

                if (targetType === 'nohistory') {
                    const chatNumbers = new Set()
                    const chatLids = new Set()
                    const chatNames = new Set()
                    for (const chat of chats) {
                        if (excludeGroups && chat.isGroup) continue
                        const chatId = chat.id?._serialized || chat.id?.user || ''
                        if (chatId) {
                            const match = chatId.match(/^(\d+)@/)
                            if (match) chatNumbers.add(match[1])
                            const lidMatch = chatId.match(/^(\d+)@lid/)
                            if (lidMatch) chatLids.add(lidMatch[1])
                        }
                        if (chat.name) { chatNames.add(chat.name.toLowerCase().trim()) }
                    }

                    const sessionSent = getSessionSentContacts()

                    const noHistoryContacts = allContacts.filter((contact) => {
                        const inChatsByLid = contact.lid && (chatNumbers.has(contact.lid) || chatLids.has(contact.lid))
                        const inChatsByNumber = contact.number && chatNumbers.has(contact.number)
                        const inChatsByIdMatch = contact.id ? contact.id.match(/^(\d+)@/) : null
                        const inChatsById = inChatsByIdMatch ? chatNumbers.has(inChatsByIdMatch[1]) : false
                        const nameMatch = contact.name ? chatNames.has(contact.name.toLowerCase().trim()) : false
                        const alreadySent = contact.number && sessionSent.has(contact.number)
                        return !(inChatsByLid || inChatsByNumber || inChatsById || nameMatch || alreadySent)
                    })

                    if (noHistoryContacts.length === 0) {
                        return res.json({ success: false, error: '没有未聊天的联系人，所有联系人都有聊天记录' })
                    }

                    targetItems = noHistoryContacts.map((c) => ({
                        id: c.id || c.number + '@c.us',
                        name: c.name,
                        number: c.number,
                        lid: c.lid || null,
                    }))
                } else {
                    targetItems = allContacts.map((c) => ({
                        id: c.id || c.number + '@c.us',
                        name: c.name,
                        number: c.number,
                        lid: c.lid || null,
                    }))
                }
            } else {
                const chats = await req.clientRef.client.getChats()

                if (!chats || chats.length === 0) {
                    return res.json({
                        success: false,
                        error: '暂无聊天记录，请先发起聊天',
                    })
                }

                const filteredChats = chats.filter((chat) => {
                    if (excludeGroups && chat.isGroup) return false
                    if (targetType === 'groups') return chat.isGroup
                    if (targetType === 'private') return !chat.isGroup
                    return true
                })

                if (filteredChats.length === 0) {
                    return res.json({
                        success: false,
                        error: '没有符合条件的聊天对象',
                    })
                }

                targetItems = filteredChats.map((chat) => {
                    const rawId = chat.id?._serialized || chat.id?.user || ''
                    const match = rawId.match(/^(\d+)@/)
                    const number = match ? match[1] : ''
                    return {
                        id: rawId || number + '@c.us',
                        name: chat.name || number,
                        number,
                        lid: null,
                    }
                })
            }

            if (targetItems.length === 0) {
                return res.json({
                    success: false,
                    error: '没有可发送的对象',
                })
            }

            // 去重检查
            const { toSend: afterDedup, skipped } = dedupService.filterDuplicates(targetItems);

            // 封锁联系人检查
            const { toSend, blocked } = blockedContactService.filterBlocked(afterDedup, accountId);

            if (toSend.length === 0) {
                let errorMsg = `所有 ${targetItems.length} 位联系人都已发送过消息，无需重复发送`;
                if (blocked.length > 0) {
                    errorMsg = `所有联系人都已被处理（${skipped.length} 位已发送，${blocked.length} 位被封锁）`;
                }
                return res.json({
                    success: false,
                    error: errorMsg,
                    skippedCount: skipped.length,
                    blockedCount: blocked.length,
                })
            }

            const clientId = req.clientRef.currentClientId || 'default'

            let rotationQueue = null
            if (autoRotation && targetType === 'imported') {
                const rotIds = getRotationAccountIds(req.body)
                if (rotIds) {
                    rotationQueue = buildRotationQueue(rotIds)
                    if (rotationQueue.length === 0) {
                        return res.json({ success: false, error: '轮动账号中没有在线的可用账号' })
                    }
                    logger.info(`Broadcast rotation mode: ${rotationQueue.length} accounts ready`)
                }
            }

            const db = getDb()
            const insertStmt = db.prepare(`
                INSERT INTO broadcast_records (account_id, target_count, sent_count, failed_count, skipped_count, status, message_preview, started_at)
                VALUES (?, ?, 0, 0, ?, 'running', ?, datetime('now'))
            `)
            const messagePreview = messages[0]?.substring(0, 100) || ''
            const totalSkipped = (skipped?.length || 0) + (blocked?.length || 0)
            const recordResult = insertStmt.run(accountId, toSend.length, totalSkipped, messagePreview)
            const broadcastId = recordResult.lastInsertRowid
            logger.info(`[broadcast route] Created broadcast record id=${broadcastId}, account=${accountId}, targets=${toSend.length}, skipped=${totalSkipped}`)

            runBroadcast(
                req.clientRef.client,
                {
                    targetItems: toSend,
                    messages,
                    interval,
                    randomInterval,
                    randomizeMsg,
                    lengthRandomize,
                    simulateTyping,
                    simulateMouse,
                    respectHours,
                    randomPause,
                    personalize,
                    clientId,
                    skippedItems: skipped,
                    broadcastId,
                    accountId,
                    rotationQueue,
                },
                io,
            ).then((result) => {
                process._rawDebug(`[BROADCAST DEBUG] runBroadcast RESOLVED: ${JSON.stringify(safeResponse(result))}`)
                logger.info(`Broadcast completed for client ${clientId}`)
                try {
                    const progress = getBroadcastProgress(clientId)
                    const updateStmt = db.prepare(`
                        UPDATE broadcast_records
                        SET status = ?, sent_count = ?, failed_count = ?, completed_at = datetime('now')
                        WHERE id = ?
                    `)
                    const failedCount = (progress?.results?.filter(r => r.status === 'failed').length) || 0
                    const sentCount = (progress?.results?.filter(r => r.status === 'success').length) || 0
                    updateStmt.run('completed', sentCount, failedCount, broadcastId)
                    logger.info(`[broadcast route] Updated broadcast record id=${broadcastId} to completed, sent=${sentCount}, failed=${failedCount}`)
                } catch (updateErr) {
                    logger.error(`[broadcast route] Failed to update broadcast record: ${updateErr.message}`)
                }
            }).catch((e) => {
                process._rawDebug(`[BROADCAST DEBUG] runBroadcast REJECTED: ${e?.message} STACK: ${e?.stack}`)
                logger.error(`Broadcast error for client ${clientId}: ${e?.message || e || 'unknown error'}`)
                if (e?.stack) {
                    logger.error(`Broadcast stack: ${e.stack}`)
                }
                const progress = require('../services/broadcast').getBroadcastProgress(clientId)
                if (progress) progress.running = false
                try {
                    const updateStmt = db.prepare(`
                        UPDATE broadcast_records
                        SET status = ?, completed_at = datetime('now')
                        WHERE id = ?
                    `)
                    updateStmt.run('failed', broadcastId)
                } catch (updateErr) {
                    logger.error(`[broadcast route] Failed to update broadcast record on error: ${updateErr.message}`)
                }
            })

            res.json({
                success: true,
                message: '群发已启动',
                targetCount: toSend.length,
                skippedCount: skipped.length,
                blockedCount: blocked.length,
                broadcastId,
                rotationEnabled: !!rotationQueue,
                rotationAccounts: rotationQueue ? rotationQueue.map(a => ({ id: a.id, name: a.name, dailyMax: a.dailyMax, remaining: a.remaining })) : null,
            })
        } catch (e) {
            logger.error('Broadcast error:', { data: e.message, stack: e.stack })
            res.json({ success: false, error: e.message })
        }
    })
}

module.exports = { createBroadcastRoutes }