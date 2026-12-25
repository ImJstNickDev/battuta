//! What somebody meant to type, when the text says something else.

use super::typing::{Did, Key};

/// What became of one typed character.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Step {
    /// The wanted letter that it belongs to. For a character too many, the one that comes after.
    pub letter: usize,
    pub did: Did,
}

pub struct Reading {
    /// Letters wrong, missing, too many, or swapped with their neighbour.
    pub cost: usize,
    /// One for each typed character.
    pub steps: Vec<Step>,
}

/// The reading of what was typed that needs the fewest mistakes: the distance of Damerau and
/// Levenshtein. Among equal ones it takes the one that puts the mistakes first, where the person
/// went wrong.
pub fn read(typed: &[Key], wanted: &[Key]) -> Reading {
    let width = wanted.len() + 1;
    let far = typed.len() + wanted.len() + 1;
    // How much it takes from character i and letter j to the end of both.
    let mut costs = vec![0; (typed.len() + 1) * width];
    let from = |costs: &[usize], i: usize, j: usize| {
        if i <= typed.len() && j < width {
            costs[i * width + j]
        } else {
            far
        }
    };
    let right = |i: usize, j: usize| typed.get(i) == wanted.get(j);
    let swapped = |i: usize, j: usize| {
        i + 1 < typed.len()
            && j + 1 < wanted.len()
            && typed[i] == wanted[j + 1]
            && typed[i + 1] == wanted[j]
    };

    for i in (0..=typed.len()).rev() {
        for j in (0..width).rev() {
            costs[i * width + j] = if i == typed.len() {
                wanted.len() - j
            } else if right(i, j) {
                from(&costs, i + 1, j + 1)
            } else {
                let mut least = from(&costs, i + 1, j + 1)
                    .min(from(&costs, i, j + 1))
                    .min(from(&costs, i + 1, j));
                if swapped(i, j) {
                    least = least.min(from(&costs, i + 2, j + 2));
                }
                1 + least
            };
        }
    }

    let mut steps = Vec::with_capacity(typed.len() + 1);
    let mut letter = 0;
    while steps.len() < typed.len() {
        let i = steps.len();
        let leads = |i, j| from(&costs, i, j) + 1 == from(&costs, steps.len(), letter);
        if right(i, letter) {
            steps.push(Step {
                letter,
                did: Did::Right,
            });
            letter += 1;
        } else if swapped(i, letter) && leads(i + 2, letter + 2) {
            // Two keys in the wrong order are one mistake: the second letter is innocent.
            steps.push(Step {
                letter,
                did: Did::Wrong,
            });
            steps.push(Step {
                letter: letter + 1,
                did: Did::Right,
            });
            letter += 2;
        } else if leads(i + 1, letter + 1) {
            steps.push(Step {
                letter,
                did: Did::Wrong,
            });
            letter += 1;
        } else if leads(i, letter + 1) {
            letter += 1;
        } else {
            steps.push(Step {
                letter,
                did: Did::Held,
            });
        }
    }
    Reading {
        cost: costs[0],
        steps,
    }
}
