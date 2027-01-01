#[derive(Default)]
pub struct Writer {
    out: String,
    before_each_line: String,
    line_is_untouched: bool,
}

impl Writer {
    pub fn push(&mut self, text: &str) {
        for (i, line) in text.split('\n').enumerate() {
            if i > 0 {
                self.end_line();
            }
            if !line.is_empty() {
                self.start_line();
                self.out.push_str(line);
            }
        }
    }

    fn end_line(&mut self) {
        if self.line_is_untouched {
            self.out.push_str(self.before_each_line.trim_end());
        }
        self.out.push('\n');
        self.line_is_untouched = true;
    }

    fn start_line(&mut self) {
        if self.line_is_untouched {
            self.out.push_str(&self.before_each_line);
            self.line_is_untouched = false;
        }
    }

    pub fn indented(&mut self, before_each_line: &str, write: impl FnOnce(&mut Self)) {
        let outside = self.before_each_line.len();
        self.before_each_line.push_str(before_each_line);
        write(self);
        self.before_each_line.truncate(outside);
    }

    pub fn len(&self) -> usize {
        self.out.len()
    }

    pub fn finish(self) -> String {
        self.out
    }
}
