//! What the server knows of `content/`: the sentences of each language, and what each keyboard
//! can type.

use std::{collections::HashSet, sync::LazyLock};

use battuta_assets::{KEYBOARDS, RESERVE, SENTENCES};

use crate::sync::mark;

pub struct Sentence {
    pub text: &'static str,
    /// How the administrators call it: `codeOf` in `web/src/learn/sentences.ts`.
    pub code: String,
    /// In small letters and without its full stop, as the first units show it.
    pub folded: String,
}

type Lists = Vec<(&'static str, Vec<Sentence>)>;

static ALL: LazyLock<Lists> = LazyLock::new(|| read(SENTENCES));
static KEPT: LazyLock<Lists> = LazyLock::new(|| read(RESERVE));

fn read(lists: &'static [(&str, &str)]) -> Lists {
    let sentence = |text: &'static str| Sentence {
        text,
        code: code_of(text),
        folded: text.trim_end_matches(['.', '!']).to_lowercase(),
    };
    lists
        .iter()
        .map(|(language, texts)| (*language, texts.lines().map(sentence).collect()))
        .collect()
}

fn code_of(text: &str) -> String {
    format!("{:08x}", mark(text))
}

fn of(lists: &'static Lists, language: &str) -> Option<&'static [Sentence]> {
    let (_, all) = lists.iter().find(|(code, _)| *code == language)?;
    Some(all)
}

/// The sentences written as in a book, without the reserve. Nothing for a language that is not
/// there.
pub fn sentences(language: &str) -> Option<&'static [Sentence]> {
    of(&ALL, language)
}

/// The sentences that only the official tests use, if the language keeps some aside.
pub fn kept(language: &str) -> Option<&'static [Sentence]> {
    of(&KEPT, language).filter(|kept| !kept.is_empty())
}

/// The sentences of the official tests. A language that keeps none aside gives all.
pub fn reserve(language: &str) -> Option<&'static [Sentence]> {
    kept(language).or_else(|| sentences(language))
}

/// Every character that a keyboard can type, the space too. Nothing if there is none like it.
pub fn typable(layout: &str) -> Option<HashSet<char>> {
    let (_, characters) = KEYBOARDS.iter().find(|(id, _)| *id == layout)?;
    Some(characters.chars().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_code_is_the_same_in_the_browser() {
        let examples: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../shared/vectors/codes.json"))
                .expect("valid examples");
        for example in examples {
            let text = example["text"].as_str().expect("a text");
            assert_eq!(example["code"], code_of(text), "{text}");
        }
    }

    #[test]
    fn has_whole_sentences_and_the_keyboards_that_type_them() {
        for (language, layouts) in [
            ("it", ["it-windows", "it-linux", "it-mac"]),
            ("en", ["us", "us-intl-windows", "uk-mac"]),
        ] {
            let all = sentences(language).expect("sentences");
            let kept = reserve(language).expect("a reserve");
            assert!(all.len() > 1200 && kept.len() >= 600, "{language}");
            let codes: HashSet<_> = all.iter().map(|one| &one.code).collect();
            assert!(kept.iter().all(|one| !codes.contains(&one.code)));
            for layout in layouts {
                let typable = typable(layout).expect("a keyboard");
                for Sentence { text, .. } in all.iter().chain(kept) {
                    assert!(!text.contains('\t') && text.len() >= 20, "{text}");
                    assert!(text.chars().all(|one| typable.contains(&one)), "{text}");
                }
            }
        }
        assert!(sentences("xx").is_none() && typable("xx").is_none());
    }

    #[test]
    fn a_dead_key_types_what_it_makes_with_the_next_one() {
        let plain = typable("us").expect("a keyboard");
        let international = typable("us-intl-windows").expect("a keyboard");
        assert!(!plain.contains(&'è') && international.contains(&'è'));
    }
}
