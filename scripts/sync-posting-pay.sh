#!/bin/sh
set -eu
build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT
./node_modules/.bin/tsc node_modules/next/types/global.d.ts scripts/sync-posting-pay.ts --strict --esModuleInterop --target es2022 --module commonjs --resolveJsonModule --skipLibCheck --outDir "$build_dir"
NODE_PATH="$PWD/node_modules" node "$build_dir/scripts/sync-posting-pay.js"
