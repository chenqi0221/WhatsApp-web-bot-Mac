const logger = require('../utils/logger');

const HARD_MIN_INTERVAL = 1000;
const WORK_HOURS_MORNING = { start: 9, end: 12 };
const WORK_HOURS_AFTERNOON = { start: 14, end: 18 };
const LUNCH_HOURS = { start: 12, end: 14 };
const EVENING_HOURS = { start: 18, end: 22 };
const SEND_WINDOW_START = 9;
const SEND_WINDOW_END = 22;
const RANDOM_BREAK_CHANCE = 0.05;
const RANDOM_BREAK_MIN_MS = 10000;
const RANDOM_BREAK_MAX_MS = 30000;
const BATCH_RANDOM_EXTRA_MS = 30000;

class ScheduleService {
    /**
     * 计算发送间隔
     */
    calculateInterval(baseInterval, randomInterval, limit) {
        let actualInterval = Math.max(baseInterval, HARD_MIN_INTERVAL);

        if (limit && limit.minInterval) {
            actualInterval = Math.max(actualInterval, limit.minInterval);
        }

        if (randomInterval) {
            actualInterval = this._applyRandomization(actualInterval, limit);
            actualInterval = this._adjustByTimeOfDay(actualInterval, limit);

            if (Math.random() < RANDOM_BREAK_CHANCE) {
                const breakTime = Math.floor(Math.random() * RANDOM_BREAK_MAX_MS + RANDOM_BREAK_MIN_MS);
                return { interval: actualInterval, breakTime };
            }
        }

        return {
            interval: actualInterval,
            breakTime: 0,
        };
    }

    /**
     * 应用随机化
     */
    _applyRandomization(interval, limit) {
        let randomMax = interval * 1.5;
        let randomMin = Math.max(HARD_MIN_INTERVAL, interval * 0.7);

        if (limit && limit.minInterval) {
            randomMin = Math.max(randomMin, limit.minInterval);
            randomMax = Math.max(randomMax, randomMin);
        }

        let result = Math.floor(Math.random() * (randomMax - randomMin) + randomMin);
        result = Math.max(result, HARD_MIN_INTERVAL);

        if (limit && limit.minInterval) {
            result = Math.max(result, limit.minInterval);
        }

        return result;
    }

    /**
     * 根据时间段调整间隔
     */
    _adjustByTimeOfDay(interval, limit) {
        const now = new Date();
        const hour = now.getHours();
        const dayOfWeek = now.getDay();

        const isWorkHours = this._isWorkHours(hour);
        const isLunchTime = hour >= LUNCH_HOURS.start && hour < LUNCH_HOURS.end;
        const isEvening = hour >= EVENING_HOURS.start && hour < EVENING_HOURS.end;
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        let adjusted = interval;

        if (isWorkHours && !isWeekend) {
            adjusted = Math.max(HARD_MIN_INTERVAL, adjusted * 0.9);
        } else if (isLunchTime) {
            adjusted = adjusted * 1.3;
        } else if (isEvening) {
            adjusted = adjusted * 1.5;
        }

        if (isWeekend) {
            adjusted = adjusted * 1.3;
        }

        if (limit && limit.minInterval) {
            adjusted = Math.max(adjusted, limit.minInterval);
        }

        return adjusted;
    }

    /**
     * 检查是否在工作时间
     */
    _isWorkHours(hour) {
        return (hour >= WORK_HOURS_MORNING.start && hour < WORK_HOURS_MORNING.end) ||
               (hour >= WORK_HOURS_AFTERNOON.start && hour < WORK_HOURS_AFTERNOON.end);
    }

    /**
     * 检查是否在允许发送的时间段
     */
    isAllowedTime() {
        const now = new Date();
        const hour = now.getHours();
        return hour >= SEND_WINDOW_START && hour < SEND_WINDOW_END;
    }

    /**
     * 计算等待时间（如果不在允许时间段）
     */
    calculateWaitTime() {
        if (this.isAllowedTime()) {
            return 0;
        }

        const now = new Date();
        const hour = now.getHours();
        const waitMinutes = hour < SEND_WINDOW_START
            ? (SEND_WINDOW_START - hour) * 60
            : (24 - hour + SEND_WINDOW_START) * 60;

        return waitMinutes * 60 * 1000;
    }

    /**
     * 计算批次暂停时间
     */
    calculateBatchPause(limit) {
        const basePause = limit.batchPause || 60000;
        const randomAddition = Math.floor(Math.random() * BATCH_RANDOM_EXTRA_MS);
        return basePause + randomAddition;
    }

    /**
     * 获取下一次可发送时间（用于状态通知）
     */
    getResumeTime() {
        const waitTime = this.calculateWaitTime();
        return new Date(Date.now() + waitTime);
    }
}

module.exports = ScheduleService;
