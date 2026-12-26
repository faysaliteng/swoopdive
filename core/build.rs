//! Every file in src/modules and src/app is a module of its own accord: nobody has to enter it in a list, so eight people can add theirs at the same time.
use std::{env, fs, path::Path};

fn main() {
    let root = env::var("CARGO_MANIFEST_DIR").unwrap();
    let mut mods = String::new();
    let mut arms = String::new();
    let mut names = String::new();
    for (folder, before) in [("modules", ""), ("app", "app/")] {
        let dir = Path::new(&root).join("src").join(folder);
        println!("cargo:rerun-if-changed={}", dir.display());
        let mut files: Vec<String> = fs::read_dir(&dir).into_iter().flatten().flatten().filter_map(|f| f.file_name().into_string().ok()).filter_map(|n| n.strip_suffix(".rs").map(String::from).or_else(|| dir.join(&n).join("mod.rs").exists().then(|| n.clone()))).filter(|n| n != "mod" && !n.starts_with('.')).collect();
        files.sort();
        mods.push_str(&format!("pub mod {folder} {{\n"));
        for f in &files {
            let file = if dir.join(format!("{f}.rs")).exists() { dir.join(format!("{f}.rs")) } else { dir.join(f).join("mod.rs") };
            mods.push_str(&format!("    #[path = {:?}]\n    pub mod {f};\n", file.display().to_string()));
            let name = format!("{before}{}", f.trim_start_matches("r#").trim_end_matches('_').replace('_', "-"));
            arms.push_str(&format!("        {name:?} => Some({folder}::{f}::exports()),\n"));
            names.push_str(&format!("{name:?}, "));
        }
        mods.push_str("}\n");
    }
    let out = format!("{mods}\nfn make(name: &str) -> Option<js::Value> {{\n    match name {{\n        \"traps\" => Some(traps::exports()),\n{arms}        _ => None,\n    }}\n}}\n/// The modules that stand here in Rust.\npub const PORTED: &[&str] = &[{names}];\n");
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("registry.rs"), out).unwrap();
}
