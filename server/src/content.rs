//! What the server knows of `content/`: the sentences of each language, and what each keyboard
//! can type.

use std::{borrow::Cow, collections::HashSet, sync::LazyLock};

use battuta_assets::{KEYBOARDS, MISSING, RESERVE, SENTENCES};
use icu_normalizer::DecomposingNormalizerBorrowed;
use rusqlite::Connection;

use crate::sync::mark;

pub struct Sentence {
    pub text: &'static str,
    /// How the administrators call it: `codeOf` in `web/src/learn/sentences.ts`.
    pub code: String,
    /// Every keyboard can type it as it is.
    pub plain: bool,
}

type Lists = Vec<(&'static str, Vec<Sentence>)>;

static ALL: LazyLock<Lists> = LazyLock::new(|| read(SENTENCES));
static KEPT: LazyLock<Lists> = LazyLock::new(|| read(RESERVE));
static EVERYWHERE: LazyLock<HashSet<char>> = LazyLock::new(|| {
    let typed: Vec<_> = KEYBOARDS.iter().filter_map(|(id, _)| typable(id)).collect();
    let all = typed.iter().flatten().copied();
    all.filter(|one| typed.iter().all(|keyboard| keyboard.contains(one)))
        .collect()
});

fn read(lists: &'static [(&str, &str)]) -> Lists {
    let sentence = |text: &'static str| Sentence {
        text,
        code: code_of(text),
        plain: text.chars().all(|one| EVERYWHERE.contains(&one)),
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

/// The codes of the sentences that the administrators have taken out.
pub fn hidden(connection: &Connection, language: &str) -> rusqlite::Result<HashSet<String>> {
    connection
        .prepare("SELECT code FROM hidden WHERE language = ?1")?
        .query_map([language], |row| row.get(0))?
        .collect()
}

/// Every character that a keyboard can type, the space too. Nothing if there is none like it.
pub fn typable(layout: &str) -> Option<HashSet<char>> {
    let (_, characters) = KEYBOARDS.iter().find(|(id, _)| *id == layout)?;
    Some(characters.chars().collect())
}

fn rules(language: &str) -> &'static [(&'static str, &'static str)] {
    let known = MISSING.iter().find(|(code, _)| *code == language);
    known.map_or(&[], |(_, rules)| rules)
}

/// The letter below a grave or an acute accent.
fn below_accent(letter: char) -> Option<char> {
    let letter = letter.to_string();
    let apart = DecomposingNormalizerBorrowed::new_nfd().normalize(&letter);
    let mut apart = apart.chars();
    let base = apart.next()?;
    matches!(apart.next()?, '\u{300}' | '\u{301}').then_some(base)
}

/// How people write a language on a keyboard that lacks some of its characters: `perché` becomes
/// `perche'`. What has no rule stays as it is. `spelt` in `web/src/learn/typable.ts` does the same.
pub fn spelt(text: &'static str, language: &str, keyboard: &HashSet<char>) -> Cow<'static, str> {
    let rules = rules(language);
    if rules.is_empty() || text.chars().all(|one| keyboard.contains(&one)) {
        return text.into();
    }
    let mut whole = text.to_owned();
    let mut mark = "";
    for (sign, word) in rules {
        if *sign == "accent" {
            mark = word;
        } else if !sign.chars().all(|one| keyboard.contains(&one)) {
            whole = whole.replace(sign, word);
        }
    }
    let mut written = String::with_capacity(whole.len());
    let mut letters = whole.chars().peekable();
    while let Some(letter) = letters.next() {
        let ends = !letters.peek().is_some_and(|next| next.is_alphabetic());
        let lacks = !mark.is_empty() && ends && !keyboard.contains(&letter);
        if let Some(base) = lacks.then(|| below_accent(letter)).flatten() {
            written.push(base);
            written.push_str(mark);
        } else {
            written.push(letter);
        }
    }
    written.into()
}

/// What is left of a text whatever keyboard it is written on: small letters, without accents and
/// without the marks that take their place.
pub fn bones(text: &str, language: &str) -> String {
    let rules = rules(language);
    let mark = rules.iter().find(|(sign, _)| *sign == "accent");
    let mark = mark.map_or("", |(_, mark)| mark);
    let mut bones = String::with_capacity(text.len());
    for letter in text.chars() {
        if letter.is_ascii() {
            if !mark.contains(letter) {
                bones.push(letter.to_ascii_lowercase());
            }
        } else if let Some((_, word)) = rules.iter().find(|(sign, _)| sign.starts_with(letter)) {
            bones.push_str(word);
        } else {
            bones.extend(below_accent(letter).unwrap_or(letter).to_lowercase());
        }
    }
    bones
}

/// Letters in the longest line of a text, as in `web/src/learn/lines.ts`.
pub const LINE: usize = 44;

/// Lines as full as they can be.
pub fn wrap(words: &[&str], width: usize) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for word in words {
        match lines.last_mut() {
            Some(line) if line.chars().count() + 1 + word.chars().count() <= width => {
                line.push(' ');
                line.push_str(word);
            }
            _ => lines.push((*word).to_owned()),
        }
    }
    lines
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
    fn a_text_gives_way_to_the_keyboard_as_in_the_browser() {
        let examples: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../shared/vectors/accents.json"))
                .expect("valid examples");
        for example in examples {
            let of = |key: &str| example[key].as_str().map(|text| &*text.to_owned().leak());
            let (text, language) = (of("text").expect("a text"), of("language").expect("one"));
            let keyboard = typable(of("layout").expect("a layout")).expect("a keyboard");
            let typed = spelt(text, language, &keyboard);
            let whole = typed.chars().all(|one| keyboard.contains(&one));
            assert_eq!(whole.then_some(&*typed), of("typed"), "{text}");
            assert_eq!(bones(&typed, language), bones(text, language));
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
