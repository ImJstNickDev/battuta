//! The built web app, compiled into the binary by `build.rs`.

/// One file of the web app with its compressed copies.
#[derive(Debug)]
pub struct Asset {
    /// Path in the URL, starting with a slash.
    pub path: &'static str,
    pub content_type: &'static str,
    /// The name contains a content hash, so the file can be cached forever.
    pub immutable: bool,
    pub identity: Body,
    pub brotli: Option<Body>,
    pub gzip: Option<Body>,
}

/// The bytes of one encoding and their `ETag`, quotes included.
#[derive(Debug)]
pub struct Body {
    pub bytes: &'static [u8],
    pub etag: &'static str,
}

include!(concat!(env!("OUT_DIR"), "/table.rs"));
