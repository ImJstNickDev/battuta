//! One text being typed. `docs/architecture.md` says what a mistake does in each manner, and
//! `web/src/engine/typing.ts` does the same in the browser.

use std::{
    collections::{BTreeSet, HashMap},
    ops::RangeInclusive,
};

use icu_normalizer::ComposingNormalizerBorrowed;
use serde::{Deserialize, Serialize};
use unicode_segmentation::UnicodeSegmentation as _;

use super::{
    align::{Reading, Step, read},
    params::PARAMS,
};

/// What a mistake does: the ball stops, the text goes on, or the word starts again.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Manner {
    Stop,
    Flow,
    Word,
}

/// What stands between two lines: typed in prose and in code, not in the rain.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Glue {
    #[serde(rename = " ")]
    Space,
    #[serde(rename = "\n")]
    Line,
    #[serde(rename = "")]
    Nothing,
}

impl Glue {
    pub const fn text(self) -> &'static str {
        match self {
            Self::Space => " ",
            Self::Line => "\n",
            Self::Nothing => "",
        }
    }
}

/// How one character of the text ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mark {
    Untouched,
    Right,
    Wrong,
    /// Right now, after at least one mistake.
    Corrected,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Did {
    Right,
    Wrong,
    /// A wrong press that did not move the ball, or a character too many.
    Held,
    Erased,
}

/// What one press did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Press {
    /// The character of the text that it was meant for, if there was one.
    pub cell: Option<usize>,
    pub did: Did,
}

/// Typed characters that have to agree with the text before a place is believed.
const PROOF: usize = 3;
/// So many agree nowhere by chance, nor because a word comes twice: they are believed from afar.
const LONG_PROOF: usize = 12;
/// Letters ahead of a waiting ball where they are looked for: a line skipped, or two.
const FAR: usize = 200;
/// Letters skipped or added in one go that are looked for.
const REACH: usize = 3;
/// Presses that a disagreement remembers. Longer ones are not slips, and nothing can explain them.
const MEMORY: usize = 24;

/// A character as a person sees it, as a number: its code point, or a number of its own when it is
/// made of several. Comparing texts would take most of the time of a replay.
pub type Key = u32;

const SPACE: Key = ' ' as Key;
const LINE: Key = '\n' as Key;
/// After the last code point.
const SEVERAL: Key = 0x11_0000;
/// It is nowhere in the text.
const STRANGER: Key = Key::MAX;

const fn is_blank(key: Key) -> bool {
    matches!(key, SPACE | LINE)
}

/// The number of a text that is a single code point.
fn single(text: &str) -> Option<Key> {
    let mut points = text.chars();
    let first = points.next()?;
    points.next().is_none().then_some(Key::from(first))
}

/// The text and the fingers disagree since a wrong press, and nobody knows yet what happened.
struct Doubt {
    /// The first letter in doubt.
    from: usize,
    /// Its first press.
    press: usize,
    /// Letters already met when it began.
    met: usize,
    /// Letters judged in it: they are judged again when it is read in another way.
    judged: BTreeSet<usize>,
    /// Mistakes in it, the way it is read now.
    cost: usize,
    /// Presses in a row, wrong and right.
    wrong: u32,
    right: usize,
}

/// Where the fingers may be, and what that says of the presses of a doubt.
struct Place {
    /// The letter that comes next there.
    next: usize,
    proven: bool,
    reading: Reading,
}

#[derive(Clone, Copy)]
struct Struck {
    key: Key,
    /// A letter, not a cell.
    letter: Option<usize>,
    did: Did,
}

/// Cells are all the characters of the text. Letters are those that have to be typed: all of them,
/// except the indentation of code. Everything in here counts letters.
pub struct Typing {
    manner: Manner,
    code: bool,
    /// The number of every character made of several code points.
    several: HashMap<String, Key>,
    /// How many characters the text has.
    size: usize,
    /// The cell of every letter.
    cells: Vec<usize>,
    wanted: Vec<Key>,
    /// The first letter of the word of every letter, and of the end. The blank after a word belongs
    /// to it. Looked for at every space, a text without any would take seconds.
    words: Vec<usize>,
    marks: Vec<Mark>,
    /// Wrong at the first strike, whatever came after.
    slipped: Vec<bool>,
    /// The first strike has been seen.
    judged: Vec<bool>,
    presses: Vec<Struck>,
    /// The next letter to type.
    at: usize,
    /// Letters met so far. Going back does not take any away.
    met: usize,

