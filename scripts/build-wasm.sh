#!/bin/sh
# Rust → WebAssembly (ต้องมี rustup + target wasm32-unknown-unknown) · แก้ rust/photo แล้วรันไฟล์นี้ แล้ว commit photo.wasm ด้วย
# Vercel ไม่ต้องรัน: ใช้ไฟล์ที่ commit ไว้
set -e
cd "$(dirname "$0")/.."
PATH="$HOME/.cargo/bin:$PATH"
cargo build --release --locked --target wasm32-unknown-unknown --manifest-path rust/photo/Cargo.toml
mkdir -p assets/wasm
cp rust/photo/target/wasm32-unknown-unknown/release/sabaii_photo.wasm assets/wasm/photo.wasm
echo "photo.wasm $(wc -c < assets/wasm/photo.wasm) bytes"
