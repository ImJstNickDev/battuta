//! Names of people: which ones are allowed, and when two of them are the same.

use icu_normalizer::{ComposingNormalizerBorrowed, DecomposingNormalizerBorrowed};
use icu_properties::{
    CodePointMapData, CodePointSetData,
    props::{DefaultIgnorableCodePoint, GeneralCategory, GeneralCategoryGroup, Script},
};

const SHORTEST: usize = 2;
const LONGEST: usize = 24;
/// How much of a name is compared. Strangers can send a long one, and some letters become eighteen
/// when they are taken apart.
const COMPARED: usize = 200;
/// Marks on one letter: enough for every script, not for a tower of accents.
const MARKS: usize = 2;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Name {
    pub shown: String,
    pub folded: String,
    pub outline: String,
}

/// Letters of any script, digits, spaces inside, and `-_.'`.
pub fn read(text: &str) -> Option<Name> {
    // Phones write the curved apostrophe by themselves.
    let straight = text.replace(['’', '‘', 'ʼ'], "'");
    let words: Vec<_> = straight
        .split(' ')
        .filter(|word| !word.is_empty())
        .collect();
    let shown = ComposingNormalizerBorrowed::new_nfc()
        .normalize(&words.join(" "))
        .into_owned();
    if !(SHORTEST..=LONGEST).contains(&shown.chars().count()) {
        return None;
    }
    let categories = CodePointMapData::<GeneralCategory>::new();
    let invisible = CodePointSetData::new::<DefaultIgnorableCodePoint>();
    let (mut anything, mut on_letter, mut marks) = (false, false, 0);
    for letter in shown.chars() {
        let category = categories.get(letter);
        if invisible.contains(letter) {
            return None;
        } else if GeneralCategoryGroup::Letter.contains(category) {
            (anything, on_letter, marks) = (true, true, 0);
        } else if category == GeneralCategory::DecimalNumber {
            (anything, on_letter) = (true, false);
        } else if GeneralCategoryGroup::Mark.contains(category) && on_letter && marks < MARKS {
            marks += 1;
        } else if matches!(letter, ' ' | '-' | '_' | '.' | '\'') {
            on_letter = false;
        } else {
            return None;
        }
    }
    let folded = fold(&shown);
    let outline = outline(&shown);
    (anything && is_one_script(&shown)).then_some(Name {
        shown,
        folded,
        outline,
    })
}

/// Whether nothing in a text of somebody else plays tricks on the eyes: invisible characters, spaces
/// that no space bar types, characters that turn a line around, and towers of accents.
pub fn is_plain(text: &str) -> bool {
    let categories = CodePointMapData::<GeneralCategory>::new();
    let invisible = CodePointSetData::new::<DefaultIgnorableCodePoint>();
    let mut marks = 0;
    text.chars().all(|letter| {
        let category = categories.get(letter);
        let is_mark = GeneralCategoryGroup::Mark.contains(category);
        marks = if is_mark { marks + 1 } else { 0 };
        marks <= MARKS
            && !invisible.contains(letter)
            && (letter == ' ' || !GeneralCategoryGroup::Separator.contains(category))
            && !matches!(category, GeneralCategory::Control | GeneralCategory::Format)
            // The sign of Braille that has no dots.
            && letter != '\u{2800}'
    })
}

/// Letters of two scripts together are a disguise, such as "Nic" and an Armenian "o". Those of East
/// Asia go together, and with the Latin ones.
fn is_one_script(text: &str) -> bool {
    let scripts = CodePointMapData::<Script>::new();
    let mut found: Vec<_> = text
        .chars()
        .filter_map(|letter| match scripts.get(letter) {
            Script::Common | Script::Inherited => None,
            Script::Hiragana | Script::Katakana | Script::Hangul | Script::Bopomofo => {
                Some(Script::Han)
            }
            script => Some(script),
        })
        .collect();
    found.sort_unstable();
    found.dedup();
    found.len() < 2
        || found
            .iter()
            .all(|one| [Script::Latin, Script::Han].contains(one))
}

