//! Chooses the text of an official test: real sentences that nothing else in the app uses, and
//! first of all the ones that this person has not typed before.

use std::{borrow::Cow, collections::HashSet};

use crate::{content, sync::mark};

/// Letters a second that nobody keeps up for two minutes, so the test always ends before its text.
pub const FASTEST: u32 = 25;
/// Letters in a line, as in the browser.
const LINE: usize = 44;

/// The sentences of a language that this person may be given, and when each was last seen.
pub struct Shelf {
    language: String,
    sentences: Vec<Sentence>,
    /// 0 is never.
    seen: Vec<i64>,
}

#[derive(Clone)]
struct Sentence {
    code: &'static str,
    /// As people write it on the keyboard of this person.
    text: Cow<'static, str>,
    /// To know it again, also in a text that another keyboard has typed, or a lesson has written
    /// in small letters and without its full stop.
    bones: String,
}

impl Shelf {
    /// Without what is hidden and what the keyboard cannot type. Nothing if that leaves nothing.
    pub fn new(language: &str, layout: &str, hidden: &HashSet<String>) -> Option<Self> {
        let typable = content::typable(layout)?;
        let mut sentences: Vec<_> = content::reserve(language)?
            .iter()
            .filter(|one| !hidden.contains(&one.code))
            .map(|one| Sentence {
                code: &one.code,
                text: content::spelt(one.text, language, &typable),
                bones: content::bones(one.text.trim_end_matches(['.', '!']), language),
            })
            .filter(|one| one.text.chars().all(|letter| typable.contains(&letter)))
            .collect();
        sentences.sort_by(|a, b| a.bones.cmp(&b.bones));
        (!sentences.is_empty()).then(|| Self {
            language: language.to_owned(),
            seen: vec![0; sentences.len()],
            sentences,
        })
    }

    /// Somebody has read this text at that time: which sentences were in it?
    pub fn see(&mut self, text: &str, at: i64) {
        let text = content::bones(text, &self.language);
        let words = text.match_indices(' ').map(|(space, _)| space + 1);
        for word in [0].into_iter().chain(words) {
            let rest = &text[word..];
            // In order, the last one that comes before the rest is the one that it begins with.
            let after = self
                .sentences
                .partition_point(|one| one.bones.as_str() <= rest);
            let Some(index) = after.checked_sub(1) else {
                continue;
            };
            if rest.starts_with(&self.sentences[index].bones) {
                self.seen[index] = self.seen[index].max(at);
            }
        }
    }

    /// At least so many letters. First the sentences never seen, in an order that depends on the
    /// seed, then the ones seen longest ago.
    pub fn text(&self, letters: usize, seed: u64) -> Vec<String> {
        let mut order: Vec<_> = self.seen.iter().zip(&self.sentences).collect();
        order.sort_by_cached_key(|(seen, one)| (**seen, mark(&format!("{seed} {}", one.code))));
        let mut lines = vec![String::new()];
        let mut size = 0;
        for word in order
            .iter()
            .cycle()
            .map_while(|(_, one)| {
                let short = size < letters;
                size += one.text.chars().count() + 1;
                short.then_some(&*one.text)
            })
            .flat_map(|sentence| sentence.split(' '))
        {
            let line = lines.last_mut().expect("there is always a line");
            if line.is_empty() {
                line.push_str(word);
            } else if line.chars().count() + 1 + word.chars().count() <= LINE {
                line.extend([" ", word]);
            } else {
                lines.push(word.to_owned());
            }
        }
        lines
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shelf(hidden: &[&str]) -> Shelf {
        let hidden = hidden.iter().map(ToString::to_string).collect();
        Shelf::new("it", "it-linux", &hidden).expect("sentences")
    }

    /// The sentences of a text, by their code.
    fn codes(shelf: &Shelf, lines: &[String]) -> HashSet<String> {
        let mut fresh = Shelf {
            language: shelf.language.clone(),
            sentences: shelf.sentences.clone(),
            seen: vec![0; shelf.seen.len()],
        };
        fresh.see(&lines.join(" "), 1);
        let seen = fresh.seen.iter().zip(&fresh.sentences);
        seen.filter(|(at, _)| **at > 0)
            .map(|(_, one)| one.code.to_owned())
            .collect()
    }

    #[test]
    fn a_text_is_long_enough_and_nothing_comes_twice() {
        let shelf = shelf(&[]);
        let lines = shelf.text(3000, 7);
        assert!(lines.join(" ").chars().count() >= 2999);
        assert!(lines.iter().all(|line| line.chars().count() <= LINE));
        assert!(codes(&shelf, &lines).len() > 40);
        assert_eq!(lines, shelf.text(3000, 7));
        assert_ne!(lines, shelf.text(3000, 8));
    }

    #[test]
    fn what_was_never_seen_comes_first_then_the_oldest() {
        let mut shelf = shelf(&[]);
        let mut met: HashSet<String> = HashSet::new();
        let mut first = HashSet::new();
        let mut papers = 0;
        loop {
            let lines = shelf.text(3000, papers);
            let codes = codes(&shelf, &lines);
            if !met.is_disjoint(&codes) {
                // They are finished: whatever comes back was in the first paper.
                assert!(
                    codes
                        .iter()
                        .all(|code| !met.contains(code) || first.contains(code))
                );
                break;
            }
            papers += 1;
            shelf.see(&lines.join(" "), papers.cast_signed());
            if papers == 1 {
                first.clone_from(&codes);
            }
            met.extend(codes);
        }
        assert!(papers > 7, "{papers}");
    }

    #[test]
    fn a_sentence_is_known_however_a_lesson_has_written_it() {
        let mut shelf = shelf(&[]);
        let wanted = shelf.sentences[3].clone();
        let small = wanted.text.trim_end_matches('.').to_lowercase();
        shelf.see(&format!("prima {small} dopo"), 5);
        assert_eq!(shelf.seen.iter().filter(|at| **at == 5).count(), 1);
        assert_eq!(shelf.seen[3], 5);
        shelf.see(&wanted.text, 3);
        assert_eq!(shelf.seen[3], 5);
        shelf.see(&wanted.text[..wanted.text.len() / 2], 9);
        assert_eq!(shelf.seen[3], 5);
    }

    #[test]
    fn a_keyboard_without_accents_has_the_same_sentences() {
        let italian = shelf(&[]);
        let american = Shelf::new("it", "us", &HashSet::new()).expect("sentences");
        assert_eq!(american.sentences.len(), italian.sentences.len());
        let lines = american.text(3000, 1);
        assert!(lines.concat().is_ascii() && lines.concat().contains("e'"));
        // What was typed there is known here.
        let codes = |mut shelf: Shelf| {
            shelf.see(&lines.join(" "), 1);
            let seen = shelf.seen.iter().zip(&shelf.sentences);
            let codes = seen.filter(|(at, _)| **at > 0).map(|(_, one)| one.code);
            codes.collect::<HashSet<_>>()
        };
        let there = codes(american);
        assert!(there.len() > 40);
        assert_eq!(there, codes(italian));
    }

    #[test]
    fn hidden_sentences_and_unknown_signs_stay_out() {
        let all = shelf(&[]);
        let gone = all.sentences[10].code;
        let left = shelf(&[gone]);
        assert_eq!(left.sentences.len(), all.sentences.len() - 1);
        assert!(left.sentences.iter().all(|one| one.code != gone));
        assert!(Shelf::new("it", "abacus", &HashSet::new()).is_none());
        assert!(Shelf::new("xx", "us", &HashSet::new()).is_none());
    }
}
