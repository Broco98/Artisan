use std::{collections::HashMap, net::IpAddr, sync::Mutex};

use argon2::{
    Argon2,
    password_hash::{PasswordHasher, PasswordVerifier, phc::PasswordHash},
};
use chrono::{DateTime, TimeDelta, Utc};
use sha2::{Digest, Sha256};
use unicode_normalization::UnicodeNormalization;
use uuid::Uuid;

use crate::blog_id::BlogId;

pub const SESSION_LIFETIME: TimeDelta = TimeDelta::days(30);
const EXTEND_SESSION_AT_MOST_EVERY: TimeDelta = TimeDelta::days(1);
const PASSWORD_SETUP_LIFETIME: TimeDelta = TimeDelta::hours(24);
pub const MIN_PASSWORD_CHARACTERS: usize = 15;

pub struct OwnerAccount {
    pub id: Uuid,
    pub password_hash: Option<String>,
}

pub struct Session {
    pub id: Uuid,
    pub blog: BlogId,
    pub expires_at: DateTime<Utc>,
}

pub fn session_expiry(now: DateTime<Utc>) -> DateTime<Utc> {
    now + SESSION_LIFETIME
}

pub fn should_extend(session: &Session, now: DateTime<Utc>) -> bool {
    session_expiry(now) - session.expires_at >= EXTEND_SESSION_AT_MOST_EVERY
}

pub fn password_setup_expiry(now: DateTime<Utc>) -> DateTime<Utc> {
    now + PASSWORD_SETUP_LIFETIME
}

pub fn new_secret() -> String {
    hex::encode(rand::random::<[u8; 32]>())
}

pub fn secret_hash(secret: &str) -> Vec<u8> {
    Sha256::digest(secret.as_bytes()).to_vec()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PasswordTooShort;

pub struct NewPassword(String);

impl NewPassword {
    pub fn parse(text: &str) -> Result<Self, PasswordTooShort> {
        let password = same_on_every_device(text);
        if password.chars().count() < MIN_PASSWORD_CHARACTERS {
            return Err(PasswordTooShort);
        }
        Ok(Self(password))
    }

    pub fn hash(&self) -> Result<String, argon2::password_hash::Error> {
        Argon2::default()
            .hash_password(self.0.as_bytes())
            .map(|h| h.to_string())
    }
}

fn same_on_every_device(password: &str) -> String {
    password.nfc().collect()
}

pub fn password_matches(password: &str, phc: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(phc) else {
        return false;
    };
    Argon2::default()
        .verify_password(same_on_every_device(password).as_bytes(), &parsed)
        .is_ok()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LoginBlocked;

const MAX_FAILURES: usize = 5;
const FAILURE_WINDOW: TimeDelta = TimeDelta::minutes(15);
const BLOCK_DURATION: TimeDelta = TimeDelta::minutes(15);

#[derive(Default)]
pub struct LoginAttempts {
    records: Mutex<HashMap<IpAddr, Record>>,
}

#[derive(Default)]
struct Record {
    failures: Vec<DateTime<Utc>>,
    in_flight: usize,
    blocked_until: Option<DateTime<Utc>>,
}

impl Record {
    fn prune(&mut self, now: DateTime<Utc>) {
        self.failures.retain(|&at| now - at < FAILURE_WINDOW);
        if self.blocked_until.is_some_and(|until| until <= now) {
            self.blocked_until = None;
        }
    }

    fn is_empty(&self) -> bool {
        self.failures.is_empty() && self.in_flight == 0 && self.blocked_until.is_none()
    }
}

pub struct Attempt<'a> {
    attempts: &'a LoginAttempts,
    ip: IpAddr,
}

impl LoginAttempts {
    pub fn begin(&self, ip: IpAddr, now: DateTime<Utc>) -> Result<Attempt<'_>, LoginBlocked> {
        let mut records = self.records.lock().unwrap();
        records.retain(|_, record| {
            record.prune(now);
            !record.is_empty()
        });
        let record = records.entry(ip).or_default();
        let worst_case_failures = record.failures.len() + record.in_flight;
        if record.blocked_until.is_some() || worst_case_failures >= MAX_FAILURES {
            return Err(LoginBlocked);
        }
        record.in_flight += 1;
        Ok(Attempt { attempts: self, ip })
    }
}

impl Attempt<'_> {
    pub fn failed(self, now: DateTime<Utc>) {
        let mut records = self.attempts.records.lock().unwrap();
        let record = records.entry(self.ip).or_default();
        record.failures.retain(|&at| now - at < FAILURE_WINDOW);
        record.failures.push(now);
        if record.failures.len() >= MAX_FAILURES {
            record.failures.clear();
            record.blocked_until = Some(now + BLOCK_DURATION);
        }
    }
}

impl Drop for Attempt<'_> {
    fn drop(&mut self) {
        let mut records = self.attempts.records.lock().unwrap();
        if let Some(record) = records.get_mut(&self.ip) {
            record.in_flight -= 1;
        }
    }
}
