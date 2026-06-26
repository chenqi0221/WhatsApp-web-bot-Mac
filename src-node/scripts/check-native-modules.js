const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const NODE_MODULE_VERSION = process.versions.modules;
const AUTO_REBUILD = process.argv.includes('--auto-rebuild');

const nativeModules = [
    {
        name: 'better-sqlite3',
        requireName: 'better-sqlite3',
    },
];

function rebuildModule(moduleName) {
    console.log(`[check-native-modules] Rebuilding ${moduleName} for Node ABI ${NODE_MODULE_VERSION}...`);
    try {
        execSync(`npm rebuild ${moduleName}`, {
            cwd: path.resolve(__dirname, '..'),
            stdio: 'inherit',
        });
        console.log(`[check-native-modules] ${moduleName} rebuilt successfully.`);
        return true;
    } catch (e) {
        console.error(`[check-native-modules] Failed to rebuild ${moduleName}:`, e.message);
        return false;
    }
}

function tryRequire(moduleName) {
    try {
        require(moduleName);
        return true;
    } catch (e) {
        if (e.code === 'ERR_DLOPEN_FAILED') {
            return false;
        }
        throw e;
    }
}

function check() {
    let allOk = true;

    for (const mod of nativeModules) {
        const canLoad = tryRequire(mod.requireName);

        if (!canLoad) {
            console.log(
                `[check-native-modules] ${mod.name} cannot load with current Node ABI ${NODE_MODULE_VERSION}`
            );
            if (AUTO_REBUILD) {
                allOk = rebuildModule(mod.name) && allOk;
                if (allOk) {
                    const afterRebuild = tryRequire(mod.requireName);
                    if (!afterRebuild) {
                        console.error(`[check-native-modules] ${mod.name} still fails after rebuild.`);
                        allOk = false;
                    }
                }
            } else {
                console.error(
                    `[check-native-modules] Run "npm rebuild ${mod.name}" to fix this.`
                );
                allOk = false;
            }
        } else {
            console.log(
                `[check-native-modules] ${mod.name} OK (Node ABI ${NODE_MODULE_VERSION})`
            );
        }
    }

    return allOk;
}

if (require.main === module) {
    const ok = check();
    process.exit(ok ? 0 : 1);
}

module.exports = { check };
