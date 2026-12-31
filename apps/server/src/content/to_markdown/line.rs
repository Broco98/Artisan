use unicode_properties::{GeneralCategory, GeneralCategoryGroup, UnicodeGeneralCategory};

use crate::content::ir::Inline;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Place {
    Paragraph,
    Heading,
    PipedCell,
    TaggedCell,
    Caption,
}

pub fn write_line(text: &[Inline], place: Place) -> String {
    let mut line = Line {
        place,
        starts_inside: place == Place::Caption,
        inside_link: false,
        out: String::new(),
    };
    line.runs(&joined_runs(text), None);
    line.finish()
}

pub fn escaped_code_language(language: &str) -> String {
    let mut out = String::new();
    for (at, c) in language.char_indices() {
        match c {
            '`' => push_reference(&mut out, c),
            c if c.is_ascii_whitespace() || c.is_ascii_control() => push_reference(&mut out, c),
            '\\' => out.push_str("\\\\"),
            '&' if starts_reference(&language[at..]) => push_reference(&mut out, c),
            c => out.push(c),
        }
    }
    out
}

pub fn longest_backtick_run(text: &str) -> usize {
    text.split(|c| c != '`').map(str::len).max().unwrap_or(0)
}

fn joined_runs(text: &[Inline]) -> Vec<Inline> {
    let mut runs: Vec<Inline> = Vec::new();
    for inline in text.iter().filter(|inline| !inline.text.is_empty()) {
        match runs.last_mut() {
            Some(last) if last.marks == inline.marks && last.link == inline.link => {
                last.text.push_str(&inline.text);
            }
            _ => runs.push(inline.clone()),
        }
    }
    runs
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Style {
    Link,
    BoldItalic,
    Bold,
    Italic,
    Underline,
    Strikethrough,
}

impl Style {
    const WIDER_FIRST_THEN_IN_THIS_ORDER: [Self; 6] = [
        Self::Link,
        Self::BoldItalic,
        Self::Bold,
        Self::Italic,
        Self::Underline,
        Self::Strikethrough,
    ];

    fn is_on(self, run: &Inline) -> bool {
        match self {
            Self::Link => run.link.is_some(),
            Self::BoldItalic => run.marks.bold && run.marks.italic,
            Self::Bold => run.marks.bold,
            Self::Italic => run.marks.italic,
            Self::Underline => run.marks.underline,
            Self::Strikethrough => run.marks.strikethrough,
        }
    }

    fn removed_from(self, run: &Inline) -> Inline {
        let mut run = run.clone();
        match self {
            Self::Link => run.link = None,
            Self::BoldItalic => {
                run.marks.bold = false;
                run.marks.italic = false;
            }
            Self::Bold => run.marks.bold = false,
            Self::Italic => run.marks.italic = false,
            Self::Underline => run.marks.underline = false,
            Self::Strikethrough => run.marks.strikethrough = false,
        }
        run
    }

    fn runs_from_first(self, runs: &[Inline]) -> usize {
        runs.iter()
            .take_while(|run| self.is_on(run) && (self != Self::Link || run.link == runs[0].link))
            .count()
    }

    fn widest(runs: &[Inline]) -> Option<(Self, usize)> {
        let mut widest = None;
        for style in Self::WIDER_FIRST_THEN_IN_THIS_ORDER {
            let count = style.runs_from_first(runs);
            if count > widest.map_or(0, |(_, most)| most) {
                widest = Some((style, count));
            }
        }
        widest
    }
}

struct Line {
    place: Place,
    starts_inside: bool,
    inside_link: bool,
    out: String,
}

const MARKUP: char = '<';
const TILDE: char = '~';
const UNKNOWN: char = 'x';

impl Line {
    fn runs(&mut self, runs: &[Inline], after: Option<char>) {
        let mut rest = runs;
        while let Some(first) = rest.first() {
            let Some((style, count)) = Style::widest(rest) else {
                self.unstyled(first);
                rest = &rest[1..];
                continue;
            };
            let (styled, following) = rest.split_at(count);
            let after = following.first().map_or(after, first_written_char);
            self.styled(style, styled, after);
            rest = following;
        }
    }

    fn styled(&mut self, style: Style, runs: &[Inline], after: Option<char>) {
        let mut inner = Self {
            place: self.place,
            starts_inside: true,
            inside_link: self.inside_link || style == Style::Link,
            out: String::new(),
        };
        let without_style: Vec<Inline> = runs.iter().map(|run| style.removed_from(run)).collect();
        inner.runs(&without_style, Some(MARKUP));
        inner.keep_last_break();
        let inner = inner.out;
        match style {
            Style::Link => {
                let href = runs[0].link.as_deref().unwrap_or_default();
                self.link(&inner, href);
            }
            Style::BoldItalic => self.emphasized("***", &inner, ["<b><i>", "</i></b>"], after),
            Style::Bold => self.emphasized("**", &inner, ["<b>", "</b>"], after),
            Style::Italic => self.emphasized("*", &inner, ["<i>", "</i>"], after),
            Style::Strikethrough => self.emphasized("~~", &inner, ["<s>", "</s>"], after),
            Style::Underline => self.wrapped("<u>", &inner, "</u>"),
        }
    }

    fn wrapped(&mut self, open: &str, inner: &str, close: &str) {
        self.out.push_str(open);
        self.out.push_str(inner);
        self.out.push_str(close);
    }

    fn emphasized(&mut self, delimiter: &str, inner: &str, tags: [&str; 2], after: Option<char>) {
        let touches_delimiter = [self.last_char(), inner.chars().next(), inner.chars().last()]
            .into_iter()
            .flatten()
            .any(|c| delimiter.starts_with(c));
        let reads_as_emphasis = !touches_delimiter
            && is_flanking(self.last_char(), inner.chars().next())
            && is_flanking(after, inner.chars().last())
            && self.reads_as_emphasis_past_tildes(inner, after);
        if reads_as_emphasis {
            self.wrapped(delimiter, inner, delimiter);
        } else {
            self.wrapped(tags[0], inner, tags[1]);
        }
    }

    fn reads_as_emphasis_past_tildes(&self, inner: &str, after: Option<char>) -> bool {
        let before = self.char_before(self.out.trim_end_matches(TILDE).len());
        let after = after.map(|c| if c == TILDE { UNKNOWN } else { c });
        is_flanking(before, inner.trim_start_matches(TILDE).chars().next())
            && is_flanking(after, inner.trim_end_matches(TILDE).chars().last())
    }

    fn link(&mut self, inner: &str, href: &str) {
        if self.out.ends_with('!') {
            self.out.pop();
            self.out.push_str("\\!");
        }
        self.wrapped("[", inner, "](");
        for (at, c) in href.char_indices() {
            match c {
                c if c.is_ascii_whitespace() || c.is_ascii_control() => {
                    push_reference(&mut self.out, c);
                }
                '\\' | '(' | ')' | '<' | '>' | '`' => self.escaped(c),
                '&' if starts_reference(&href[at..]) => push_reference(&mut self.out, c),
                '|' if self.place == Place::PipedCell => self.pipe(),
                c => self.out.push(c),
            }
        }
        self.out.push(')');
    }

    fn unstyled(&mut self, run: &Inline) {
        if !run.marks.code {
            self.text(&run.text);
        } else if self.fits_code_span(&run.text) {
            self.code_span(&run.text);
        } else {
            self.out.push_str("<code>");
            self.text(&run.text);
            self.out.push_str("</code>");
        }
    }

    fn fits_code_span(&self, code: &str) -> bool {
        !code.contains(['\n', '\r'])
            && !(self.place == Place::PipedCell && code.contains("\\|"))
            && !(self.inside_link && code.contains("]:"))
    }

    fn code_span(&mut self, code: &str) {
        let fence = "`".repeat(longest_backtick_run(code) + 1);
        let loses_spaces =
            code.starts_with(' ') && code.ends_with(' ') && !code.trim_matches(' ').is_empty();
        let padded = loses_spaces || code.starts_with('`') || code.ends_with('`');
        let padding = if padded { " " } else { "" };
        let code = if self.place == Place::PipedCell {
            code.replace('|', "\\|")
        } else {
            code.to_owned()
        };
        self.wrapped(
            &format!("{fence}{padding}"),
            &code,
            &format!("{padding}{fence}"),
        );
    }

    fn text(&mut self, text: &str) {
        let mut before = None;
        let mut escape_at = None;
        for (at, c) in text.char_indices() {
            let rest = &text[at..];
            let next = rest.chars().nth(1);
            if self.is_at_line_start() {
                escape_at = block_marker(rest).map(|offset| at + offset);
            }
            match c {
                '\n' if self.place == Place::Paragraph => self.out.push_str("\\\n"),
                '\n' => self.out.push_str("<br>"),
                ' ' | '\t' if self.is_at_line_start() => push_reference(&mut self.out, c),
                '\r' | '\u{b}' | '\u{c}' | '\u{feff}' => push_reference(&mut self.out, c),
                '\\' | '`' | '*' | '~' | '[' | ']' | '<' => self.escaped(c),
                '_' if !(is_word(before) && is_word(next)) => self.escaped(c),
                '&' if starts_reference(rest) => self.escaped(c),
                '^' if self.starts_inside && self.out.is_empty() => self.escaped(c),
                '|' if self.place == Place::PipedCell => self.pipe(),
                c if escape_at == Some(at) => self.escaped(c),
                c => self.out.push(c),
            }
            before = Some(c);
        }
    }

    fn escaped(&mut self, c: char) {
        self.out.push('\\');
        self.out.push(c);
    }

    fn pipe(&mut self) {
        if self.out.ends_with('\\') {
            push_reference(&mut self.out, '|');
        } else {
            self.escaped('|');
        }
    }

    fn last_char(&self) -> Option<char> {
        self.char_before(self.out.len())
    }

    fn char_before(&self, end: usize) -> Option<char> {
        self.out[..end]
            .chars()
            .last()
            .or(self.starts_inside.then_some(MARKUP))
    }

    fn is_at_line_start(&self) -> bool {
        matches!(self.last_char(), None | Some('\n'))
    }

    fn finish(mut self) -> String {
        match self.place {
            Place::Caption => return self.out,
            Place::Heading => self.keep_last_hashes(),
            Place::Paragraph | Place::PipedCell | Place::TaggedCell => {}
        }
        self.keep_last_break();
        if let Some(c) = self.out.pop() {
            match c {
                ' ' | '\t' => push_reference(&mut self.out, c),
                c => self.out.push(c),
            }
        }
        self.out
    }

    fn keep_last_break(&mut self) {
        if self.out.ends_with("\\\n") {
            self.out.truncate(self.out.len() - 2);
            self.out.push_str("<br>");
        }
    }

    fn keep_last_hashes(&mut self) {
        let before = self.out.trim_end_matches('#');
        let reads_as_closing = before.is_empty() || before.ends_with([' ', '\t']);
        if before.len() < self.out.len() && reads_as_closing {
            self.out.insert(before.len(), '\\');
        }
    }
}

fn first_written_char(run: &Inline) -> Option<char> {
    match Style::widest(std::slice::from_ref(run)) {
        Some(_) if run.marks.strikethrough => Some(TILDE),
        Some(_) => Some(MARKUP),
        None if run.marks.code || run.text.starts_with('\n') => Some(MARKUP),
        None => run.text.chars().next(),
    }
}

fn push_reference(out: &mut String, c: char) {
    out.push_str(&format!("&#{};", u32::from(c)));
}

fn starts_reference(text: &str) -> bool {
    let Some(name) = text.strip_prefix('&') else {
        return false;
    };
    let after = name.trim_start_matches(|c: char| c.is_ascii_alphanumeric() || c == '#');
    after.len() < name.len() && after.starts_with(';')
}

fn block_marker(line: &str) -> Option<usize> {
    let is_gap = |c: Option<char>| c.is_none_or(|c| c.is_ascii_whitespace());
    let first = line.chars().next()?;
    let next = line.chars().nth(1);
    let marks_block = match first {
        '>' | '=' | '|' => true,
        '#' => is_gap(line.trim_start_matches('#').chars().next()),
        '+' => is_gap(next),
        '-' => is_gap(next) || matches!(next, Some('-' | '|' | ':')),
        ':' => next == Some('-'),
        _ => false,
    };
    if marks_block {
        return Some(0);
    }
    let after_digits = line.trim_start_matches(|c: char| c.is_ascii_digit());
    let digits = line.len() - after_digits.len();
    let mut after = after_digits.chars();
    let marks_item = digits > 0 && matches!(after.next(), Some('.' | ')')) && is_gap(after.next());
    marks_item.then_some(digits)
}

fn is_word(c: Option<char>) -> bool {
    c.is_some_and(char::is_alphanumeric)
}

fn is_flanking(outside: Option<char>, inside: Option<char>) -> bool {
    inside.is_some_and(|c| !c.is_whitespace() && !may_be_punctuation(c))
        || (inside.is_some_and(may_be_punctuation)
            && outside.is_none_or(|c| is_space(c) || is_surely_punctuation(c)))
}

fn is_space(c: char) -> bool {
    c.is_ascii_whitespace() || c.general_category() == GeneralCategory::SpaceSeparator
}

fn may_be_punctuation(c: char) -> bool {
    matches!(
        c.general_category_group(),
        GeneralCategoryGroup::Punctuation | GeneralCategoryGroup::Symbol
    )
}

fn is_surely_punctuation(c: char) -> bool {
    c.is_ascii_punctuation() || c.general_category_group() == GeneralCategoryGroup::Punctuation
}