    /// Only in `flow`: a realignment was made here, and Backspace stops.
    floor: usize,
    doubt: Option<Doubt>,
    /// Only in `flow`: the ball waits for the right key.
    waiting: bool,
    /// Letters that are free of blame once they are erased: another one was the mistake.
    innocent: BTreeSet<usize>,
}

impl Typing {
    /// `text` is the lines joined by `glue`.
    pub fn new(text: &str, manner: Manner, glue: Glue) -> Self {
        let code = glue == Glue::Line;
        let joined = if code {
            text.into()
        } else {
            text.replace('\n', glue.text())
        };
        let text = ComposingNormalizerBorrowed::new_nfc().normalize(&joined);
        let mut several = HashMap::new();
        let (mut cells, mut wanted) = (Vec::with_capacity(text.len()), Vec::new());
        let (mut words, mut first) = (Vec::with_capacity(text.len() + 1), 0);
        let mut size = 0;
        let mut indented = code;
        for (cell, character) in text.graphemes(true).enumerate() {
            size += 1;
            let key = single(character).unwrap_or_else(|| {
                let next = SEVERAL + Key::try_from(several.len()).unwrap_or(0);
                *several.entry(character.to_owned()).or_insert(next)
            });
            if indented && key == SPACE {
                continue;
            }
            indented = code && key == LINE;
            cells.push(cell);
            wanted.push(key);
            words.push(first);
            if is_blank(key) {
                first = wanted.len();
            }
        }
        words.push(first);
        let letters = wanted.len();
        Self {
            manner,
            code,
            several,
            size,
            cells,
            wanted,
            words,
            marks: vec![Mark::Untouched; letters],
            slipped: vec![false; letters],
            judged: vec![false; letters],
            presses: Vec::new(),
            at: 0,
            met: 0,
            floor: 0,
            doubt: None,
            waiting: false,
            innocent: BTreeSet::new(),
        }
    }

    /// Letters met so far: struck at least once, or jumped over.
    pub fn reached(&self) -> usize {
        self.met
    }

    /// What every press did. A realignment reads the latest ones again, so ask at the end.
    pub fn presses(&self) -> Vec<Press> {
        self.presses
            .iter()
            .map(|&Struck { letter, did, .. }| Press {
                cell: letter.map(|letter| self.cells.get(letter).copied().unwrap_or(self.size)),
                did,
            })
            .collect()
    }

    /// How every character of the text ended.
    pub fn marks(&self) -> Vec<Mark> {
        self.spread(&self.marks, Mark::Untouched)
    }

    /// The characters that went wrong at the first strike, corrected or not.
    pub fn slipped(&self) -> Vec<bool> {
        self.spread(&self.slipped, false)
    }

    fn spread<T: Copy>(&self, of_letters: &[T], elsewhere: T) -> Vec<T> {
        let mut all = vec![elsewhere; self.size];
        for (&cell, &value) in self.cells.iter().zip(of_letters) {
            all[cell] = value;
        }
        all
    }

    fn finished(&self) -> bool {
        self.at == self.wanted.len()
    }

    /// Types one character.
    pub fn strike(&mut self, character: &str) {
        let key = match single(character).or_else(|| self.several.get(character).copied()) {
            // Many people end a line with Enter. Only in code is it a character of its own.
            Some(LINE) if !self.code => SPACE,
            Some(key) => key,
            None => STRANGER,
        };
        if self.finished() {
            self.note(key, Did::Held, None);
        } else if key == self.wanted[self.at] {
            self.right(key);
        } else {
            match self.manner {
                Manner::Stop => self.hold(key),
                Manner::Flow => self.stray(key),
                Manner::Word => self.restart(key),
            }
        }
    }

