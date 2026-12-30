#!/usr/bin/env bash
# 启动增值链 AccuChain 演示（零依赖，需 Python 3.9+）
set -e
cd "$(dirname "$0")"
PORT="${1:-8765}"
echo "→ http://127.0.0.1:${PORT}"
exec python3 server.py --port "${PORT}"
