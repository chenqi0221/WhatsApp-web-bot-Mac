const broadcastDetailRepo = require('../db/repositories/broadcast-detail-repository');
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

class BroadcastReportService {
    /**
     * 生成单次群发报告
     * @param {number} broadcastId - 群发任务ID
     * @returns {Object} 报告数据
     */
    generateReport(broadcastId) {
        const stats = broadcastDetailRepo.getStatistics(broadcastId);
        const details = broadcastDetailRepo.findByBroadcastId(broadcastId);

        if (!stats || stats.total === 0) {
            return null;
        }

        const { total, success_count, failed_count, skipped_count } = stats;

        // 计算占比
        const successRate = total > 0 ? ((success_count / total) * 100).toFixed(1) : '0.0';
        const failedRate = total > 0 ? ((failed_count / total) * 100).toFixed(1) : '0.0';
        const skippedRate = total > 0 ? ((skipped_count / total) * 100).toFixed(1) : '0.0';

        // 异常信息汇总
        const errors = details
            .filter((d) => d.status === 'failed' && d.error_message)
            .map((d) => ({
                recipient: d.recipient_name || d.recipient_phone,
                error: d.error_message,
            }));

        // 跳过原因汇总
        const skipReasons = {};
        details
            .filter((d) => d.status === 'skipped')
            .forEach((d) => {
                const reason = d.skip_reason || 'unknown';
                skipReasons[reason] = (skipReasons[reason] || 0) + 1;
            });

        return {
            summary: {
                total: Number(total),
                success: Number(success_count),
                failed: Number(failed_count),
                skipped: Number(skipped_count),
                successRate: `${successRate}%`,
                failedRate: `${failedRate}%`,
                skippedRate: `${skippedRate}%`,
            },
            details: details.map((d) => ({
                id: d.id,
                recipientPhone: d.recipient_phone,
                recipientName: d.recipient_name,
                status: d.status,
                skipReason: d.skip_reason,
                errorMessage: d.error_message,
                sentAt: d.sent_at,
            })),
            errors: errors.slice(0, 20), // 最多显示20条异常
            skipReasons,
        };
    }

    /**
     * 获取历史报告列表
     * @param {Object} filters - 筛选条件
     * @returns {Array} 报告列表
     */
    getReports(filters = {}) {
        const { startDate, endDate, accountId, status } = filters;

        let query = `
            SELECT 
                br.id,
                br.account_id,
                a.name as account_name,
                br.target_count,
                br.sent_count,
                br.failed_count,
                COALESCE(br.skipped_count, 0) as skipped_count,
                br.status,
                br.started_at,
                br.completed_at
            FROM broadcast_records br
            LEFT JOIN accounts a ON br.account_id = a.id
            WHERE 1=1
        `;
        const params = [];

        if (startDate) {
            query += ' AND br.started_at >= ?';
            params.push(startDate);
        }

        if (endDate) {
            query += ' AND br.started_at <= ?';
            params.push(endDate);
        }

        if (accountId) {
            query += ' AND br.account_id = ?';
            params.push(accountId);
        }

        if (status) {
            query += ' AND br.status = ?';
            params.push(status);
        }

        query += ' ORDER BY br.started_at DESC LIMIT 100';

        const db = getDb();
        const stmt = db.prepare(query);
        const reports = stmt.all(...params);

        // 计算成功率
        return reports.map((r) => {
            const total = r.target_count || 0;
            const success = r.sent_count || 0;
            const successRate = total > 0 ? ((success / total) * 100).toFixed(1) : '0.0';

            return {
                ...r,
                successRate: `${successRate}%`,
            };
        });
    }

    /**
     * 获取报告详情
     * @param {number} broadcastId - 群发任务ID
     * @returns {Object} 报告详情
     */
    getReportDetails(broadcastId) {
        const db = getDb();
        // 获取群发任务基本信息
        const taskStmt = db.prepare(`
            SELECT 
                br.*,
                a.name as account_name
            FROM broadcast_records br
            LEFT JOIN accounts a ON br.account_id = a.id
            WHERE br.id = ?
        `);
        const task = taskStmt.get(broadcastId);

        if (!task) {
            return null;
        }

        // 生成完整报告
        const report = this.generateReport(broadcastId);

        return {
            task: {
                id: task.id,
                accountId: task.account_id,
                accountName: task.account_name,
                targetCount: task.target_count,
                sentCount: task.sent_count,
                failedCount: task.failed_count,
                skippedCount: task.skipped_count || 0,
                status: task.status,
                startedAt: task.started_at,
                completedAt: task.completed_at,
            },
            ...report,
        };
    }

    /**
     * 导出报告
     * @param {number} broadcastId - 群发任务ID
     * @param {string} format - 导出格式 (json, csv)
     * @returns {Object} 导出数据
     */
    exportReport(broadcastId, format = 'json') {
        const report = this.getReportDetails(broadcastId);

        if (!report) {
            return null;
        }

        if (format === 'csv') {
            const headers = ['电话号码', '姓名', '状态', '跳过原因', '错误信息', '发送时间'];
            const rows = report.details.map((d) => [
                d.recipientPhone,
                d.recipientName || '',
                d.status,
                d.skipReason || '',
                d.errorMessage || '',
                d.sentAt || '',
            ]);

            const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
            return { format: 'csv', data: csv };
        }

        return { format: 'json', data: report };
    }

    /**
     * 获取发送统计概览
     * @returns {Object} 统计概览
     */
    getOverview() {
        const db = getDb();
        const today = new Date().toISOString().split('T')[0];

        // 今日统计
        const todayStmt = db.prepare(`
            SELECT 
                COUNT(*) as total_tasks,
                SUM(target_count) as total_targets,
                SUM(sent_count) as total_sent,
                SUM(failed_count) as total_failed,
                SUM(COALESCE(skipped_count, 0)) as total_skipped
            FROM broadcast_records
            WHERE date(started_at) = date(?)
        `);
        const todayStats = todayStmt.get(today);

        // 总统计
        const totalStmt = db.prepare(`
            SELECT 
                COUNT(*) as total_tasks,
                SUM(target_count) as total_targets,
                SUM(sent_count) as total_sent,
                SUM(failed_count) as total_failed,
                SUM(COALESCE(skipped_count, 0)) as total_skipped
            FROM broadcast_records
        `);
        const totalStats = totalStmt.get();

        return {
            today: {
                tasks: todayStats.total_tasks || 0,
                targets: todayStats.total_targets || 0,
                sent: todayStats.total_sent || 0,
                failed: todayStats.total_failed || 0,
                skipped: todayStats.total_skipped || 0,
            },
            total: {
                tasks: totalStats.total_tasks || 0,
                targets: totalStats.total_targets || 0,
                sent: totalStats.total_sent || 0,
                failed: totalStats.total_failed || 0,
                skipped: totalStats.total_skipped || 0,
            },
        };
    }
}

module.exports = new BroadcastReportService();
