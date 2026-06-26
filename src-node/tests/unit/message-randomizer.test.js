const { describe, it } = require('node:test');
const assert = require('node:assert');
const { randomizeMessage } = require('../../services/message-randomizer');

describe('Message Randomizer', function () {
    describe('randomizeMessage()', function () {
        it('should return an object with message and greeting', function () {
            const result = randomizeMessage('Hello world');
            assert.strictEqual(typeof result.message, 'string');
            assert.ok(
                result.greeting === null || typeof result.greeting === 'string',
            );
        });

        it('should preserve URLs', function () {
            const text = 'Check out https://example.com/page?q=1 for more info';
            const result = randomizeMessage(text);
            assert.ok(result.message.includes('https://example.com/page?q=1'));
        });
    });
});
