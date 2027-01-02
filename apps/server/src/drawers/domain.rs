use std::ops::Range;

use chrono::{DateTime, Utc};
use unicode_normalization::{
    IsNormalized, UnicodeNormalization, char::canonical_combining_class, is_nfc_quick,
};

pub const MAX_PATH_CHARS: usize = 255;
pub const MAX_BODY_BYTES: usize = 1024 * 1024;
const MAX_SEARCH_CHARS: usize = 255;
const MAX_SHOWN_LINES: usize = 3;
const MAX_SHOWN_LINE_CHARS: usize = 200;

#[derive(Debug, Clone, Copy)]
pub enum Drawer {
    Memory,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileRefusal {
    EmptySegment,
    DotSegment,
    SpaceAroundSegment,
    ControlCharacterInPath,
    PathTooLong,
    PathTaken,
    BodyTooLong,
    NulInBody,
    BlankSearchText,
    SearchTextTooLong,
    LineBreakInSearchText,
    NulInSearchText,
}

fn composed(path: &str) -> String {
    path.nfc().collect()
}

#[derive(Debug)]
pub struct FilePath(String);

impl FilePath {
    pub fn parse(raw: &str) -> Result<Self, FileRefusal> {
        let path = composed(raw);
        if path.chars().any(char::is_control) {
            return Err(FileRefusal::ControlCharacterInPath);
        }
        if path.chars().count() > MAX_PATH_CHARS {
            return Err(FileRefusal::PathTooLong);
        }
        for segment in path.split('/') {
            match segment {
                "" => return Err(FileRefusal::EmptySegment),
                "." | ".." => return Err(FileRefusal::DotSegment),
                _ if segment.trim() != segment => return Err(FileRefusal::SpaceAroundSegment),
                _ => {}
            }
        }
        Ok(Self(path))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug)]
pub struct PathPrefix(String);

impl PathPrefix {
    pub fn parse(raw: &str) -> Result<Self, FileRefusal> {
        if raw.chars().any(char::is_control) {
            return Err(FileRefusal::ControlCharacterInPath);
        }
        Ok(Self(composed(raw)))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug)]
pub struct FileBody(String);

impl FileBody {
    pub fn check(raw: String) -> Result<Self, FileRefusal> {
        if raw.len() > MAX_BODY_BYTES {
            return Err(FileRefusal::BodyTooLong);
        }
        if raw.contains('\0') {
            return Err(FileRefusal::NulInBody);
        }
        Ok(Self(raw))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug)]
pub struct DrawerFile {
    pub path: String,
    pub body: String,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct DrawerFileSummary {
    pub path: String,
    pub size: i32,
    pub version: i64,
    pub updated_at: DateTime<Utc>,
}

pub fn is_seen_version(file: &DrawerFile, seen_version: i64) -> bool {
    file.version == seen_version
}

fn folded(text: &str) -> impl Iterator<Item = char> {
    text.chars().flat_map(char::to_lowercase).nfc()
}

fn never_joins_the_char_before(c: char) -> bool {
    std::iter::once(c).nfc().next().is_some_and(|first| {
        canonical_combining_class(first) == 0
            && is_nfc_quick(std::iter::once(first)) == IsNormalized::Yes
    })
}

fn lines(body: &str) -> impl Iterator<Item = &str> {
    body.split('\n')
        .flat_map(|line| line.strip_suffix('\r').unwrap_or(line).split('\r'))
}

#[derive(Debug)]
pub struct SearchText {
    folded: String,
}

impl SearchText {
    pub fn parse(raw: &str) -> Result<Self, FileRefusal> {
        if raw.contains('\0') {
            return Err(FileRefusal::NulInSearchText);
        }
        if raw.contains(['\n', '\r']) {
            return Err(FileRefusal::LineBreakInSearchText);
        }
        if raw.trim().is_empty() {
            return Err(FileRefusal::BlankSearchText);
        }
        if raw.nfc().count() > MAX_SEARCH_CHARS {
            return Err(FileRefusal::SearchTextTooLong);
        }
        Ok(Self {
            folded: folded(raw).collect(),
        })
    }

    pub fn find_in(&self, file: DrawerFile) -> Option<FileMatch> {
        let mut matched_line_count = 0;
        let mut matched_lines = Vec::new();
        let mut folded_line = String::new();
        for (index, line) in lines(&file.body).enumerate() {
            folded_line.clear();
            folded_line.extend(folded(line));
            let Some(start) = folded_line.find(&self.folded) else {
                continue;
            };
            matched_line_count += 1;
            if matched_lines.len() < MAX_SHOWN_LINES {
                let found = start..start + self.folded.len();
                matched_lines.push(MatchedLine::around(index + 1, line, found));
            }
        }
        (matched_line_count > 0).then_some(FileMatch {
            path: file.path,
            version: file.version,
            updated_at: file.updated_at,
            matched_line_count,
            matched_lines,
        })
    }
}

pub struct FileMatch {
    pub path: String,
    pub version: i64,
    pub updated_at: DateTime<Utc>,
    pub matched_line_count: usize,
    pub matched_lines: Vec<MatchedLine>,
}

pub struct MatchedLine {
    pub number: usize,
    pub text: String,
    pub cut: bool,
}

impl MatchedLine {
    fn around(number: usize, line: &str, found_in_folded: Range<usize>) -> Self {
        let line_chars = line.chars().count();
        if line_chars <= MAX_SHOWN_LINE_CHARS {
            return Self {
                number,
                text: line.to_owned(),
                cut: false,
            };
        }
        let found = chars_as_written(line, found_in_folded);
        let room = MAX_SHOWN_LINE_CHARS.saturating_sub(found.len());
        let skipped = found
            .start
            .saturating_sub(room / 2)
            .min(line_chars - MAX_SHOWN_LINE_CHARS);
        Self {
            number,
            text: line
                .chars()
                .skip(skipped)
                .take(MAX_SHOWN_LINE_CHARS)
                .collect(),
            cut: true,
        }
    }
}

fn chars_as_written(line: &str, folded_bytes: Range<usize>) -> Range<usize> {
    let mut written = 0..0;
    let (mut piece_start, mut folded_end) = (0, 0);
    let piece_ends = line
        .char_indices()
        .enumerate()
        .filter(|(_, (_, c))| never_joins_the_char_before(*c))
        .map(|(chars, (bytes, _))| (chars, bytes))
        .chain([(line.chars().count(), line.len())]);
    for (chars, piece_end) in piece_ends {
        let piece = folded(&line[piece_start..piece_end]);
        folded_end += piece.map(char::len_utf8).sum::<usize>();
        piece_start = piece_end;
        if folded_end <= folded_bytes.start {
            written.start = chars;
        }
        written.end = chars;
        if folded_end >= folded_bytes.end {
            break;
        }
    }
    written
}