    /// Steps back.
    pub fn erase(&mut self) {
        self.back(self.at.saturating_sub(1));
    }

    /// Steps back over spaces and then a word.
    pub fn erase_word(&mut self) {
        let mut to = self.at;
        while to > 0 && is_blank(self.wanted[to - 1]) {
            to -= 1;
        }
        self.back(self.words[to]);
    }

    fn note(&mut self, key: Key, did: Did, letter: Option<usize>) {
        self.presses.push(Struck { key, letter, did });
    }

    /// Only the first strike decides whether a letter slipped.
    fn judge(&mut self, right: bool) {
        self.met = self.met.max(self.at + 1);
        if self.judged[self.at] {
            return;
        }
        self.judged[self.at] = true;
        if let Some(doubt) = &mut self.doubt {
            doubt.judged.insert(self.at);
        }
        // Struck again after it was erased: from now on its mistakes are its own.
        self.innocent.remove(&self.at);
        self.slipped[self.at] = !right;
    }

    fn met_with(&mut self, right: bool) {
        self.judge(right);
        self.marks[self.at] = if right {
            self.good(self.at)
        } else {
            Mark::Wrong
        };
    }

    fn good(&self, letter: usize) -> Mark {
        if self.slipped[letter] {
            Mark::Corrected
        } else {
            Mark::Right
        }
    }

    fn right(&mut self, key: Key) {
        self.note(key, Did::Right, Some(self.at));
        self.met_with(true);
        self.at += 1;
        if let Some(doubt) = &mut self.doubt {
            doubt.wrong = 0;
            doubt.right += 1;
            if doubt.right >= PROOF {
                self.doubt = None;
                self.waiting = false;
            }
        }
    }

    fn hold(&mut self, key: Key) {
        self.note(key, Did::Held, Some(self.at));
        self.met_with(false);
    }

    fn restart(&mut self, key: Key) {
        let first = self.words[self.at];
        let did = if first == self.at {
            Did::Held
        } else {
            Did::Wrong
        };
        self.note(key, did, Some(self.at));
        self.judge(false);
        self.free(first);
    }

    /// Goes back to a letter: what comes after it is free again.
    fn free(&mut self, to: usize) {
        // The ball may have been waiting on a wrong letter.
        self.marks[to..=self.at].fill(Mark::Untouched);
        self.at = to;
    }

    /// Where Backspace has to stop.
    fn limit(&self) -> usize {
        match self.manner {
            _ if self.finished() => self.at,
            Manner::Stop => self.at,
            Manner::Flow => self.floor,
            Manner::Word => self.words[self.at],
        }
    }

    fn back(&mut self, to: usize) {
        let to = to.max(self.limit());
        if to == self.at {
            self.note(STRANGER, Did::Erased, None);
            return;
        }
        self.note(STRANGER, Did::Erased, Some(to));
        if let Some(doubt) = self.doubt.take() {
            self.innocent = self.excused(&doubt);
        }
        self.waiting = false;
        for &letter in self.innocent.range(to..=self.at) {
            self.judged[letter] = false;
            self.slipped[letter] = false;
        }
        self.free(to);
    }

    // What follows is only for `flow`.

    fn open(&self) -> Doubt {
        Doubt {
            from: self.at,
            press: self.presses.len(),
            met: self.met,
            judged: BTreeSet::new(),
            cost: 0,
            wrong: 0,
            right: 0,
        }
    }

    /// The characters typed since a doubt began.
    fn since(&self, doubt: &Doubt) -> Vec<Key> {
        self.presses[doubt.press..]
            .iter()
            // A Backspace that did nothing.
            .filter(|press| press.did != Did::Erased)
            .map(|press| press.key)
            .collect()
    }

