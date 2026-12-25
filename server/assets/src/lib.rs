//! The built web app and the sentences of `content/`, compiled into the binary by `build.rs`.
//!
//! `SENTENCES` has the ones of each language, `RESERVE` those that only the official tests use,
//! `KEYBOARDS` the characters that each can type, `MISSING` what people write in place of the others.

/// One file of the web app.
#[derive(Debug)]
pub struct Asset {
    /// Path in the URL, starting with a slash.
    pub path: &'static str,
    pub content_type: &'static str,
    /// The name contains a content hash, so the file can be cached forever.
    pub immutable: bool,
    /// Quotes included.
    pub etag: &'static str,
    /// Its bytes for each `Content-Encoding`, the smallest first. The last is gzip,
    /// or the file as it is.
    pub copies: &'static [(Option<&'static str>, &'static [u8])],
}

include!(concat!(env!("OUT_DIR"), "/table.rs"));
