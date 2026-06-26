const logger = require('../utils/logger');

class Container {
    constructor() {
        this._services = new Map();
        this._factories = new Map();
    }

    register(name, factory, { singleton = true } = {}) {
        this._factories.set(name, { factory, singleton });
        if (this._services.has(name)) {
            this._services.delete(name);
        }
    }

    get(name) {
        if (this._services.has(name)) {
            return this._services.get(name);
        }

        const entry = this._factories.get(name);
        if (!entry) {
            throw new Error(`Service "${name}" not registered`);
        }

        const instance = entry.factory(this);
        if (entry.singleton) {
            this._services.set(name, instance);
        }
        return instance;
    }

    list() {
        return Array.from(this._factories.keys());
    }
}

const container = new Container();

container.register('logger', () => logger);
container.register('config', () => require('../config/default'));

module.exports = container;