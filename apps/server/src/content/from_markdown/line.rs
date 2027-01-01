use pulldown_cmark::{CowStr, Event, LinkType, Tag, TagEnd};

use super::{
    error::{MarkdownError, MarkdownRefusal, quoted},
    pieces::{Piece, Pieces},
    tags::{TagInText, TextTag, tag_in_text},
};
use crate::{
    content::ir::{Inline, Marks, is_allowed_link},
    image_file::ImageFile,
};

pub enum Line {
    Text(Vec<Inline>),
    Image(CaptionedImage),
}

pub struct CaptionedImage {
    pub file: ImageFile,
    pub caption: String,
    pub at: usize,
}

pub fn is_inline(event: &Event<'_>) -> bool {
    match event {
        Event::Text(_)
        | Event::Code(_)
        | Event::InlineHtml(_)
        | Event::SoftBreak
        | Event::HardBreak
        | Event::Start(
            Tag::Emphasis | Tag::Strong | Tag::Strikethrough | Tag::Link { .. } | Tag::Image { .. },
        )
        | Event::End(
            TagEnd::Emphasis
            | TagEnd::Strong
            | TagEnd::Strikethrough
            | TagEnd::Link
            | TagEnd::Image,
        ) => true,
        Event::Start(_)
        | Event::End(_)
        | Event::InlineMath(_)
        | Event::DisplayMath(_)
        | Event::Html(_)
        | Event::FootnoteReference(_)
        | Event::Rule
        | Event::TaskListMarker(_) => false,
    }
}

pub fn read_line(
    pieces: &mut Pieces<'_>,
    link_bytes_left: &mut usize,
) -> Result<Line, MarkdownError> {
    let mut line = TextLine::default();
    while let Some((event, at)) = next_inline(pieces)? {
        if let Event::Start(Tag::Image {
            dest_url, title, ..
        }) = event
        {
            let image = image(pieces, &dest_url, &title, at)?;
            let alone = line.is_untouched() && next_inline(pieces)?.is_none();
            return if alone {
                Ok(Line::Image(image))
            } else {
                Err(pieces.refuse(at, MarkdownRefusal::ImageNotAlone))
            };
        }
        line.add(event, at)
            .map_err(|(at, reason)| pieces.refuse(at, reason))?;
    }
    line.finish(link_bytes_left)
        .map(Line::Text)
        .map_err(|(at, reason)| pieces.refuse(at, reason))
}

fn next_inline<'a>(pieces: &mut Pieces<'a>) -> Result<Option<(Event<'a>, usize)>, MarkdownError> {
    match pieces.peek()? {
        Some((Piece::Event(event), _)) if is_inline(event) => {}
        _ => return Ok(None),
    }
    Ok(match pieces.next()? {
        Some((Piece::Event(event), range)) => Some((event, range.start)),
        _ => None,
    })
}

fn image(
    pieces: &mut Pieces<'_>,
    address: &str,
    title: &str,
    at: usize,
) -> Result<CaptionedImage, MarkdownError> {
    if !title.is_empty() {
        return Err(pieces.refuse(at, MarkdownRefusal::LinkTitle));
    }
    let file = ImageFile::from_url(address)
        .ok_or_else(|| pieces.refuse(at, MarkdownRefusal::ImageAddress(quoted(address))))?;
    let mut caption = String::new();
    while let Some((event, at)) = next_inline(pieces)? {
        match event {
            Event::End(TagEnd::Image) => break,
            Event::Text(text) => caption.push_str(&text),
            Event::SoftBreak => caption.push(' '),
            Event::HardBreak => caption.push('\n'),
            Event::InlineHtml(html) => match tag_in_text(&html) {
                Ok(TagInText::LineBreak) => caption.push('\n'),
                Ok(_) => return Err(pieces.refuse(at, MarkdownRefusal::FormattedCaption)),
                Err(reason) => return Err(pieces.refuse(at, reason)),
            },
            _ => return Err(pieces.refuse(at, MarkdownRefusal::FormattedCaption)),
        }
    }
    Ok(CaptionedImage { file, caption, at })
}

type Refused = (usize, MarkdownRefusal);

#[derive(Clone, Copy, Default, PartialEq, Eq)]
struct Style {
    marks: Marks,
    link: Option<usize>,
}

struct Run {
    text: String,
    style: Style,
}

struct Opened {
    tag: Option<TextTag>,
    at: usize,
    style_before: Style,
    runs_before: usize,
}

#[derive(Default)]
struct TextLine {
    runs: Vec<Run>,
    links: Vec<(usize, String)>,
    opened: Vec<Opened>,
    style: Style,
}

