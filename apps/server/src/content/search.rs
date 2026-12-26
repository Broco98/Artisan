use super::document::SUMMARY_CHARS;

pub const MAX_SEARCH_CHARS: usize = 100;
const CHARS_BEFORE_MATCH: usize = 24;

pub struct SearchWords(Vec<String>);

impl SearchWords {
    pub fn new(typed: &str) -> Option<Self> {
        let kept: String = typed
            .trim()
            .chars()
            .map(|c| if c.is_control() { ' ' } else { c })
            .take(MAX_SEARCH_CHARS)
            .collect();
        let words: Vec<String> = kept.split_whitespace().map(str::to_owned).collect();
        (!words.is_empty()).then_some(Self(words))
    }

    pub fn as_slice(&self) -> &[String] {
        &self.0
    }

    pub fn text(&self) -> String {
        self.0.join(" ")
    }

    pub fn text_around_first_match(&self, text: &str) -> Option<String> {
        let first = self.first_match(text)?;
        let skipped = first.saturating_sub(CHARS_BEFORE_MATCH);
        let around = text.chars().skip(skipped).take(SUMMARY_CHARS);
        let cut = (skipped > 0).then_some('…');
        Some(cut.into_iter().chain(around).collect())
    }

    fn first_match(&self, text: &str) -> Option<usize> {
        let lowered = text.to_lowercase();
        let at = self
            .0
            .iter()
            .filter_map(|word| lowered.find(&word.to_lowercase()))
            .min()?;
        let lowered_chars_before = lowered[..at].chars().count();
        text.chars()
            .enumerate()
            .flat_map(|(index, c)| c.to_lowercase().map(move |_| index))
            .nth(lowered_chars_before)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn 둘레(typed: &str, text: &str) -> Option<String> {
        SearchWords::new(typed)
            .unwrap()
            .text_around_first_match(text)
    }

    #[test]
    fn 맞은_곳이_앞쪽이면_처음부터_보인다() {
        assert_eq!(둘레("백업", "밤마다 백업한다").unwrap(), "밤마다 백업한다");
    }

    #[test]
    fn 맞은_곳이_뒤쪽이면_앞을_줄이고_가장_먼저_나온_낱말부터_보인다() {
        let text = format!("{}세션과 백업", "가".repeat(100));
        assert_eq!(
            둘레("백업 세션", &text).unwrap(),
            format!("…{}세션과 백업", "가".repeat(CHARS_BEFORE_MATCH))
        );
    }

    #[test]
    fn 소문자로_바꾸면_길어지는_글자가_앞에_있어도_자리가_맞는다() {
        let text = format!("{}Rust", "İ".repeat(100));
        assert_eq!(
            둘레("rust", &text).unwrap(),
            format!("…{}Rust", "İ".repeat(CHARS_BEFORE_MATCH))
        );
    }

    #[test]
    fn 본문에_없는_낱말이면_둘레도_없다() {
        assert_eq!(둘레("제목", "본문"), None);
    }
}
