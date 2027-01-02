use axum::{
    Extension, Router,
    extract::{DefaultBodyLimit, RawQuery, State},
    http::StatusCode,
    routing::get,
};
use chrono::{DateTime, Utc};
use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    domain::{
        self, Drawer, FileBody, FilePath, FileRefusal, MAX_BODY_BYTES, PathPrefix, SearchText,
    },
    usecases::{self, DrawerError},
};
use crate::{
    AppState,
    error::ApiError,
    web::{Json, Owner, Path, Query},
};

const MOST_BYTES_PER_JSON_ESCAPED_BYTE: usize = 6;
const REST_OF_REQUEST_BYTES: usize = 64 * 1024;
const MAX_REQUEST_BYTES: usize =
    MAX_BODY_BYTES * MOST_BYTES_PER_JSON_ESCAPED_BYTE + REST_OF_REQUEST_BYTES;

const MOVE: &str = "/move";

pub fn router() -> Router<AppState> {
    drawer_router("/memory", Drawer::Memory)
}

fn drawer_router(address: &str, drawer: Drawer) -> Router<AppState> {
    Router::new()
        .route(address, get(list))
        .route(
            &format!("{address}/{{*path}}"),
            get(read).put(save).post(move_to),
        )
        .route(&format!("/search{address}"), get(search))
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BYTES))
        .layer(Extension(drawer))
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct DrawerFile {
    pub path: String,
    pub body: String,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<domain::DrawerFile> for DrawerFile {
    fn from(file: domain::DrawerFile) -> Self {
        Self {
            path: file.path,
            body: file.body,
            version: file.version,
            created_at: file.created_at,
            updated_at: file.updated_at,
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct DrawerFileSummary {
    pub path: String,
    pub size: i32,
    pub version: i64,
    pub updated_at: DateTime<Utc>,
}

impl From<domain::DrawerFileSummary> for DrawerFileSummary {
    fn from(file: domain::DrawerFileSummary) -> Self {
        Self {
            path: file.path,
            size: file.size,
            version: file.version,
            updated_at: file.updated_at,
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct DrawerFileList {
    pub files: Vec<DrawerFileSummary>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct DrawerSearchResult {
    pub files: Vec<DrawerFileMatch>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct DrawerFileMatch {
    pub path: String,
    pub version: i64,
    pub updated_at: DateTime<Utc>,
    pub matched_line_count: usize,
    pub matched_lines: Vec<MatchedLine>,
}

impl From<domain::FileMatch> for DrawerFileMatch {
    fn from(found: domain::FileMatch) -> Self {
        Self {
            path: found.path,
            version: found.version,
            updated_at: found.updated_at,
            matched_line_count: found.matched_line_count,
            matched_lines: found
                .matched_lines
                .into_iter()
                .map(MatchedLine::from)
                .collect(),
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct MatchedLine {
    pub number: usize,
    pub text: String,
    pub cut: bool,
}

impl From<domain::MatchedLine> for MatchedLine {
    fn from(line: domain::MatchedLine) -> Self {
        Self {
            number: line.number,
            text: line.text,
            cut: line.cut,
        }
    }
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct SaveDrawerFileRequest {
    pub body: String,
    #[ts(optional = nullable)]
    pub version: Option<i64>,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct MoveDrawerFileRequest {
    pub path: String,
    pub version: i64,
}

fn refused(refusal: FileRefusal) -> ApiError {
    ApiError::validation(match refusal {
        FileRefusal::EmptySegment => {
            "경로의 마디는 비어 있을 수 없고 경로의 앞뒤에 /를 두지 않는다"
        }
        FileRefusal::DotSegment => "경로의 마디는 .이나 ..일 수 없다",
        FileRefusal::SpaceAroundSegment => "경로의 마디는 빈칸으로 시작하거나 끝날 수 없다",
        FileRefusal::ControlCharacterInPath => "경로에 제어 문자를 쓸 수 없다",
        FileRefusal::PathTooLong => "경로는 255자까지다",
        FileRefusal::PathTaken => "그 경로가 이미 있다",
        FileRefusal::BodyTooLong => "본문은 1MiB까지다",
        FileRefusal::NulInBody => "본문에 널 글자(U+0000)를 쓸 수 없다",
        FileRefusal::BlankSearchText => "찾을 글자는 비었거나 빈칸뿐일 수 없다",
        FileRefusal::SearchTextTooLong => "찾을 글자는 255자까지다",
        FileRefusal::LineBreakInSearchText => "찾을 글자에 줄바꿈을 쓸 수 없다",
        FileRefusal::NulInSearchText => "찾을 글자에 널 글자(U+0000)를 쓸 수 없다",
    })
}

fn api_error(e: DrawerError) -> ApiError {
    match e {
        DrawerError::NotFound => ApiError::not_found(),
        DrawerError::Conflict(current) => ApiError::version_conflict(DrawerFile::from(*current)),
        DrawerError::Refused(refusal) => refused(refusal),
        DrawerError::SearchStopped(_) | DrawerError::Storage(_) => ApiError::internal(e),
    }
}

type PathInAddress = Result<Path<String>, ApiError>;

fn decoded(path: PathInAddress) -> Result<String, ApiError> {
    path.map(|Path(path)| path)
        .map_err(|_| ApiError::validation("경로가 UTF-8 글자가 아니다"))
}

fn file_path(raw: &str) -> Result<FilePath, ApiError> {
    FilePath::parse(raw).map_err(refused)
}

#[derive(Debug, Deserialize)]
struct ListParams {
    #[serde(default)]
    prefix: String,
}

async fn list(
    State(state): State<AppState>,
    Extension(drawer): Extension<Drawer>,
    owner: Owner,
    Query(params): Query<ListParams>,
) -> Result<Json<DrawerFileList>, ApiError> {
    let prefix = PathPrefix::parse(&params.prefix).map_err(refused)?;
    let files = usecases::list(&state.pool, owner.blog, drawer, &prefix)
        .await
        .map_err(api_error)?;
    Ok(Json(DrawerFileList {
        files: files.into_iter().map(DrawerFileSummary::from).collect(),
    }))
}

#[derive(Debug, Deserialize)]
struct SearchParams {
    q: String,
    #[serde(default)]
    prefix: String,
}

fn refuse_broken_utf8(RawQuery(query): RawQuery) -> Result<(), ApiError> {
    percent_decode_str(&query.unwrap_or_default())
        .decode_utf8()
        .map(|_| ())
        .map_err(|_| ApiError::validation("찾을 글자나 경로 머리가 UTF-8 글자가 아니다"))
}

async fn search(
    State(state): State<AppState>,
    Extension(drawer): Extension<Drawer>,
    owner: Owner,
    typed: RawQuery,
    Query(params): Query<SearchParams>,
) -> Result<Json<DrawerSearchResult>, ApiError> {
    refuse_broken_utf8(typed)?;
    let text = SearchText::parse(&params.q).map_err(refused)?;
    let prefix = PathPrefix::parse(&params.prefix).map_err(refused)?;
    let found = usecases::search(&state.pool, owner.blog, drawer, text, &prefix)
        .await
        .map_err(api_error)?;
    Ok(Json(DrawerSearchResult {
        files: found.into_iter().map(DrawerFileMatch::from).collect(),
    }))
}

async fn read(
    State(state): State<AppState>,
    Extension(drawer): Extension<Drawer>,
    owner: Owner,
    path: PathInAddress,
) -> Result<Json<DrawerFile>, ApiError> {
    let path = file_path(&decoded(path)?)?;
    let file = usecases::get(&state.pool, owner.blog, drawer, &path)
        .await
        .map_err(api_error)?;
    Ok(Json(file.into()))
}

async fn save(
    State(state): State<AppState>,
    Extension(drawer): Extension<Drawer>,
    owner: Owner,
    path: PathInAddress,
    Json(req): Json<SaveDrawerFileRequest>,
) -> Result<(StatusCode, Json<DrawerFile>), ApiError> {
    let path = file_path(&decoded(path)?)?;
    let body = FileBody::check(req.body).map_err(refused)?;
    let (pool, clock, blog) = (&state.pool, state.clock.as_ref(), owner.blog);
    let (status, file) = match req.version {
        None => (
            StatusCode::CREATED,
            usecases::create(pool, clock, blog, drawer, &path, &body).await,
        ),
        Some(seen) => (
            StatusCode::OK,
            usecases::update(pool, clock, blog, drawer, &path, seen, &body).await,
        ),
    };
    Ok((status, Json(file.map_err(api_error)?.into())))
}

async fn move_to(
    State(state): State<AppState>,
    Extension(drawer): Extension<Drawer>,
    owner: Owner,
    path: PathInAddress,
    Json(req): Json<MoveDrawerFileRequest>,
) -> Result<Json<DrawerFile>, ApiError> {
    let address = decoded(path)?;
    let path = file_path(address.strip_suffix(MOVE).ok_or_else(ApiError::not_found)?)?;
    let to = file_path(&req.path)?;
    let file = usecases::move_to(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        drawer,
        &path,
        req.version,
        &to,
    )
    .await
    .map_err(api_error)?;
    Ok(Json(file.into()))
}
