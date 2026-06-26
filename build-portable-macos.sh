#!/bin/bash
# WhatsApp Bot macOS 便携版构建脚本
# 用法: chmod +x build-portable-macos.sh && ./build-portable-macos.sh
# 产出: src-tauri/target/aarch64-apple-darwin/release/bundle/macos/WhatsApp Bot.app

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_ROOT"

echo "========================================"
echo "  WhatsApp Bot - macOS 便携版构建"
echo "========================================"

# Step 1: 检查构建环境
echo ""
echo "[1/6] 检查构建环境..."
if ! command -v node &> /dev/null; then
    echo "错误: 未找到 node，请先安装 Node.js (https://nodejs.org)"
    exit 1
fi
if ! command -v npm &> /dev/null; then
    echo "错误: 未找到 npm"
    exit 1
fi
if ! command -v cargo &> /dev/null; then
    echo "错误: 未找到 cargo，请先安装 Rust (https://rustup.rs)"
    exit 1
fi

NODE_VERSION_INSTALLED=$(node --version | sed 's/v//')
echo "  Node.js: $NODE_VERSION_INSTALLED"
echo "  npm: $(npm --version)"
echo "  cargo: $(cargo --version)"
echo "  环境检查通过"

# Step 2: 安装依赖
echo ""
echo "[2/6] 安装依赖..."
npm install --no-audit --no-fund
(
    cd src-node
    npm install --no-audit --no-fund
)
echo "  依赖安装完成"

# Step 3: 准备便携 Node.js
echo ""
echo "[3/6] 准备便携 Node.js..."
mkdir -p src-node/bin
if [ ! -f "src-node/bin/node" ]; then
    NODE_VERSION="24.15.0"
    NODE_URL="https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-darwin-arm64.tar.gz"
    echo "  下载 macOS ARM64 Node.js v${NODE_VERSION}..."
    curl -L --progress-bar -o /tmp/node-macos.tar.gz "$NODE_URL"
    tar -xzf /tmp/node-macos.tar.gz -C /tmp
    cp "/tmp/node-v${NODE_VERSION}-darwin-arm64/bin/node" src-node/bin/node
    rm -rf /tmp/node-macos.tar.gz "/tmp/node-v${NODE_VERSION}-darwin-arm64"
    chmod +x src-node/bin/node
    echo "  便携 Node.js 准备完成: $(src-node/bin/node --version)"
else
    echo "  便携 Node.js 已就绪: $(src-node/bin/node --version)"
fi

# Step 4: 准备便携 Chromium
echo ""
echo "[4/6] 准备便携 Chromium..."
CHROME_DEST="src-node/.chromium/chrome-mac/Chromium.app"
if [ ! -d "$CHROME_DEST" ]; then
    echo "  正在通过 puppeteer 获取 Chromium..."
    CHROME_PATH=$(
        cd src-node
        node -e "const p=require('puppeteer');console.log(p.executablePath())" 2>/dev/null || echo ""
    )
    if [ -n "$CHROME_PATH" ] && [ -e "$CHROME_PATH" ]; then
        CHROME_DIR=$(dirname "$CHROME_PATH")
        # 向上找到 Chromium.app 根目录
        while [ "$CHROME_DIR" != "/" ] && [[ "$CHROME_DIR" != *.app ]]; do
            CHROME_DIR=$(dirname "$CHROME_DIR")
        done
        if [[ "$CHROME_DIR" == *.app ]]; then
            mkdir -p "src-node/.chromium/chrome-mac"
            cp -R "$CHROME_DIR" "src-node/.chromium/chrome-mac/"
            echo "  Chromium 准备完成: $CHROME_DEST"
        else
            echo "  警告: 未找到 Chromium.app 根目录，将使用系统 Chrome"
        fi
    else
        echo "  警告: 未找到 Chromium 缓存，将使用系统 Chrome"
    fi
else
    echo "  Chromium 已就绪"
fi

# Step 5: 构建 Tauri
echo ""
echo "[5/6] 构建 Tauri 应用 (Apple Silicon)..."
npx tauri build --target aarch64-apple-darwin

# Step 6: 组装便携包
echo ""
echo "[6/6] 组装便携版..."
APP_NAME="WhatsApp Bot.app"
BUNDLE_DIR="src-tauri/target/aarch64-apple-darwin/release/bundle/macos"
APP_PATH="$BUNDLE_DIR/$APP_NAME"
RESOURCES_DIR="$APP_PATH/Contents/Resources"

if [ ! -d "$APP_PATH" ]; then
    echo "错误: 未找到构建产物 $APP_PATH"
    exit 1
fi

# 复制 src-node 到 .app/Contents/Resources/
if [ -d "$RESOURCES_DIR/src-node" ]; then
    rm -rf "$RESOURCES_DIR/src-node"
fi
cp -R src-node "$RESOURCES_DIR/"

# 在 .app 同级创建独立的数据目录
mkdir -p "$BUNDLE_DIR/data"
mkdir -p "$BUNDLE_DIR/logs"

# 移除开发/缓存目录（已在 Robocopy 排除列表，但 macOS 用 cp 需要手动处理）
rm -rf "$RESOURCES_DIR/src-node/node_modules/.cache"
rm -rf "$RESOURCES_DIR/src-node/.wwebjs_auth_v2"
rm -rf "$RESOURCES_DIR/src-node/.wwebjs_cache"
rm -rf "$RESOURCES_DIR/src-node/logs"
rm -rf "$RESOURCES_DIR/src-node/data"

# 计算大小
APP_SIZE=$(du -sh "$APP_PATH" | cut -f1)

echo ""
echo "========================================"
echo "  macOS 便携版构建完成！"
echo "========================================"
echo "  应用: $APP_PATH"
echo "  大小: $APP_SIZE"
echo ""
echo "  用法:"
echo "    1. 将整个目录拷贝到目标 Mac："
echo "       $BUNDLE_DIR"
echo "    2. 确保以下项目在同一目录："
echo "       - $APP_NAME"
echo "       - data/"
echo "       - logs/"
echo "    3. 双击运行 '$APP_NAME'"
echo "    4. 首次启动会等待 Node.js + Chromium 初始化（最多60秒）"
echo "========================================"
