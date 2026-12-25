//! Turns the built web app into a sorted table of byte slices, and `content/` into the lists that
//! the server needs to choose a text.
//!
//! `pnpm build` leaves a `.br` and a `.gz` copy next to every file worth
//! compressing. They go into the binary in place of the file, so a request costs
//! no compression and no disk access, and the image stays small.

use std::{
    collections::BTreeSet,
    env,
    fmt::Write as _,
    fs,
    path::{Path, PathBuf},
};

use serde_json::Value;
use sha2::{Digest, Sha256};

fn main() {
    println!("cargo::rerun-if-env-changed=BATTUTA_WEB_DIST");
    println!("cargo::rerun-if-env-changed=BATTUTA_REQUIRE_WEB");

    let here = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("set by cargo"));
    let dist =
        env::var_os("BATTUTA_WEB_DIST").map_or_else(|| here.join("../../web/dist"), PathBuf::from);
    println!("cargo::rerun-if-changed={}", dist.display());

    let mut files = Vec::new();
    if dist.join("index.html").is_file() {
        collect(&dist, &mut files);
    } else if env::var_os("BATTUTA_REQUIRE_WEB").is_some() {
        panic!("no web app in {}: run `pnpm build` first", dist.display());
    }

    let mut assets: Vec<(String, PathBuf)> = files
        .into_iter()
        .map(|file| (url_path(&dist, &file), file))
        .collect();
    // The server finds an asset by binary search.
    assets.sort();

    let mut table = String::from("pub static ASSETS: &[Asset] = &[\n");
    let mut script_hashes = String::new();
    let mut style_hashes = String::new();
    for (path, file) in &assets {
        let bytes = fs::read(file).expect("readable asset");
        if path == "/index.html" {
            let html = String::from_utf8(bytes.clone()).expect("index.html is UTF-8");
            script_hashes = inline_hashes(&html, "script");
            style_hashes = inline_hashes(&html, "style");
        }
        writeln!(
            table,
            "    Asset {{ path: {path:?}, content_type: {:?}, immutable: {}, etag: {:?}, copies: {} }},",
            content_type(file),
            // Vite puts a content hash in every name below /assets/.
            path.starts_with("/assets/"),
            etag(&bytes),
            copies(file),
        )
        .expect("write to a string");
    }
    table.push_str("];\n");
    writeln!(
        table,
        "/// CSP sources for the scripts written inside `index.html`.\npub static INLINE_SCRIPTS: &str = {script_hashes:?};\n\
         /// CSP sources for the styles written inside `index.html`.\npub static INLINE_STYLES: &str = {style_hashes:?};"
    )
    .expect("write to a string");

    let content = here.join("../../content");
    for part in ["languages", "layouts"] {
        println!("cargo::rerun-if-changed={}", content.join(part).display());
    }
    writeln!(
        table,
        "pub static SENTENCES: &[(&str, &str)] = &{:?};\n\
         pub static RESERVE: &[(&str, &str)] = &{:?};\n\
         pub static KEYBOARDS: &[(&str, &str)] = &{:?};\n\
         pub static MISSING: &[(&str, &[(&str, &str)])] = &{};",
        sentences(&content, |kind| kind != "early" && kind != "exam"),
        sentences(&content, |kind| kind == "exam"),
        keyboards(&content),
        missing(&content),
    )
    .expect("write to a string");

    let out = PathBuf::from(env::var_os("OUT_DIR").expect("set by cargo"));
    fs::write(out.join("table.rs"), table).expect("writable OUT_DIR");
}

/// What a folder holds, always in the same order.
fn listed(folder: &Path) -> Vec<PathBuf> {
    let mut paths: Vec<_> = fs::read_dir(folder)
        .expect("readable folder")
        .map(|entry| entry.expect("readable entry").path())
        .collect();
    paths.sort();
    paths
}

fn stem(path: &Path) -> String {
    let name = path.file_stem().and_then(|name| name.to_str());
    name.expect("content names are UTF-8").to_owned()
}

/// The sentences of some kinds in each language, one on each line.
fn sentences(content: &Path, wanted: fn(&str) -> bool) -> Vec<(String, String)> {
    listed(&content.join("languages"))
        .iter()
        .map(|language| {
            let files = listed(&language.join("sentences"));
            let all: Vec<_> = files
                .iter()
                .filter(|file| {
                    // "facts-sky" and "facts-body" are both facts.
                    let name = stem(file);
                    extension(file) == "tsv" && wanted(name.split('-').next().unwrap_or(&name))
                })
                .flat_map(|file| {
                    let text = fs::read_to_string(file).expect("sentences are UTF-8");
                    // The second column says where a fact was checked.
                    let first = |line: &str| line.split('\t').next().unwrap_or(line).to_owned();
                    text.lines().map(first).collect::<Vec<_>>()
                })
                .collect();
            (stem(language), all.join("\n"))
        })
        .collect()
}

