//! The digest that tells whether a browser and the server have the same runs.

/// The number of one run: FNV-1a of its id, then the final mix of `MurmurHash3`. Without the mix
/// the sum of many could match by chance, because ids made one after the other look alike.
pub fn mark(id: &str) -> u32 {
    let mut hash = id.bytes().fold(0x811c_9dc5_u32, |hash, byte| {
        (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193)
    });
    hash = (hash ^ (hash >> 16)).wrapping_mul(0x85eb_ca6b);
    hash = (hash ^ (hash >> 13)).wrapping_mul(0xc2b2_ae35);
    hash ^ (hash >> 16)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agrees_with_the_browser() {
        let examples: serde_json::Value =
            serde_json::from_str(include_str!("../../../shared/vectors/digest.json"))
                .expect("valid examples");
        let mut digest = 0_u32;
        for run in examples["runs"].as_array().expect("runs") {
            let mark = mark(run["id"].as_str().expect("an id"));
            assert_eq!(run["mark"], mark);
            digest = digest.wrapping_add(mark);
        }
        assert_eq!(examples["digest"], digest);
    }
}
