//! What the server knows of `content/`: the sentences of each language, and what each keyboard
//! can type.

use std::{borrow::Cow, collections::HashSet, sync::LazyLock};

use battuta_assets::{KEYBOARDS, MISSING, RESERVE, SENTENCES};
use icu_normalizer::DecomposingNormalizerBorrowed;

use crate::sync::mark;

#[derive(Clone)]
pub struct Sentence {
    pub text: Cow<'static, str>,
    /// How the administrators call it: `codeOf` in `web/src/learn/sentences.ts`. Always the one of
    /// the text in its file.
    pub code: String,
    /// In small letters and without its full stop, as the first units show it.
    pub folded: String,
}

impl Sentence {
    fn new(text: Cow<'static, str>, code: String) -> Self {
        let folded = text.trim_end_matches(['.', '!']).to_lowercase();
        Self { text, code, folded }
    }

    /// As people write it on a keyboard, or nothing if that keyboard cannot type it.
    pub fn on(
        &'static self,
        language: &str,
        typable: &HashSet<char>,
    ) -> Option<Cow<'static, Self>> {
        if fits(&self.text, typable) {
            return Some(Cow::Borrowed(self));
        }
        let text = spelt(&self.text, language, typable);
        fits(&text, typable).then(|| Cow::Owned(Self::new(text.into(), self.code.clone())))
    }
}

fn fits(text: &str, typable: &HashSet<char>) -> bool {
    text.chars().all(|one| typable.contains(&one))
}

/// `perche'` for `perché` where the keyboard has no accents: `spelt` in
/// `web/src/learn/typable.ts`, for a text that does not fit as it is.
fn spelt(text: &str, language: &str, typable: &HashSet<char>) -> String {
    let mut text = text.to_owned();
    let mut accent = None;
    for (_, sign, word) in MISSING.iter().filter(|(code, ..)| *code == language) {
        if *sign == "accent" {
            accent = Some(word);
        } else if !fits(sign, typable) {
            text = text.replace(sign, word);
        }
    }
    let Some(mark) = accent else { return text };
    let mut result = String::with_capacity(text.len());
    let mut letters = text.chars().peekable();
    while let Some(letter) = letters.next() {
        let last = !letters.peek().is_some_and(|next| next.is_alphabetic());
        let apart = DecomposingNormalizerBorrowed::new_nfd()
            .normalize(letter.encode_utf8(&mut [0; 4]))
            .into_owned();
        let mut parts = apart.chars();
        match (parts.next(), parts.next()) {
            (Some(base), Some('\u{300}' | '\u{301}')) if last && !typable.contains(&letter) => {
                result.push(base);
                result.push_str(mark);
            }
            _ => result.push(letter),
        }
    }
    result
}

type Lists = Vec<(&'static str, Vec<Sentence>)>;

static ALL: LazyLock<Lists> = LazyLock::new(|| read(SENTENCES));
static KEPT: LazyLock<Lists> = LazyLock::new(|| read(RESERVE));

fn read(lists: &'static [(&str, &str)]) -> Lists {
    let sentence = |text: &'static str| Sentence::new(text.into(), code_of(text));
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
                    assert!(fits(text, &typable), "{text}");
                }
            }
        }
        assert!(sentences("xx").is_none() && typable("xx").is_none());
    }

    #[test]
    fn writes_what_a_keyboard_lacks_as_the_browser_does() {
        let examples: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../shared/vectors/accents.json"))
                .expect("valid examples");
        for example in examples {
            let field = |name: &str| example[name].as_str();
            let (text, language) = (field("text").expect("a text"), field("language"));
            let typable = typable(field("layout").expect("a layout")).expect("a keyboard");
            let sentence: &'static Sentence = Box::leak(Box::new(Sentence::new(
                text.to_owned().into(),
                code_of(text),
            )));
            let written = sentence.on(language.expect("a language"), &typable);
            assert_eq!(
                written.as_ref().map(|one| &*one.text),
                field("typed"),
                "{example}"
            );
            assert!(written.is_none_or(|one| one.code == code_of(text)));
        }
    }

    #[test]
    fn a_dead_key_types_what_it_makes_with_the_next_one() {
        let plain = typable("us").expect("a keyboard");
        let international = typable("us-intl-windows").expect("a keyboard");
        assert!(!plain.contains(&'è') && international.contains(&'è'));
    }
}