/// `missing` of each language, as it is written in Rust.
fn missing(content: &Path) -> String {
    let all: Vec<_> = listed(&content.join("languages"))
        .iter()
        .map(|folder| {
            let bytes = fs::read(folder.join("language.json")).expect("readable language");
            let language: Value = serde_json::from_slice(&bytes).expect("a language in JSON");
            let missing = language["missing"].as_object();
            let rules: Vec<_> = missing
                .into_iter()
                .flatten()
                .map(|(sign, word)| (sign, word.as_str().expect("a text")))
                .collect();
            format!("({:?}, &{rules:?})", stem(folder))
        })
        .collect();
    format!("[{}]", all.join(", "))
}

/// The characters that each keyboard can type, like `typable` in `web/src/learn/typable.ts`.
fn keyboards(content: &Path) -> Vec<(String, String)> {
    listed(&content.join("layouts"))
        .iter()
        .filter(|file| stem(file) != "licence")
        .map(|file| {
            let bytes = fs::read(file).expect("readable keyboard");
            let layout: Value = serde_json::from_slice(&bytes).expect("a keyboard in JSON");
            let keys = layout["keys"].as_object().expect("keys");
            let values = || {
                keys.values()
                    .flat_map(|key| key.as_array().expect("a list"))
            };
            let direct: BTreeSet<&str> = values().filter_map(Value::as_str).chain([" "]).collect();
            let composed = values()
                .filter_map(|value| layout["dead"][value["dead"].as_str()?].as_object())
                .flatten()
                .filter(|(base, _)| direct.contains(base.as_str()))
                .filter_map(|(_, result)| result.as_str());
            let all: BTreeSet<&str> = composed.chain(direct.iter().copied()).collect();
            (stem(file), all.into_iter().collect())
        })
        .collect()
}

/// Every file to publish. Hidden folders hold build metadata, and compressed
/// copies are read together with their original.
fn collect(folder: &Path, files: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(folder).expect("readable folder") {
        let path = entry.expect("readable entry").path();
        let hidden = path
            .file_name()
            .is_some_and(|name| name.to_string_lossy().starts_with('.'));
        if hidden {
            continue;
        }
        if path.is_dir() {
            collect(&path, files);
        } else if !matches!(extension(&path), "br" | "gz") {
            files.push(path);
        }
    }
}

fn url_path(dist: &Path, file: &Path) -> String {
    let relative = file.strip_prefix(dist).expect("file inside dist");
    let parts: Vec<_> = relative
        .iter()
        .map(|part| part.to_str().expect("asset names are UTF-8"))
        .collect();
    format!("/{}", parts.join("/"))
}

fn extension(file: &Path) -> &str {
    file.extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
}

fn content_type(file: &Path) -> &'static str {
    match extension(file) {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "webmanifest" => "application/manifest+json",
        "txt" => "text/plain; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        other => panic!("no content type for .{other}: add it to server/assets/build.rs"),
    }
}

/// The smallest first. The file as it is only without a gzip copy, which can be unpacked.
fn copies(file: &Path) -> String {
    let mut copies = String::new();
    let [brotli, gzip] = ["br", "gz"].map(|extension| file.with_added_extension(extension));
    if brotli.is_file() {
        write!(copies, "(Some(\"br\"), {}), ", include(&brotli)).expect("write to a string");
    }
    if gzip.is_file() {
        write!(copies, "(Some(\"gzip\"), {})", include(&gzip)).expect("write to a string");
    } else {
        write!(copies, "(None, {})", include(file)).expect("write to a string");
    }
    format!("&[{copies}]")
}

fn include(file: &Path) -> String {
    let file = fs::canonicalize(file).expect("existing file");
    let path = file.to_str().expect("asset paths are UTF-8");
    format!("include_bytes!({path:?})")
}

/// A weak validator: it names the file, whichever copy travels.
fn etag(bytes: &[u8]) -> String {
    let mut etag = String::from("W/\"");
    for byte in &Sha256::digest(bytes)[..12] {
        write!(etag, "{byte:02x}").expect("write to a string");
    }
    etag + "\""
}

/// `'sha256-…'` for the text of every inline `<tag>`. The input is our own
/// build output, so looking for the literal tags is enough.
fn inline_hashes(html: &str, tag: &str) -> String {
    let (open, close) = (format!("<{tag}"), format!("</{tag}>"));
    let mut hashes = String::new();
    let mut rest = html;
    while let Some(start) = rest.find(&open) {
        let after = &rest[start + open.len()..];
        let Some(head) = after.find('>') else { break };
        let (attributes, content) = (&after[..head], &after[head + 1..]);
        let Some(end) = content.find(&close) else {
            break;
        };
        if !attributes.contains("src=") && !attributes.contains("application/json") {
            let digest = Sha256::digest(&content.as_bytes()[..end]);
            write!(hashes, " 'sha256-{}'", base64(&digest)).expect("write to a string");
        }
        rest = &content[end + close.len()..];
    }
    hashes
}

fn base64(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut text = String::new();
    for chunk in bytes.chunks(3) {
        let group = chunk
            .iter()
            .fold(0_u32, |group, byte| group << 8 | u32::from(*byte))
            << (8 * (3 - chunk.len()));
        for position in 0..4 {
            if position <= chunk.len() {
                let index = group >> (18 - 6 * position) & 63;
                text.push(char::from(ALPHABET[index as usize]));
            } else {
                text.push('=');
            }
        }
    }
    text
}