/// What is left of a name at a glance: "0lga" is "Olga", `AIdo` is "Aldo". Only to refuse a new
/// name: whoever signs in writes their own. A small "i" has its dot: Gaia is not Gala.
pub fn outline(shown: &str) -> String {
    let apart = DecomposingNormalizerBorrowed::new_nfkd().normalize(shown);
    let plain: String = apart
        .chars()
        .filter(|letter| !matches!(letter, '-' | '_' | '.' | '\''))
        .map(|letter| match letter {
            'I' | 'Ι' | 'І' | 'ꓲ' | '1' => 'l',
            '0' => 'o',
            other => other,
        })
        .collect();
    fold(&plain).replace("rn", "m").replace("vv", "w")
}

/// The name as it is compared: without case, and with one letter in place of all those that
/// look like it, so that nobody can pass for somebody else.
pub fn fold(text: &str) -> String {
    let end = text.char_indices().nth(COMPARED);
    let text = end.map_or(text, |(end, _)| &text[..end]);
    let plain = ComposingNormalizerBorrowed::new_nfkc();
    let mut folded = String::with_capacity(text.len());
    // Taken apart first, so that a letter with an accent is compared by both.
    let apart = DecomposingNormalizerBorrowed::new_nfkd().normalize(text);
    // Down, up and down, because some letters only meet their pair there, as "ß" meets "SS".
    for letter in apart.to_lowercase().to_uppercase().to_lowercase().chars() {
        // The dot that a Turkish capital İ leaves behind.
        if letter == '\u{307}' && folded.ends_with('i') {
            continue;
        }
        folded.push(latin(letter));
    }
    let words: Vec<_> = folded.split_whitespace().collect();
    plain.normalize(&words.join(" ")).into_owned()
}

