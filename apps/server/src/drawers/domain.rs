use chrono::{DateTime, Utc};
use unicode_normalization::UnicodeNormalization;

pub const MAX_PATH_CHARS: usize = 255;
pub const MAX_BODY_BYTES: usize = 1024 * 1024;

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
