const LONGEST_QUOTE: usize = 80;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("본문 {line}번째 줄: {reason}")]
pub struct MarkdownError {
    pub line: usize,
    pub reason: MarkdownRefusal,
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MarkdownRefusal {
    #[error("모르는 태그다: {0}. 글자로 적으려면 `<` 앞에 `\\`를 붙인다")]
    UnknownTag(String),
    #[error("태그에 둘 수 없는 속성이다: {0}")]
    UnknownAttribute(String),
    #[error("닫히지 않은 태그다: <{0}>")]
    UnclosedTag(&'static str),
    #[error("짝이 맞지 않는 닫는 태그다: </{0}>")]
    UnopenedTag(&'static str),
    #[error("블록을 감싸는 태그는 줄에 혼자 두고 앞뒤 줄을 비운다: {0}")]
    BlockTagNotAlone(String),
    #[error("글자 서식 태그는 글자와 같은 줄에 둔다: {0}")]
    TextTagAlone(String),
    #[error("<{parent}> 안에는 {children}만 둔다")]
    OnlyInside {
        parent: &'static str,
        children: String,
    },
    #[error("<{0}>를 둘 수 없는 자리다")]
    MisplacedTag(&'static str),
    #[error("<nested> 바로 앞에는 문단이 있어야 한다")]
    NestedWithoutParagraph,
    #[error("{0}의 첫머리는 문단이어야 한다. 비워 두려면 <empty />를 먼저 적는다")]
    FirstLine(&'static str),
    #[error("표 칸에는 문단만 둔다")]
    CellContent,
    #[error("칸을 합친 표는 둘 수 없다")]
    MergedCells,
    #[error("표에는 정렬을 둘 수 없다. 구분 줄은 `---`로 적는다")]
    ColumnAlignment,
    #[error("표의 머리보다 칸이 많다")]
    TooManyCells,
    #[error("여기부터 이어진 표에 빈 칸이 너무 많다")]
    TooManyMissingCells,
    #[error("<ol>의 start는 정수다")]
    ListStart,
    #[error("제목은 `#`, `##`, `###` 세 단계까지다")]
    HeadingLevel,
    #[error("링크는 http, https, mailto만 된다: {0}")]
    Link(String),
    #[error("글자가 없는 링크다")]
    EmptyLink,
    #[error("서식이 많은 링크의 주소가 너무 길다")]
    LinksTooLong,
    #[error("링크와 그림에는 제목을 둘 수 없다")]
    LinkTitle,
    #[error("링크 정의는 읽지 않는다. 링크는 `[글자](주소)`로 적는다")]
    LinkDefinition,
    #[error("이 블로그에 올린 그림의 주소가 아니다: {0}")]
    ImageAddress(String),
    #[error("그림은 문단에 혼자 둔다")]
    ImageNotAlone,
    #[error("그림의 캡션에는 서식을 둘 수 없다")]
    FormattedCaption,
    #[error("블록이 너무 깊이 겹쳤다")]
    TooDeep,
    #[error("여기부터는 글 한 편에 담을 수 있는 크기를 넘는다")]
    TooLarge,
    #[error("항목이 없는 목록이다")]
    EmptyList,
    #[error("줄이나 칸이나 문단이 없는 표다. 빈 칸에는 <empty />를 적는다")]
    EmptyTable,
    #[error("저장할 수 없는 글자(U+0000)가 있다")]
    NullCharacter,
    #[error("읽을 수 없는 Markdown이다")]
    Unreadable,
}

pub fn quoted(text: &str) -> String {
    let mut quoted: String = text.chars().take(LONGEST_QUOTE).collect();
    if quoted.len() < text.len() {
        quoted.push('…');
    }
    quoted
}