    /// A wrong press: a slip of its own, or the sign that the fingers are somewhere else.
    fn stray(&mut self, key: Key) {
        let mut doubt = self.doubt.take().unwrap_or_else(|| self.open());
        doubt.right = 0;

        // Two keys in the wrong order.
        let swapped = doubt.wrong > 0
            && key == self.wanted[self.at - 1]
            && self
                .presses
                .last()
                .is_some_and(|last| last.did == Did::Wrong && last.key == self.wanted[self.at]);
        if swapped {
            doubt.wrong = 0;
            self.doubt = Some(doubt);
            self.note(key, Did::Right, Some(self.at));
            self.met_with(true);
            self.at += 1;
            return;
        }

        doubt.cost += 1;
        if let Some(found) = self.look(&doubt, key) {
            self.note(key, Did::Right, None);
            self.go(&mut doubt, &found);
            doubt.cost = found.reading.cost;
            doubt.wrong = 0;
            self.waiting &= !found.proven;
            self.doubt = Some(doubt);
            return;
        }

        self.waiting |= doubt.wrong >= PARAMS.typing.stray_after;
        // A space too many between two words does not go through the next one.
        let extra = is_blank(key) && self.words[self.at] == self.at;
        let stays = self.waiting || extra;
        doubt.wrong += u32::from(!stays);
        let began = doubt.press;
        self.doubt = Some(doubt);
        if stays {
            self.hold(key);
        } else {
            self.note(key, Did::Wrong, Some(self.at));
            self.met_with(false);
            self.at += 1;
        }
        if self.presses.len() - began >= MEMORY {
            // While the ball waits there is always a doubt: it is what ends the wait.
            self.doubt = self.waiting.then(|| self.open());
        }
    }

    /// Looks for the place where the last characters typed agree with the text.
    fn look(&self, doubt: &Doubt, key: Key) -> Option<Place> {
        let before = self.since(doubt);
        let typed = [before.as_slice(), &[key]].concat();
        let last = self.wanted.len();
        // Where the fingers are if they neither skipped nor added anything.
        let here = doubt.from + typed.len();
        let held = here.saturating_sub(self.at + 1);
        let reach = (REACH + held).min(REACH.max(doubt.cost));
        let mut best = self.look_ahead(doubt, &typed);
        // Every letter of distance is a mistake: what is further away cannot be better.
        for away in 0..=reach {
            if best.as_ref().is_some_and(|best| away >= best.reading.cost) {
                break;
            }
            let behind = here.checked_sub(away).filter(|_| away > 0);
            for place in [Some(here + away), behind].into_iter().flatten() {
                if place == self.at + 1
                    || place <= doubt.from
                    || place > last
                    || self.wanted[place - 1] != key
                {
                    continue;
                }
                let proven = self.agrees(&typed, doubt.from, place, PROOF);
                let ending = place == last || self.at + 1 == last;
                if !proven && !ending && !is_blank(key) {
                    continue;
                }
                let reading = read(&before, &self.wanted[doubt.from..place - 1]);
                let cost = reading.cost;
                if best.as_ref().is_some_and(|best| cost >= best.reading.cost) {
                    continue;
                }
                let cheap = proven && cost <= doubt.cost;
                let ends = if place == last {
                    cost == 1 && place > here
                } else {
                    cost < doubt.cost
                };
                if (cheap && !self.waiting)
                    || (ending && ends)
                    || ((is_blank(key) || cheap) && self.likely(doubt, place, &reading))
                {
                    best = Some(Place {
                        next: place,
                        proven,
                        reading,
                    });
                }
            }
        }
        best
    }

    /// Whoever goes on without looking at the screen leaves the waiting ball far behind.
    fn look_ahead(&self, doubt: &Doubt, typed: &[Key]) -> Option<Place> {
        if !self.waiting || typed.len() <= LONG_PROOF {
            return None;
        }
        let end = self.wanted.len().min(self.at + FAR);
        let place = (self.at + LONG_PROOF..=end)
            .find(|&place| self.agrees(typed, doubt.from, place, LONG_PROOF))?;
        Some(Place {
            next: place,
            proven: true,
            reading: read(
                &typed[..typed.len() - 1],
                &self.wanted[doubt.from..place - 1],
            ),
        })
    }

