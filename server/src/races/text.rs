//! The text of a race: sentences that nobody of the room has just typed, and that everybody can
//! type on their own keyboard.

use std::collections::HashSet;

use crate::{app::random, content::Sentence};

/// The longest line, as in `web/src/learn/lines.ts`.
const LINE: usize = 44;

/// The sentences of a language in an order that nobody knows. They end one at a time, and then
/// they begin again.
pub struct Deck {
    sentences: &'static [Sentence],
    order: Vec<u16>,
}

impl Deck {
    pub const fn new(sentences: &'static [Sentence]) -> Self {
        Self {
            sentences,
            order: Vec::new(),
        }
    }

    /// Lines with at least so many letters, unless almost everything is hidden.
    pub fn text(&mut self, letters: usize, hidden: &HashSet<String>) -> Vec<String> {
        let mut words = Vec::new();
        let mut size = 0;
        let mut again = false;
        while size < letters {
            let Some(index) = self.order.pop() else {
                if again {
                    break;
                }
                again = true;
                self.order = shuffled(self.sentences.len());
                continue;
            };
            let sentence = &self.sentences[usize::from(index)];
            if sentence.plain && !hidden.contains(&sentence.code) {
                size += sentence.text.chars().count() + 1;
                words.extend(sentence.text.split(' '));
            }
        }
        lines_of(&words)
    }
}

fn shuffled(count: usize) -> Vec<u16> {
    let mut order: Vec<_> = (0..u16::try_from(count).unwrap_or(u16::MAX)).collect();
    for last in (1..order.len()).rev() {
        let chance = u32::from_le_bytes(random()) as usize;
        order.swap(last, chance % (last + 1));
    }
    order
}

/// Lines as few as they can be, and as even: the narrowest that need no line more.
fn lines_of(words: &[&str]) -> Vec<String> {
    let widest = wrap(words, LINE);
    (LINE / 2..LINE)
        .map(|width| wrap(words, width))
        .find(|lines| lines.len() == widest.len())
        .unwrap_or(widest)
}

fn wrap(words: &[&str], width: usize) -> Vec<String> {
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
    use crate::content;

    #[test]
    fn even_lines_of_sentences_that_come_once() {
        let all = &content::sentences("it").expect("Italian")[..500];
        let hidden = HashSet::from([all[7].code.clone()]);
        let mut deck = Deck::new(all);
        let mut seen = HashSet::new();
        for _ in 0..60 {
            let lines = deck.text(220, &hidden);
            let text = lines.join(" ");
            assert!((219..=310).contains(&text.chars().count()), "{text}");
            assert!(!text.contains(all[7].text));
            assert!(text.is_ascii(), "{text}");
            assert!(seen.insert(text));
            for line in &lines[..lines.len() - 1] {
                assert!((20..=LINE).contains(&line.chars().count()), "{lines:?}");
            }
        }
        // It goes through all of them before one comes again.
        let mut deck = Deck::new(all);
        let half: Vec<_> = (0..25).map(|_| deck.text(220, &hidden).join(" ")).collect();
        let times = |one: &Sentence| half.iter().filter(|text| text.contains(one.text)).count();
        assert!(all.iter().all(|one| times(one) <= 1));
    }

    #[test]
    fn nothing_is_left_when_everything_is_hidden() {
        let all = &content::sentences("it").expect("Italian")[..3];
        let hidden = all.iter().map(|one| one.code.clone()).collect();
        assert_eq!(Deck::new(all).text(220, &hidden).len(), 0);
    }
}
