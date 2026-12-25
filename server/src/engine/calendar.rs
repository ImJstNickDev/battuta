//! Days, weeks and seasons, as people write them: `2026-12-25`, `2026-W52`, `2026-4`.

use std::{fmt, str::FromStr};

use serde::{Deserialize, Deserializer, de::Error as _};

/// Milliseconds.
pub const DAY: i64 = 24 * 60 * 60 * 1000;

/// A local day, as the days since the first one of 1970. No time zones inside: the browser says
/// which day it is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Day(i32);

/// Days in 400 years, after which the calendar comes back the same.
const CYCLE: i32 = 146_097;
/// From the first of March of the year 0 to the first of January of 1970.
const TO_1970: i32 = 719_468;

impl Day {
    /// Nothing for a day that is not in the calendar.
    pub fn new(year: i32, month: i32, date: i32) -> Option<Self> {
        if !(0..=9999).contains(&year) {
            return None;
        }
        // Years that begin in March end with the day that not every year has.
        let months = month - 3;
        let years = year + months.div_euclid(12);
        let days = years * 365 + years.div_euclid(4) - years.div_euclid(100)
            + years.div_euclid(400)
            + (153 * months.rem_euclid(12) + 2) / 5
            + date
            - 1;
        let day = Self(days - TO_1970);
        (day.parts() == (year, month, date)).then_some(day)
    }

    /// The day in Greenwich at a Unix time in milliseconds.
    pub fn of(at: i64) -> Self {
        Self(i32::try_from(at.div_euclid(DAY)).expect("a time that a clock can show"))
    }

    /// Unix time of its noon in Greenwich, in milliseconds.
    pub fn noon(self) -> i64 {
        i64::from(self.0) * DAY + DAY / 2
    }

    /// Year, month and date.
    fn parts(self) -> (i32, i32, i32) {
        let days = self.0 + TO_1970;
        let (cycle, day) = (days.div_euclid(CYCLE), days.rem_euclid(CYCLE));
        let year = (day - day / 1460 + day / 36_524 - day / (CYCLE - 1)) / 365;
        let day = day - (365 * year + year / 4 - year / 100);
        let month = (5 * day + 2) / 153;
        let date = day - (153 * month + 2) / 5 + 1;
        // January and February belong to the year that began in March.
        let next = i32::from(month >= 10);
        (400 * cycle + year + next, month + 3 - 12 * next, date)
    }

    #[must_use]
    pub const fn plus(self, days: i32) -> Self {
        Self(self.0 + days)
    }

    /// Days from this one to the other.
    pub const fn until(self, other: Self) -> i32 {
        other.0 - self.0
    }

    /// The first day of its week.
    #[must_use]
    pub const fn monday(self) -> Self {
        // 1970 began on a Thursday.
        self.plus(-(self.0 + 3).rem_euclid(7))
    }

    pub fn week(self) -> Week {
        // A week belongs to the year of its Thursday.
        let thursday = self.monday().plus(3);
        let (year, ..) = thursday.parts();
        let days = Self::new(year, 1, 1).map_or(0, |first| first.until(thursday));
        Week {
            year,
            number: days / 7 + 1,
        }
    }

    pub fn season(self) -> Season {
        let (year, month, _) = self.parts();
        Season {
            year,
            quarter: (month + 2) / 3,
        }
    }
}

impl fmt::Display for Day {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let (year, month, date) = self.parts();
        write!(formatter, "{year:04}-{month:02}-{date:02}")
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct NotADay;

impl fmt::Display for NotADay {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("not a day such as 2026-12-25")
    }
}

impl std::error::Error for NotADay {}

impl FromStr for Day {
    type Err = NotADay;

    fn from_str(text: &str) -> Result<Self, NotADay> {
        if text.len() != 10 {
            return Err(NotADay);
        }
        let mut parts = text.split('-').map(|part| part.parse().unwrap_or(0));
        let mut next = || parts.next().unwrap_or(0);
        Self::new(next(), next(), next())
            // One way of writing each day: texts are compared with each other elsewhere.
            .filter(|day| day.to_string() == text)
            .ok_or(NotADay)
    }
}

impl<'de> Deserialize<'de> for Day {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        String::deserialize(from)?.parse().map_err(D::Error::custom)
    }
}

/// ISO week: it begins on Monday.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Week {
    year: i32,
    number: i32,
}

impl fmt::Display for Week {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{:04}-W{:02}", self.year, self.number)
    }
}

/// A quarter of a year.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Season {
    year: i32,
    /// From 1 to 4.
    quarter: i32,
}

impl fmt::Display for Season {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{:04}-{}", self.year, self.quarter)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_every_day_once() {
        let first = Day::new(1999, 12, 31).expect("a day");
        assert_eq!(Day::new(1970, 1, 1), Some(Day(0)));
        for after in 0..40_000 {
            let day = first.plus(after);
            assert_eq!(day.to_string().parse(), Ok(day));
            assert!(day.to_string() < day.plus(1).to_string());
        }
    }

    #[test]
    fn follows_the_clock_of_greenwich() {
        let christmas = Day::new(2026, 12, 25).expect("a day");
        let midnight = 1_798_156_800_000;
        assert_eq!(christmas.noon(), midnight + DAY / 2);
        assert_eq!(Day::of(midnight), christmas);
        assert_eq!(Day::of(midnight - 1), christmas.plus(-1));
        assert_eq!(Day::of(-1).to_string(), "1969-12-31");
    }

    #[test]
    fn knows_what_is_not_a_day() {
        for wrong in [
            "2027-02-29",
            "2026-13-01",
            "2026-00-10",
            "2026-04-31",
            "2026-1-011",
            "+026-01-01",
            "999999999-",
            "2026-12-25-",
            "oggi",
            "",
        ] {
            assert_eq!(wrong.parse::<Day>(), Err(NotADay), "{wrong}");
        }
        assert!("2028-02-29".parse::<Day>().is_ok());
    }
}
