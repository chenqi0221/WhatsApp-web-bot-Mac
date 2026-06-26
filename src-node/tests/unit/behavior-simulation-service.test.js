const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const BehaviorSimulationService = require('../../services/behavior-simulation-service');

describe('BehaviorSimulationService', function () {
    let service;

    beforeEach(function () {
        service = new BehaviorSimulationService();
    });

    describe('simulateTyping()', function () {
        it('should throw when client has no pupPage', async function () {
            await assert.rejects(
                service.simulateTyping({}, '123@c.us', 'hello'),
                /Client or pupPage not available/
            );
        });
    });

    describe('simulateMouse()', function () {
        it('should not throw when client has no pupPage', async function () {
            await assert.doesNotReject(
                service.simulateMouse({}, '123@c.us', 'hello')
            );
        });
    });
});