impl TextLine {
    fn is_untouched(&self) -> bool {
        self.runs.is_empty() && self.opened.is_empty()
    }

    fn add(&mut self, event: Event<'_>, at: usize) -> Result<(), Refused> {
        match event {
            Event::Text(text) => self.write(&text, self.style),
            Event::Code(code) => {
                let mut style = self.style;
                style.marks.code = true;
                self.write(&code, style);
            }
            Event::SoftBreak => self.write(" ", self.style),
            Event::HardBreak => self.write("\n", self.style),
            Event::InlineHtml(html) => self.tag(&html, at)?,
            Event::Start(tag) => self.open_event(tag, at)?,
            Event::End(end) => self.close_event(end)?,
            _ => return Err((at, MarkdownRefusal::Unreadable)),
        }
        Ok(())
    }

    fn write(&mut self, text: &str, style: Style) {
        if text.is_empty() {
            return;
        }
        match self.runs.last_mut() {
            Some(last) if last.style == style => last.text.push_str(text),
            _ => self.runs.push(Run {
                text: text.to_owned(),
                style,
            }),
        }
    }

    fn open(&mut self, tag: Option<TextTag>, at: usize) {
        self.opened.push(Opened {
            tag,
            at,
            style_before: self.style,
            runs_before: self.runs.len(),
        });
    }

    fn tag(&mut self, html: &str, at: usize) -> Result<(), Refused> {
        match tag_in_text(html).map_err(|reason| (at, reason))? {
            TagInText::LineBreak => self.write("\n", self.style),
            TagInText::Open(tag) => {
                self.open(Some(tag), at);
                let marks = &mut self.style.marks;
                match tag {
                    TextTag::Bold => marks.bold = true,
                    TextTag::Italic => marks.italic = true,
                    TextTag::Strikethrough => marks.strikethrough = true,
                    TextTag::Underline => marks.underline = true,
                    TextTag::Code => marks.code = true,
                }
            }
            TagInText::Close(tag) => match self.opened.pop() {
                Some(opened) if opened.tag == Some(tag) => self.style = opened.style_before,
                _ => return Err((at, MarkdownRefusal::UnopenedTag(tag.name()))),
            },
        }
        Ok(())
    }

    fn open_event(&mut self, tag: Tag<'_>, at: usize) -> Result<(), Refused> {
        self.open(None, at);
        match tag {
            Tag::Strong => self.style.marks.bold = true,
            Tag::Emphasis => self.style.marks.italic = true,
            Tag::Strikethrough => self.style.marks.strikethrough = true,
            Tag::Link {
                link_type,
                dest_url,
                title,
                ..
            } => {
                if !title.is_empty() {
                    return Err((at, MarkdownRefusal::LinkTitle));
                }
                let href = link_address(link_type, dest_url);
                if !is_allowed_link(&href) {
                    return Err((at, MarkdownRefusal::Link(quoted(&href))));
                }
                self.style.link = Some(self.links.len());
                self.links.push((at, href));
            }
            _ => return Err((at, MarkdownRefusal::Unreadable)),
        }
        Ok(())
    }

    fn close_event(&mut self, end: TagEnd) -> Result<(), Refused> {
        let Some(opened) = self.opened.pop() else {
            return Ok(());
        };
        if let Some(tag) = opened.tag {
            return Err((opened.at, MarkdownRefusal::UnclosedTag(tag.name())));
        }
        if end == TagEnd::Link && self.runs.len() == opened.runs_before {
            return Err((opened.at, MarkdownRefusal::EmptyLink));
        }
        self.style = opened.style_before;
        Ok(())
    }

    fn finish(self, link_bytes_left: &mut usize) -> Result<Vec<Inline>, Refused> {
        let unclosed = self
            .opened
            .iter()
            .find_map(|opened| opened.tag.map(|tag| (opened.at, tag)));
        if let Some((at, tag)) = unclosed {
            return Err((at, MarkdownRefusal::UnclosedTag(tag.name())));
        }
        self.runs
            .into_iter()
            .map(|run| {
                let link = run.style.link.map(|index| &self.links[index]);
                if let Some((at, href)) = link {
                    *link_bytes_left = link_bytes_left
                        .checked_sub(href.len())
                        .ok_or((*at, MarkdownRefusal::LinksTooLong))?;
                }
                Ok(Inline {
                    text: run.text,
                    marks: run.style.marks,
                    link: link.map(|(_, href)| href.clone()),
                })
            })
            .collect()
    }
}

fn link_address(link_type: LinkType, address: CowStr<'_>) -> String {
    match link_type {
        LinkType::Email => format!("mailto:{address}"),
        _ => address.into_string(),
    }
}
