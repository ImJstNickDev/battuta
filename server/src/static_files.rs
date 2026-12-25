//! Serves the embedded web app: no disk access, no compression at run time.
//!
//! Only the compressed copies are kept: the texts alone would double the image.

use axum::{
    Router,
    body::Body as ResponseBody,
    extract::State,
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
    routing::get,
};
use battuta_assets::Asset;
use miniz_oxide::inflate;

const FOREVER: HeaderValue = HeaderValue::from_static("public, max-age=31536000, immutable");
const REVALIDATE: HeaderValue = HeaderValue::from_static("no-cache");
const NO_STORE: HeaderValue = HeaderValue::from_static("no-store");
/// The service worker has a policy of its own: it asks for our files, and its reminders
/// have a picture.
const WORKER_POLICY: HeaderValue =
    HeaderValue::from_static("default-src 'none'; connect-src 'self'; img-src 'self'");

#[derive(Clone)]
pub struct Site {
    assets: &'static [Asset],
    policy: HeaderValue,
}

impl Site {
    /// The web app compiled into this binary.
    pub fn embedded() -> Self {
        Self::new(
            battuta_assets::ASSETS,
            battuta_assets::INLINE_SCRIPTS,
            battuta_assets::INLINE_STYLES,
        )
    }

    fn new(assets: &'static [Asset], scripts: &str, styles: &str) -> Self {
        // Not 'none' to begin with: Firefox 128 has no name for the drawings that a page takes
        // from another file of ours, such as a ball, and goes by the default.
        let policy = format!(
            "default-src 'self'; script-src 'self'{scripts}; style-src 'self'{styles}; \
             connect-src 'self'; font-src 'self'; img-src 'self' data:; manifest-src 'self'; \
             worker-src 'self'; object-src 'none'; frame-src 'none'; media-src 'none'; \
             base-uri 'none'; form-action 'self'; frame-ancestors 'none'; \
             require-trusted-types-for 'script'; \
             trusted-types svelte-trusted-html battuta-book battuta-worker"
        );
        Self {
            assets,
            policy: HeaderValue::try_from(policy).expect("a policy is plain ASCII"),
        }
    }

    pub fn router(self) -> Router {
        Router::new().fallback_service(get(serve).with_state(self))
    }

    pub fn is_empty(&self) -> bool {
        self.assets.is_empty()
    }

    fn find(&self, path: &str) -> Option<&'static Asset> {
        self.assets
            .binary_search_by_key(&path, |asset| asset.path)
            .ok()
            .map(|index| &self.assets[index])
    }
}

async fn serve(State(site): State<Site>, uri: Uri, headers: HeaderMap) -> Response {
    let path = uri.path();
    let asset = site.find(path).or_else(|| {
        // Files stand at the root and below `/assets/`: any other address is a page
        // of the app, such as `/type/stop:it.fj.3`. A missing file must stay a 404:
        // after an upgrade, an old tab asks for scripts that are gone, and HTML in
        // their place would break it in confusing ways.
        let name = path.trim_start_matches('/');
        let page = !name.starts_with("assets/") && (name.contains('/') || !name.contains('.'));
        page.then(|| site.find("/index.html")).flatten()
    });
    let Some(asset) = asset else {
        return (StatusCode::NOT_FOUND, [(header::CACHE_CONTROL, NO_STORE)]).into_response();
    };

    let copy = asset
        .copies
        .iter()
        .find(|(encoding, _)| encoding.is_none_or(|name| accepts(&headers, name)));
    let not_modified = matches(&headers, asset.etag);
    let mut response = match copy {
        _ if not_modified => StatusCode::NOT_MODIFIED.into_response(),
        Some((_, bytes)) => ResponseBody::from(*bytes).into_response(),
        None => unpacked(asset).into_response(),
    };
    let out = response.headers_mut();
    out.insert(header::ETAG, HeaderValue::from_static(asset.etag));
    out.insert(
        header::CACHE_CONTROL,
        if asset.immutable { FOREVER } else { REVALIDATE },
    );
    if asset.copies.len() > 1 {
        out.insert(header::VARY, HeaderValue::from_static("accept-encoding"));
    }
    if !not_modified {
        out.insert(
            header::CONTENT_TYPE,
            HeaderValue::from_static(asset.content_type),
        );
        if let Some((Some(encoding), _)) = copy {
            out.insert(header::CONTENT_ENCODING, HeaderValue::from_static(encoding));
        }
    }
    if asset.path == "/index.html" {
        out.insert(header::CONTENT_SECURITY_POLICY, site.policy);
        out.insert(
            HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static(
                "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
            ),
        );
    } else if asset.path == "/sw.js" {
        out.insert(header::CONTENT_SECURITY_POLICY, WORKER_POLICY);
    }
    response
}

/// For who takes nothing compressed: a script, or something that watches the server.
fn unpacked(asset: &Asset) -> Vec<u8> {
    let (_, gzip) = asset.copies.last().expect("at least one copy");
    // The ten bytes of a header without names, and the eight of the checksum.
    inflate::decompress_to_vec(&gzip[10..gzip.len() - 8]).expect("written by our own build")
}

fn accepts(headers: &HeaderMap, coding: &str) -> bool {
    list(headers, &header::ACCEPT_ENCODING).any(|item| {
        let mut parts = item.split(';').map(str::trim);
        let named = parts
            .next()
            .is_some_and(|name| name.eq_ignore_ascii_case(coding));
        let refused = parts
            .filter_map(|parameter| parameter.strip_prefix("q="))
            .any(|quality| quality.parse::<f32>().is_ok_and(|quality| quality <= 0.0));
        named && !refused
    })
}

