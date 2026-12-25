//! Every JSON shape of the API. `cargo test` writes the TypeScript ones to
//! `web/src/api/generated`.
//!
//! `docs/architecture.md` says what they mean, and `web/src/model.ts` has the
//! types that the app uses for runs, events and exams.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Adds what every shape needs: JSON both ways, and the TypeScript type.
macro_rules! wire {
    ($($(#[$meta:meta])* $kind:ident $name:ident $body:tt)*) => {
        $(
            #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
            #[cfg_attr(test, derive(ts_rs::TS), ts(export))]
            $(#[$meta])*
            pub $kind $name $body
        )*
    };
}

wire! {
    /// What the page needs to know before anything else.
    struct Info {
        pub version: String,
        /// The owner still has to be created: only the first page answers.
        pub setup: bool,
        /// People may practise without an account.
        pub guests: bool,
        /// There are leaderboards.
        pub boards: bool,
        /// Language of the interface for somebody who has not chosen one.
        pub language: String,
        /// Shortest password allowed.
        pub password: u8,
        /// Who runs the installation and how to reach them, in their own words. Often empty.
        pub contact: String,
        /// Codes of the sentences that the administrators have hidden, by language.
        pub hidden: BTreeMap<String, Vec<String>>,
        /// Who is signed in.
        pub me: Option<Me>,
        /// The time of the server: the page says so when its own is days away.
        pub now: i64,
    }

    #[serde(rename_all = "lowercase")]
    #[derive(Copy, Eq)]
    enum Role { Owner, Admin, User }

    struct Me {
        pub id: i64,
        pub name: String,
        pub role: Role,
        /// Number of passkeys.
        pub passkeys: u32,
        /// Challenges at a distance that wait for this person.
        pub duels: u32,
        /// For a month after a link has given this account a new password: whoever had the link may
        /// have seen everything.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        pub reset: Option<ResetNote>,
    }

    /// Who made the last link that gave a password, or nobody for one made on the server, and when it
    /// was used. `count`: all those used in a month, because the person may know only of one.
    struct ResetNote { pub by: Option<String>, pub at: i64, pub count: u32 }

    struct SetupRequest { pub token: String, pub name: String, pub password: String, pub language: String }
    struct LoginRequest { pub name: String, pub password: String }
    struct TokenRequest { pub token: String }

    #[serde(rename_all = "lowercase")]
    #[derive(Copy, Eq)]
    enum TokenKind { Setup, Invite, Reset }

    /// What a link is for. The name says whose password it changes, or who invites.
    struct TokenInfo { pub kind: TokenKind, pub name: Option<String> }
    struct JoinRequest { pub token: String, pub name: String, pub password: String }
    struct ResetRequest { pub token: String, pub password: String }
    /// Another name for whoever asks, with the password that they have.
    struct NameRequest { pub name: String, pub password: String }
    struct PasswordRequest { pub current: String, pub password: String }
    struct LeaveRequest { pub password: String }

    /// A browser that is signed in.
    struct SessionRow {
        pub id: String,
        /// Such as "Firefox, Linux". Empty when the browser did not say.
        pub device: String,
        pub seen_at: i64,
        /// The one that is asking.
        pub current: bool,
    }

    struct PasskeyRow {
        pub id: String,
        pub name: String,
        pub created_at: i64,
        pub used_at: Option<i64>,
    }

    /// The question of a passkey: `{"publicKey": ...}` as `navigator.credentials` wants it, except
    /// that bytes are text, in the Base64 for addresses.
    struct PasskeyQuestion {
        pub id: String,
        #[cfg_attr(test, ts(type = "unknown"))]
        pub options: Value,
    }

    /// Asks for a new passkey. A browser left open must not be enough to add one.
    struct PasskeyRequest {
        pub password: String,
    }

    struct PasskeyAnswer {
        /// Only when it is a new one.
        pub name: Option<String>,
        #[cfg_attr(test, ts(type = "unknown"))]
        pub credential: Value,
    }

    /// See `Run` in `web/src/model.ts`: only the fields that the server reads have a type here.
    struct RunRecord {
        pub id: String,
        pub at: i64,
        pub day: String,
        pub place: String,
        pub language: String,
        pub layout: String,
        pub lines: Vec<String>,
        pub glue: String,
        pub manner: String,
        #[cfg_attr(test, ts(type = "unknown"))]
        pub score: Value,
        pub grain: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        pub keys: Option<String>,
    }

    struct EventRecord {
        pub id: String,
        pub at: i64,
        pub day: String,
        pub kind: String,
        #[cfg_attr(test, ts(type = "unknown"))]
        pub data: Value,
    }

    struct SettingRecord {
        pub key: String,
        #[cfg_attr(test, ts(type = "unknown"))]
        pub value: Value,
        pub at: i64,
    }

    struct ExamRecord {
        pub id: String,
        /// When it was handed in, on the clock of the server.
        pub at: i64,
        pub day: String,
        pub language: String,
        pub layout: String,
        pub speed: f64,
        pub accuracy: u32,
        /// One of the texts that open the next rank: the server decides.
        pub passage: bool,
        /// Long and precise enough for the rank. One that is not never comes with a sync.
        #[serde(default)]
        pub counts: bool,
    }

    struct SyncRequest {
        /// Whose facts these are. Somebody else may have signed in from another tab: then the
        /// answer is `unauthorized`, and nothing is stored.
        pub user: i64,
        /// Where the last answer ended, or 0.
        pub cursor: i64,
        /// The `latest` of that answer. A page older than the server does not say it.
        #[serde(default)]
        #[cfg_attr(test, ts(optional))]
        pub latest: Option<i64>,
        /// The runs that this browser believes the server has.
        pub count: u32,
        /// See `shared/vectors/digest.json`.
        pub digest: u32,
        pub runs: Vec<RunRecord>,
        pub events: Vec<EventRecord>,
        pub settings: Vec<SettingRecord>,
    }

    struct SyncReply {
        pub cursor: i64,
        /// The place of the last fact that is stored: later than the cursor if there is more.
        pub latest: i64,
        pub runs: Vec<RunRecord>,
        pub events: Vec<EventRecord>,
        pub settings: Vec<SettingRecord>,
        pub exams: Vec<ExamRecord>,
        /// There is more after the cursor: ask again at once.
        pub more: bool,
        /// Count or digest do not match: start from cursor 0 and send everything.
        pub again: bool,
        /// Not valid: ids of runs and events, keys of settings. The rest was stored.
        pub refused: Vec<String>,
    }

    /// The key log of a run: missing if there is none, or no longer.
    struct RunKeys {
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        pub keys: Option<String>,
    }

    struct ExamRequest { pub language: String, pub layout: String }

    /// A text for an official test.
    struct ExamPaper {
        pub id: String,
        pub lines: Vec<String>,
        pub seconds: u32,
        /// Milliseconds in which it has to come back. Not a time: the clock of a browser may be
        /// wrong.
        pub valid: i64,
    }

    /// Somebody as the others see them.
    struct Person {
        pub name: String,
        pub ball: String,
        pub colours: String,
        pub title: String,
        pub plate: String,
    }

    /// See `Standing` in `web/src/game/types.ts`.
    #[derive(Copy, Eq, PartialOrd, Ord)]
    struct Standing { pub rank: u32, pub division: u32 }

    struct BoardRow {
        /// From 1. People with the same result have the same place.
        pub place: u32,
        pub person: Person,
        pub value: f64,
        /// Only in the ranks: the best speed of somebody may be over what their next place asks for.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        pub standing: Option<Standing>,
        pub me: bool,
    }

    /// How many people have a place in each leaderboard, also further down than the rows.
    struct BoardSizes { pub rank: u32, pub week: u32, pub streak: u32 }

    /// The first fifty of each, then whoever is asking, if they come later.
    struct Boards {
        /// Such as `2027-1`.
        pub season: String,
        pub people: BoardSizes,
        /// The best speed that gave the rank of this season, in letters a minute.
        pub rank: Vec<BoardRow>,
        /// Points since Monday.
        pub week: Vec<BoardRow>,
        /// Days of the streak that is alive.
        pub streak: Vec<BoardRow>,
    }

    struct DuelRequest {
        /// The run to beat: the text and the ghost come from it. Only prose, 40 letters or more.
        pub run: RunRecord,
        /// Name of the person challenged, or nobody: then whoever has the link.
        pub to: Option<String>,
    }

    struct DuelRow {
        pub code: String,
        pub at: i64,
        pub from: Person,
        pub to: Option<Person>,
        pub mine: bool,
        pub language: String,
        /// Letters a minute of the two, once both have typed.
        pub speeds: Option<(f64, f64)>,
    }

    struct Duel {
        pub row: DuelRow,
        /// Typed with a space between two of them.
        pub lines: Vec<String>,
        /// Milliseconds at which the other one reached every letter. A pause lasts five seconds
        /// at most, as in the speed.
        pub ghost: Vec<u32>,
    }

    struct RaceRequest { pub language: String }
    struct RaceCode { pub code: String }

    /// From the browser to a live race.
    #[serde(tag = "type", rename_all = "lowercase")]
    enum RaceSend {
        /// Whoever made the race starts it.
        Start,
        /// Letters reached so far.
        Move { at: u32 },
        /// Only the first one counts. Sent again after a lost connection it does no harm.
        Done { run: Box<RunRecord> },
    }

    struct Runner {
        pub id: u32,
        pub person: Person,
        pub at: u32,
        /// It can still change while others are typing.
        pub place: Option<u32>,
        /// Letters a minute since the start of the race, on the clock of the server.
        pub speed: Option<f64>,
        pub accuracy: Option<u32>,
        pub here: bool,
    }

    /// From a live race to the browser.
    #[serde(tag = "type", rename_all = "lowercase")]
    enum RaceTell {
        /// Everything: on arrival, whenever somebody comes or leaves, and when the first letter
        /// can be typed. The runners are those of the race; whoever came too late for it is not
        /// among them. There are no lines before the count. The language is that of whoever made the
        /// room: the others may be learning another one.
        Room { me: u32, host: u32, state: RaceState, language: String, lines: Vec<String>, runners: Vec<Runner> },
        /// The race starts after these milliseconds.
        Count { wait: u32 },
        Move { id: u32, at: u32 },
        /// Somebody has arrived, or has a new place. No place: the run did not count.
        Done { runner: Runner },
        Over { runners: Vec<Runner> },
    }

    #[serde(rename_all = "lowercase")]
    #[derive(Copy, Eq)]
    enum RaceState { Waiting, Counting, Running, Over }

    /// The browser sends it again at every visit. The server knows no time zones, and stops
    /// when the moments are over: after a month for whoever does not come back.
    struct Reminder {
        /// Hour and minute of the day, such as `19:30`: only to show it again.
        pub time: String,
        /// What `PushManager.subscribe` gave. Nothing on a browser without reminders, which
        /// only renews the hours for the other ones.
        #[cfg_attr(test, ts(type = "unknown"))]
        pub subscription: Value,
        /// At most 30, one for each of the coming days.
        pub next: Vec<Moment>,
    }

    /// When a reminder is due, and the local day it belongs to: whoever has typed on that
    /// day gets none.
    struct Moment { pub day: String, pub at: i64 }

    /// Stops the reminders of this browser, or of all browsers of the person.
    struct ReminderStop { pub all: bool }

    /// The key to subscribe with, and the time that the person has chosen, on any browser.
    struct PushInfo { pub key: String, pub time: Option<String> }

    struct UserRow {
        pub id: i64,
        pub name: String,
        pub role: Role,
        pub suspended: bool,
        /// An administrator has taken them out of the leaderboards.
        pub unlisted: bool,
        pub created_at: i64,
        /// The last day in which they signed in or synced.
        pub seen_day: Option<String>,
    }

    struct UserChange { pub role: Option<Role>, pub suspended: Option<bool>, pub unlisted: Option<bool> }

    struct InviteRequest {
        pub role: Role,
        pub note: String,
        pub days: u32,
        /// How many people can use it, or nothing for as many as they are.
        pub uses: Option<u32>,
    }

    /// A link with its secret: the only time that it can be read.
    struct Link {
        pub url: String,
        pub expires_at: i64,
    }

    struct InviteRow {
        pub id: i64,
        pub role: Role,
        pub note: String,
        pub uses: u32,
        pub max_uses: Option<u32>,
        pub created_at: i64,
        pub expires_at: i64,
        pub revoked: bool,
        /// Names of the people who joined with it.
        pub joined: Vec<String>,
    }

    /// Settings of the installation.
    struct Platform {
        pub guests: bool,
        pub boards: bool,
        pub language: String,
        pub password: u8,
        /// Who runs the installation and how to reach them: everybody reads it.
        pub contact: String,
    }

    /// Hides a sentence, or shows it again.
    struct HiddenChange { pub language: String, pub code: String, pub hidden: bool }

    /// Why a backup was made: at night, because somebody asked, before a new release changed the
    /// database, or before another backup took its place.
    #[serde(rename_all = "lowercase")]
    #[derive(Copy, Eq)]
    enum BackupKind { Night, Hand, Upgrade, Restore }

    struct BackupRow {
        /// Also its address: `GET /admin/backups/{name}`.
        pub name: String,
        pub kind: BackupKind,
        pub size: u64,
        pub at: i64,
    }

    struct Backups {
        /// The latest first.
        pub rows: Vec<BackupRow>,
        /// When the last attempt failed, or nothing if it went well. The log says why.
        pub failed_at: Option<i64>,
    }

    struct AuditRow {
        /// The next page is `GET /admin/audit?before=` the last of these.
        pub id: i64,
        pub at: i64,
        /// A name, or the command that somebody typed on the server: `$ battuta backup`.
        pub actor: String,
        /// One of `ACTIONS` in `server/src/admin/mod.rs`.
        pub action: String,
        /// A name, a note, the new value of a setting: never a secret.
        pub subject: String,
    }

    /// The page translates the code; people never read a message from the server.
    #[serde(rename_all = "snake_case")]
    #[derive(Copy, Eq)]
    enum ErrorCode {
        NotFound,
        MethodNotAllowed,
        Internal,
        BadRequest,
        /// Nobody is signed in.
        Unauthorized,
        /// Somebody is, but this is not for them.
        Forbidden,
        /// An administrator has taken them out of the leaderboards.
        Unlisted,
        WrongCredentials,
        Suspended,
        /// The owner cannot leave: somebody has to answer for the installation.
        OwnerStays,
        NameTaken,
        /// The password of this person came from a link that another administrator made: they need
        /// a new one from the owner before they can administer.
        GivenPassword,
        BadName,
        WeakPassword,
        /// Wrong, expired, revoked or used up.
        BadToken,
        TooManyRequests,
        TooLarge,
        /// The run does not match the text, or no hand could have typed it.
        Inconsistent,
        Expired,
        Full,
    }

    struct ErrorBody {
        pub error: ErrorCode,
        /// Seconds to wait before trying again.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        pub wait: Option<u32>,
    }
}

impl rusqlite::types::FromSql for Role {
    fn column_result(value: rusqlite::types::ValueRef<'_>) -> rusqlite::types::FromSqlResult<Self> {
        match value.as_str()? {
            "owner" => Ok(Self::Owner),
            "admin" => Ok(Self::Admin),
            "user" => Ok(Self::User),
            _ => Err(rusqlite::types::FromSqlError::InvalidType),
        }
    }
}

impl rusqlite::types::ToSql for Role {
    fn to_sql(&self, place: rusqlite::types::Assign<'_>) -> rusqlite::Result<()> {
        match self {
            Self::Owner => "owner",
            Self::Admin => "admin",
            Self::User => "user",
        }
        .to_sql(place)
    }
}
