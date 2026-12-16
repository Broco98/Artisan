use chrono::NaiveDate;

use crate::content::ir::{self, Block};

pub struct PostText<'a> {
    pub title: &'a str,
    pub body: &'a [Block],
}

impl PostText<'_> {
    fn characters(&self) -> usize {
        self.title.chars().count() + ir::characters(self.body)
    }
}

pub fn written_amount(
    published_before: Option<PostText<'_>>,
    published_now: PostText<'_>,
) -> usize {
    let before = published_before.map_or(0, |text| text.characters());
    before.abs_diff(published_now.characters())
}

pub struct WrittenDay {
    pub written_on: NaiveDate,
    pub amount: i64,
}
