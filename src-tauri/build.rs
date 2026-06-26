fn main() {
    // 确保 dist/index.html 存在
    let dist_path = std::path::PathBuf::from("../dist/index.html");
    if !dist_path.exists() {
        panic!("dist/index.html not found. Please run 'npx vite build' first.");
    }
    
    // 告诉 cargo 当 dist 目录变化时重新运行 build.rs
    println!("cargo:rerun-if-changed=../dist/index.html");
    println!("cargo:rerun-if-changed=../dist/assets");
    
    tauri_build::build()
}