fn matches(headers: &HeaderMap, etag: &str) -> bool {
    list(headers, &header::IF_NONE_MATCH).any(|candidate| candidate == "*" || candidate == etag)
}

/// Items of a comma-separated header, which may also be sent more than once.
fn list<'a>(headers: &'a HeaderMap, name: &HeaderName) -> impl Iterator<Item = &'a str> {
    headers
        .get_all(name)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .map(str::trim)
}

#[cfg(test)]
mod tests {
    use axum::{body::Body as RequestBody, http::Request};
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    use super::*;

    /// Packed without being squeezed, so that it can be read here.
    const GZIP: &[u8] = b"\x1f\x8b\x08\0\0\0\0\0\x02\x03\x01\x0c\0\xf3\xffplain scriptchecksum";

    static ASSETS: &[Asset] = &[
        Asset {
            path: "/assets/app-abc123.js",
            content_type: "text/javascript; charset=utf-8",
            immutable: true,
            etag: "W/\"js\"",
            copies: &[(Some("br"), b"brotli script"), (Some("gzip"), GZIP)],
        },
        Asset {
            path: "/assets/letters-def456.woff2",
            content_type: "font/woff2",
            immutable: true,
            etag: "W/\"font\"",
            copies: &[(None, b"font")],
        },
        Asset {
            path: "/index.html",
            content_type: "text/html; charset=utf-8",
            immutable: false,
            etag: "W/\"page\"",
            copies: &[(Some("br"), b"brotli page"), (None, b"page")],
        },
        Asset {
            path: "/sw.js",
            content_type: "text/javascript; charset=utf-8",
            immutable: false,
            etag: "W/\"worker\"",
            copies: &[(None, b"worker")],
        },
    ];

    async fn request(
        path: &str,
        headers: &[(HeaderName, &str)],
    ) -> (StatusCode, HeaderMap, Vec<u8>) {
        let mut request = Request::builder().uri(path);
        for (name, value) in headers {
            request = request.header(name, *value);
        }
        let response = Site::new(ASSETS, " 'sha256-test='", "")
            .router()
            .oneshot(request.body(RequestBody::empty()).expect("valid request"))
            .await
            .expect("infallible service");
        let (parts, body) = response.into_parts();
        let bytes = body.collect().await.expect("whole body").to_bytes();
        (parts.status, parts.headers, bytes.to_vec())
    }

    #[tokio::test]
    async fn picks_the_smallest_accepted_encoding() {
        let script = "/assets/app-abc123.js";
        for (accept, expected, encoding) in [
            ("gzip, deflate, br, zstd", &b"brotli script"[..], Some("br")),
            ("gzip, br;q=0", GZIP, Some("gzip")),
            ("GZIP;q=0.5", GZIP, Some("gzip")),
            ("identity", b"plain script", None),
        ] {
            let (status, headers, bytes) =
                request(script, &[(header::ACCEPT_ENCODING, accept)]).await;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(bytes, expected, "{accept}");
            assert_eq!(
                headers
                    .get(header::CONTENT_ENCODING)
                    .map(HeaderValue::as_bytes),
                encoding.map(str::as_bytes)
            );
            assert_eq!(headers[header::VARY], "accept-encoding");
            assert_eq!(headers[header::CACHE_CONTROL], FOREVER);
        }
    }

    #[tokio::test]
    async fn a_known_etag_costs_no_body() {
        let headers = [
            (header::ACCEPT_ENCODING, "br"),
            (header::IF_NONE_MATCH, "\"old\", W/\"page\""),
        ];
        let (status, headers, bytes) = request("/", &headers).await;
        assert_eq!(status, StatusCode::NOT_MODIFIED);
        assert_eq!(bytes, b"");
        assert_eq!(headers[header::ETAG], "W/\"page\"");
        assert_eq!(headers[header::CACHE_CONTROL], REVALIDATE);
    }

    #[tokio::test]
    async fn app_addresses_get_the_page_and_missing_files_do_not() {
        for path in ["/", "/progress", "/type/stop:it.fj.3"] {
            let (status, headers, bytes) = request(path, &[]).await;
            assert_eq!(
                (status, &bytes[..]),
                (StatusCode::OK, &b"page"[..]),
                "{path}"
            );
            let policy = headers[header::CONTENT_SECURITY_POLICY]
                .to_str()
                .expect("ASCII policy");
            assert!(policy.contains("script-src 'self' 'sha256-test=';"));
        }
        for path in ["/assets/app-gone.js", "/robots.txt"] {
            let (status, headers, _) = request(path, &[]).await;
            assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(headers[header::CACHE_CONTROL], NO_STORE);
        }
    }

    /// A worker that caches kept would hold back every new version.
    #[tokio::test]
    async fn the_worker_is_always_asked_for_again() {
        let (_, headers, bytes) = request("/sw.js", &[]).await;
        assert_eq!(bytes, b"worker");
        assert_eq!(headers[header::CACHE_CONTROL], REVALIDATE);
        assert_eq!(headers[header::CONTENT_SECURITY_POLICY], WORKER_POLICY);
    }

    #[tokio::test]
    async fn files_without_copies_do_not_vary() {
        let (_, headers, bytes) = request(
            "/assets/letters-def456.woff2",
            &[(header::ACCEPT_ENCODING, "br")],
        )
        .await;
        assert_eq!(bytes, b"font");
        assert!(!headers.contains_key(header::VARY));
        assert!(!headers.contains_key(header::CONTENT_ENCODING));
    }
}