    /// Whether the last characters typed, as many as the proof needs, are the ones before a place.
    fn agrees(&self, typed: &[Key], from: usize, place: usize, proof: usize) -> bool {
        place >= proof
            && (1..=proof).all(|back| {
                let key = match typed.len().checked_sub(back) {
                    Some(order) => Some(typed[order]),
                    // Before the disagreement, what was typed is what the text says.
                    None => (from + typed.len())
                        .checked_sub(back)
                        .filter(|&earlier| self.kept(earlier))
                        .map(|earlier| self.wanted[earlier]),
                };
                key == Some(self.wanted[place - back])
            })
    }

    fn kept(&self, letter: usize) -> bool {
        matches!(self.marks[letter], Mark::Right | Mark::Corrected)
    }

    /// For a proof that is weak: a space, which ends a word whose last letters are missing or that
    /// had one too many, or three letters after rubbish, which are often found somewhere by chance.
    /// They jump over letters only if most of the way was typed, so that no hand runs through the
    /// text.
    fn likely(&self, doubt: &Doubt, place: usize, Reading { cost, steps }: &Reading) -> bool {
        if place <= self.at {
            return *cost <= doubt.cost;
        }
        let right = steps.iter().filter(|step| step.did == Did::Right).count() + 1;
        let word = self.words[doubt.from]..doubt.from;
        *cost < right + word.filter(|&letter| self.kept(letter)).count()
    }

    /// Reads the disagreement again as if the fingers had always been going to that place. The last
    /// press is the one that got there.
    fn go(&mut self, doubt: &mut Doubt, Place { next, reading, .. }: &Place) {
        let (from, place) = (doubt.from, *next);
        let mut arrived = BTreeSet::from([place - 1]);
        let mut late = BTreeSet::new();
        let last = Step {
            letter: place - 1 - from,
            did: Did::Right,
        };
        let typed = self.presses[doubt.press..]
            .iter_mut()
            .filter(|press| press.did != Did::Erased);
        for (press, step) in typed.zip(reading.steps.iter().chain([&last])) {
            let letter = from + step.letter;
            (press.letter, press.did) = (Some(letter), step.did);
            match step.did {
                Did::Right => arrived.insert(letter),
                Did::Held => late.insert(letter),
                Did::Wrong | Did::Erased => false,
            };
        }
        let seen: RangeInclusive<usize> = from..=self.at.max(place - 1);
        for letter in seen {
            let (passed, there) = (letter < place, arrived.contains(&letter));
            if doubt.judged.contains(&letter) || !self.judged[letter] {
                self.slipped[letter] = passed && (!there || late.contains(&letter));
                self.judged[letter] = passed;
                if passed {
                    doubt.judged.insert(letter);
                }
            }
            self.marks[letter] = if !passed {
                Mark::Untouched
            } else if there {
                self.good(letter)
            } else {
                Mark::Wrong
            };
        }
        self.met = doubt.met.max(place);
        self.at = place;
        self.floor = place;
    }

    /// Whoever goes back to correct a slip has often typed other letters after it: the ones that
    /// only came too early, or too late, were not mistakes.
    fn excused(&self, doubt: &Doubt) -> BTreeSet<usize> {
        let typed = self.since(doubt);
        let here = doubt.from + typed.len();
        let places = here.saturating_sub(REACH).max(doubt.from)..=here + REACH;
        let mut best: Option<(usize, Reading)> = None;
        for place in places {
            let end = place.min(self.wanted.len());
            let reading = read(&typed, &self.wanted[doubt.from..end]);
            let least = best.as_ref().map_or(doubt.cost, |(_, best)| best.cost);
            if reading.cost < least {
                best = Some((place, reading));
            }
        }
        let Some((place, reading)) = best else {
            return BTreeSet::new();
        };
        let was = |letter: usize, did: Did| {
            let letter = letter - doubt.from;
            reading.steps.contains(&Step { letter, did })
        };
        doubt
            .judged
            .iter()
            .copied()
            .filter(|&letter| {
                (letter >= place || was(letter, Did::Right)) && !was(letter, Did::Held)
            })
            .collect()
    }
}
