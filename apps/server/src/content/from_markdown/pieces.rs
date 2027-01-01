use std::{collections::VecDeque, ops::Range};

use pulldown_cmark::{DefaultBrokenLinkCallback, Event, OffsetIter, Options, Parser, Tag, TagEnd};

use super::{
    error::{MarkdownError, MarkdownRefusal},
    tags::{TagLine, tag_line},
};

const MOST_MISSING_CELLS: usize = 100_000;

pub enum Piece<'a> {
    Event(Event<'a>),
    Tag(TagLine),
}

pub struct Pieces<'a> {
    source: &'a str,
    line_starts: Vec<usize>,
    events: OffsetIter<'a, DefaultBrokenLinkCallback>,
    waiting: VecDeque<(Piece<'a>, Range<usize>)>,
}

impl<'a> Pieces<'a> {
    pub fn of(source: &'a str) -> Result<Self, MarkdownError> {
        if let Some(line) = too_many_missing_cells(source) {
            return Err(MarkdownError {
                line,
                reason: MarkdownRefusal::TooManyMissingCells,
            });
        }
        let options = Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH;
        let pieces = Self {
            source,
            line_starts: std::iter::once(0)
                .chain(source.match_indices('\n').map(|(at, _)| at + 1))
                .collect(),
            events: Parser::new_ext(source, options).into_offset_iter(),
            waiting: VecDeque::new(),
        };
        if let Some(at) = source.find('\0') {
            return Err(pieces.refuse(at, MarkdownRefusal::NullCharacter));
        }
        let first_definition = pieces
            .events
            .reference_definitions()
            .iter()
            .map(|(_, definition)| definition.span.start)
            .min();
        match first_definition {
            Some(at) => Err(pieces.refuse(at, MarkdownRefusal::LinkDefinition)),
            None => Ok(pieces),
        }
    }

    pub fn line_of(&self, at: usize) -> usize {
        self.line_starts.partition_point(|&start| start <= at)
    }

    pub fn refuse(&self, at: usize, reason: MarkdownRefusal) -> MarkdownError {
        MarkdownError {
            line: self.line_of(at),
            reason,
        }
    }

    pub fn source(&self, range: Range<usize>) -> &'a str {
        self.source.get(range).unwrap_or_default()
    }

    pub fn peek(&mut self) -> Result<Option<&(Piece<'a>, Range<usize>)>, MarkdownError> {
        while self.waiting.is_empty() {
            match self.events.next() {
                None => return Ok(None),
                Some((Event::Start(Tag::HtmlBlock), range)) => self.read_tag_lines(range.start)?,
                Some((event, range)) => self.waiting.push_back((Piece::Event(event), range)),
            }
        }
        Ok(self.waiting.front())
    }

    pub fn next(&mut self) -> Result<Option<(Piece<'a>, Range<usize>)>, MarkdownError> {
        self.peek()?;
        Ok(self.waiting.pop_front())
    }

    fn read_tag_lines(&mut self, start: usize) -> Result<(), MarkdownError> {
        let mut html = String::new();
        for (event, _) in self.events.by_ref() {
            match event {
                Event::Html(text) | Event::Text(text) => html.push_str(&text),
                Event::End(TagEnd::HtmlBlock) => break,
                _ => {}
            }
        }
        let first_line = self.line_of(start);
        for (offset, line) in html.lines().enumerate() {
            if line.trim().is_empty() {
                continue;
            }
            let at = self
                .line_starts
                .get(first_line - 1 + offset)
                .copied()
                .unwrap_or(start);
            let tag = tag_line(line).map_err(|reason| self.refuse(at, reason))?;
            self.waiting.push_back((Piece::Tag(tag), at..at));
        }
        Ok(())
    }
}

fn too_many_missing_cells(source: &str) -> Option<usize> {
    let lines: Vec<&str> = source.split('\n').collect();
    let mut missing = 0;
    let mut first_line = 1;
    for run in lines.split(|line| line.bytes().all(|b| matches!(b, b' ' | b'\t'))) {
        let widest = run
            .iter()
            .filter(|line| may_separate_table(line))
            .map(|line| bars(line))
            .max();
        if let Some(widest) = widest {
            missing += run
                .iter()
                .map(|line| widest.saturating_sub(bars(line)))
                .sum::<usize>();
        }
        if missing > MOST_MISSING_CELLS {
            return Some(first_line);
        }
        first_line += run.len() + 1;
    }
    None
}

fn may_separate_table(line: &str) -> bool {
    line.contains('|')
        && line.contains('-')
        && line.bytes().all(|b| {
            b.is_ascii_digit()
                || b.is_ascii_whitespace()
                || matches!(
                    b,
                    b'|' | b'-' | b':' | b'>' | b'*' | b'+' | b'.' | b')' | 0x0b
                )
        })
}

fn bars(line: &str) -> usize {
    line.bytes().filter(|&b| b == b'|').count()
}