/// Greek, Cyrillic and Lisu letters that look like Latin ones, small or capital, and the small
/// capitals that pages of "fancy letters" give. Not every pair there is.
fn latin(letter: char) -> char {
    match letter {
        'а' | 'α' | 'ɑ' | 'ᴀ' | 'ꓮ' => 'a',
        'в' | 'β' | 'ʙ' | 'ꓐ' => 'b',
        'с' | 'ϲ' | 'ᴄ' | 'ꓚ' => 'c',
        'ԁ' | 'ᴅ' | 'ꓓ' => 'd',
        'е' | 'ε' | 'ᴇ' | 'ꓰ' => 'e',
        'ꜰ' | 'ꓝ' => 'f',
        'ɡ' | 'ɢ' | 'ꓖ' => 'g',
        'н' | 'һ' | 'η' | 'ʜ' | 'ꓧ' => 'h',
        'і' | 'ι' | 'ı' | 'ɪ' | 'ꓲ' => 'i',
        'ј' | 'ᴊ' | 'ꓙ' => 'j',
        'к' | 'κ' | 'ᴋ' | 'ꓗ' => 'k',
        'ӏ' | 'ʟ' | 'ǀ' | 'ꓡ' => 'l',
        'м' | 'μ' | 'ᴍ' | 'ꓟ' => 'm',
        'ν' | 'ɴ' | 'ꓠ' => 'n',
        'о' | 'ο' | 'ᴏ' | 'ꓳ' => 'o',
        'р' | 'ρ' | 'ᴘ' | 'ꓑ' => 'p',
        'ԛ' => 'q',
        'ʀ' | 'ꓣ' => 'r',
        'ѕ' | 'ꜱ' | 'ꓢ' => 's',
        'т' | 'τ' | 'ᴛ' | 'ꓔ' => 't',
        'ᴜ' | 'ꓴ' => 'u',
        'ѵ' | 'ᴠ' | 'ꓦ' => 'v',
        'ԝ' | 'ᴡ' | 'ꓪ' => 'w',
        'х' | 'χ' | 'ꓫ' => 'x',
        'у' | 'υ' | 'ʏ' | 'ꓬ' => 'y',
        'ζ' | 'ᴢ' | 'ꓜ' => 'z',
        'ς' => 'σ',
        '’' | '‘' | 'ʼ' => '\'',
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_plain_text_has_nothing_hidden() {
        for text in ["Perché no? — “Sì”, 5 €", "q\u{301}\u{302}", "नमस्ते"] {
            assert!(is_plain(text), "{text}");
        }
        for text in [
            "\u{202e}no",
            "n\u{200b}o",
            "n\u{ad}o",
            "n\no",
            "n\u{a0}o",
            "n\u{2028}o",
            "n\u{2800}o",
            "q\u{301}\u{302}\u{303}",
        ] {
            assert!(!is_plain(text), "{text:?}");
        }
    }

    #[test]
    fn names_of_every_script_are_allowed() {
        for (text, shown) in [
            ("Zoë", "Zoë"),
            ("Zoe\u{308}", "Zoë"),
            ("  Anna   Maria ", "Anna Maria"),
            ("D’Angelo", "D'Angelo"),
            ("Дмитрий", "Дмитрий"),
            ("हिन्दी", "हिन्दी"),
            ("محمد", "محمد"),
            ("美咲", "美咲"),
            ("j.r_r-7", "j.r_r-7"),
            ("42", "42"),
            ("サトウ美咲", "サトウ美咲"),
            ("Ken 健", "Ken 健"),
        ] {
            assert_eq!(read(text).map(|name| name.shown).as_deref(), Some(shown));
        }
    }

    #[test]
    fn what_is_not_a_name_is_refused() {
        for text in [
            "",
            "a",
            "   a   ",
            "abcdefghijklmnopqrstuvwxy",
            "--",
            "a\nb",
            "a\tb",
            "a/b",
            "<b>",
            "a@b",
            "smile😀",
            "ni\u{200b}co",
            "ni\u{ad}co",
            "nico\u{202e}",
            "\u{3164}\u{3164}",
            "\u{301}ab",
            "a\u{316}\u{317}\u{318}b",
            // An Armenian letter among the Latin ones, and two alphabets in one word.
            "Nic\u{585}",
            "Меn",
        ] {
            assert_eq!(read(text), None, "{text:?}");
        }
    }

    #[test]
    fn lookalikes_are_the_same_person() {
        for (one, other) in [
            ("Nico", "nICO"),
            ("nico", "ｎｉｃｏ"),
            ("nico", "𝓃𝒾𝒸ℴ"),
            ("Paco", "Расо"),
            ("Zoë", "ZOE\u{308}"),
            ("Zoë", "zоё"),
            ("KATIA", "ΚΑΤΙΑ"),
            ("NICO", "ɴɪᴄᴏ"),
            ("NICO", "ꓠꓲꓚꓳ"),
            ("İpek", "ipek"),
            ("Strauß", "STRAUSS"),
            ("ΟΔΥΣΣΕΥΣ", "Οδυσσευς"),
            ("Anna Maria", "anna\u{a0}maria"),
        ] {
            assert_eq!(fold(one), fold(other), "{one} and {other}");
        }
        assert_ne!(fold("Nicolo"), fold("Nicolò"));
        assert_ne!(fold("Anna Maria"), fold("Annamaria"));
    }

    #[test]
    fn nobody_passes_for_somebody_else_at_a_glance() {
        let outline = |name| read(name).expect("a name").outline;
        for (one, other) in [
            ("Aldo", "AIdo"),
            ("Carla", "Car1a"),
            ("Olga", "0lga"),
            ("Marco", "rnarco"),
            ("Ben", "Ben."),
            // A click of the tongue, which looks like a small L.
            ("Bell", "Be\u{1c0}\u{1c0}"),
        ] {
            assert_eq!(outline(one), outline(other), "{one} and {other}");
        }
        for (one, other) in [
            ("Nicolo", "Nicolò"),
            ("Anna Maria", "Annamaria"),
            ("Ada", "Ida"),
            // Two people of the same class.
            ("Gaia", "Gala"),
            ("Elia", "Ella"),
            ("Maria", "Marla"),
        ] {
            assert_ne!(outline(one), outline(other), "{one} and {other}");
        }
    }

    #[test]
    fn a_name_without_an_end_is_not_read_to_the_end() {
        let long = "\u{fdfa}".repeat(21_000);
        assert!(fold(&long).chars().count() <= COMPARED * 18);
    }

    #[test]
    fn folding_again_changes_nothing() {
        for text in ["İstanbul", "Дмитрий", "ﬁne", "ẞ", "Ωmega", "D'Angelo"] {
            assert_eq!(fold(&fold(text)), fold(text), "{text}");
        }
    }

    #[test]
    fn whoever_joins_can_sign_in() {
        for letter in '\0'..='\u{2fff}' {
            let typed = format!("a{letter}b");
            if let Some(name) = read(&typed) {
                assert_eq!(fold(&typed), name.folded, "{typed}");
                assert_eq!(fold(&name.folded), name.folded, "{typed}");
                assert_eq!(fold(&name.shown.to_uppercase()), name.folded, "{typed}");
            }
        }
    }
}
