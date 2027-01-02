use askama::Template;
use axum::{
    Router,
    extract::{
        Path, Query, RawQuery, Request, State,
        rejection::{PathRejection, QueryRejection},
    },
    http::{StatusCode, header},
    middleware::Next,
    response::{Html, IntoResponse, Redirect, Response},
    routing::{get, post as post_method},
};
use percent_encoding::{CONTROLS, utf8_percent_encode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;
use url::form_urlencoded;
use uuid::Uuid;

mod fonts;
mod templates;

use super::{
    domain::{self, Draft, Order, PageRange, PostCardPage, PublishedSummary, ReaderCategory},
    usecases::{self, PostDetail, ReadingError},
};
use crate::{
    AppState,
    blog::{self, BlogProfile},
    blog_id::BlogId,
    content::{MAX_SEARCH_CHARS, SearchWords},
    error::{ApiError, ErrorCode},
    image_file::ImageFile,
    posts,
    web::{self, Json, Owner, RequestBlog},
};
use templates::{
    CategoryChoice, CategoryLink, CategoryNavItem, Contents, DateText, Feed, FeedPost, Frame,
    LinkPreview, ListLink, NotFoundPage, OtherPosts, PostItem, PostLink, PostListPage,
    PostListView, PostPage, ProfilePage, ProfileSections, ProfileSectionsPage, RecentPost,
    SearchBox, ServerErrorPage, Sitemap, SitemapPage, WritingRecordView,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(home))
        .route("/about", get(profile))
        .route("/posts", get(old_list_address))
        .route("/posts/{number}", get(post))
        .route("/categories/{number}", get(category))
        .route("/rss.xml", get(feed))
        .route("/sitemap.xml", get(sitemap))
        .route("/robots.txt", get(robots))
        .route("/assets/public.css", get(stylesheet))
        .route("/assets/public.js", get(script))
        .route("/fonts/{*path}", get(font))
        .route("/covers/{name}", get(cover))
}

pub fn owner_router() -> Router<AppState> {
    Router::new()
        .route("/posts/{id}/preview", post_method(preview))
        .route("/blog/profile", get(profile_preview))
}

const CACHE_FOR_A_YEAR: &str = "public, max-age=31536000, immutable";

fn cached_for_a_year(content_type: &'static str, body: impl IntoResponse) -> Response {
    (
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, CACHE_FOR_A_YEAR),
        ],
        body,
    )
        .into_response()
}

async fn stylesheet() -> Response {
    cached_for_a_year("text/css; charset=utf-8", templates::PUBLIC_CSS)
}

async fn script() -> Response {
    cached_for_a_year("text/javascript; charset=utf-8", templates::PUBLIC_JS)
}

async fn font(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    path: Result<Path<String>, PathRejection>,
) -> Response {
    match path.ok().and_then(|Path(path)| fonts::find(&path)) {
        Some(file) => cached_for_a_year(file.content_type, file.bytes),
        None => not_found_page(&state, blog).await,
    }
}

enum PageError {
    NotFound,
    Internal,
}

impl From<ApiError> for PageError {
    fn from(e: ApiError) -> Self {
        match e.code {
            ErrorCode::NotFound => PageError::NotFound,
            _ => PageError::Internal,
        }
    }
}

impl From<sqlx::Error> for PageError {
    fn from(e: sqlx::Error) -> Self {
        ApiError::internal(e).into()
    }
}

impl From<ReadingError> for PageError {
    fn from(e: ReadingError) -> Self {
        ApiError::internal(e).into()
    }
}

impl From<askama::Error> for PageError {
    fn from(e: askama::Error) -> Self {
        ApiError::internal(format!("템플릿: {e}")).into()
    }
}

async fn respond(state: &AppState, blog: BlogId, page: Result<String, PageError>) -> Response {
    match page {
        Ok(html) => Html(html).into_response(),
        Err(PageError::NotFound) => not_found_page(state, blog).await,
        Err(PageError::Internal) => server_error_page(),
    }
}

#[derive(Deserialize)]
struct ListQuery {
    page: Option<String>,
    loaded: Option<String>,
    sort: Option<String>,
    view: Option<String>,
    q: Option<String>,
}

struct ListParams {
    page: u32,
    loaded: Option<u32>,
    order: Order,
    as_cards: bool,
    search: Option<SearchWords>,
}

fn list_params(query: Result<Query<ListQuery>, QueryRejection>) -> Option<ListParams> {
    let query = query.ok()?.0;
    let page = match query.page {
        None => 1,
        Some(raw) => positive_number(&raw).and_then(|n| u32::try_from(n).ok())?,
    };
    let loaded = query
        .loaded
        .and_then(|raw| positive_number(&raw))
        .and_then(|n| u32::try_from(n).ok());
    Some(ListParams {
        page,
        loaded,
        order: if query.sort.as_deref() == Some("old") {
            Order::Oldest
        } else {
            Order::Newest
        },
        as_cards: query.view.as_deref() == Some("card"),
        search: query.q.as_deref().and_then(SearchWords::new),
    })
}

fn list_href(base: &str, search: Option<&str>, page: u32, order: Order, as_cards: bool) -> String {
    let mut query = form_urlencoded::Serializer::new(String::new());
    if let Some(search) = search {
        query.append_pair("q", search);
    }
    if page > 1 {
        query.append_pair("page", &page.to_string());
    }
    if order == Order::Oldest {
        query.append_pair("sort", "old");
    }
    if as_cards {
        query.append_pair("view", "card");
    }
    let query = query.finish();
    if query.is_empty() {
        base.to_owned()
    } else {
        format!("{base}?{query}")
    }
}

enum ListScope<'a> {
    All,
    Category(&'a ReaderCategory),
    Search { text: String, total: i64 },
}

impl<'a> ListScope<'a> {
    fn category(&self) -> Option<&'a ReaderCategory> {
        match self {
            Self::Category(category) => Some(category),
            Self::All | Self::Search { .. } => None,
        }
    }

    fn search(&self) -> Option<&str> {
        match self {
            Self::Search { text, .. } => Some(text),
            Self::All | Self::Category(_) => None,
        }
    }

    fn name(&self) -> &str {
        match self {
            Self::All => "전체 글",
            Self::Category(category) => &category.name,
            Self::Search { .. } => "검색 결과",
        }
    }

    fn title(&self, blog_name: &str) -> String {
        match self {
            Self::All => blog_name.to_owned(),
            Self::Category(category) => format!("{} · {blog_name}", category.name),
            Self::Search { text, .. } => format!("{text} · 검색 결과 · {blog_name}"),
        }
    }

    fn base(&self) -> String {
        match self {
            Self::Category(category) => category_href(category),
            Self::All | Self::Search { .. } => HOME.to_owned(),
        }
    }

    fn total(&self, categories: &[ReaderCategory]) -> i64 {
        match self {
            Self::All => domain::total_posts(categories),
            Self::Category(category) => category.post_count,
            Self::Search { total, .. } => *total,
        }
    }
}

const HOME: &str = "/";
const PROFILE: &str = "/about";
const FEED: &str = "/rss.xml";
const SITEMAP: &str = "/sitemap.xml";

fn public_address(state: &AppState, path: &str) -> String {
    format!("{}{path}", state.public_url.as_str().trim_end_matches('/'))
}

fn share_image(state: &AppState, cover: Option<&str>) -> Option<String> {
    cover.map(|cover| public_address(state, posts::share_image_url(cover)))
}

fn post_href(number: i64) -> String {
    format!("/posts/{number}")
}

fn category_href(category: &ReaderCategory) -> String {
    format!("/categories/{}", category.number)
}

fn list_link_preview(
    state: &AppState,
    profile: &BlogProfile,
    scope: &ListScope<'_>,
    params: &ListParams,
) -> Option<LinkPreview> {
    let (title, description) = match scope {
        ListScope::Search { .. } => return None,
        ListScope::All => (profile.name.clone(), profile.description_in_one_line()),
        ListScope::Category(category) => (
            category.name.clone(),
            format!(
                "{} 카테고리의 글 {}편을 모아 둔 곳이에요.",
                category.name, category.post_count
            ),
        ),
    };
    let page = match params.order {
        Order::Newest => params.page,
        Order::Oldest => 1,
    };
    let href = list_href(&scope.base(), None, page, Order::Newest, false);
    Some(LinkPreview {
        address: public_address(state, &href),
        title,
        description,
        image: None,
        published_on: None,
    })
}

fn list_view(
    scope: &ListScope<'_>,
    categories: &[ReaderCategory],
    params: &ListParams,
    range: &PageRange,
    page: PostCardPage,
    today: chrono::NaiveDate,
) -> PostListView {
    let base = scope.base();
    let href = |page, order, as_cards| list_href(&base, scope.search(), page, order, as_cards);
    PostListView {
        name: scope.name().to_owned(),
        search_box: search_box(scope, categories, params),
        above: list_above(scope, categories, params),
        choices: category_choices(scope, categories, params),
        posts: page
            .cards
            .into_iter()
            .map(|card| PostItem::new(card, today))
            .collect(),
        shows_category: scope
            .category()
            .is_none_or(|category| !category.children.is_empty()),
        as_cards: params.as_cards,
        oldest_first: params.order == Order::Oldest,
        total: scope.total(categories),
        first_page: range.first,
        last_page: range.last,
        more_href: page
            .has_more
            .then(|| href(range.last + 1, params.order, params.as_cards)),
        show_end: !page.has_more && range.last > 1,
        sort_href: href(1, flipped(params.order), params.as_cards),
        list_href: href(1, params.order, false),
        cards_href: href(1, params.order, true),
    }
}

fn search_box(
    scope: &ListScope<'_>,
    categories: &[ReaderCategory],
    params: &ListParams,
) -> Option<SearchBox> {
    if scope.category().is_some() || domain::total_posts(categories) == 0 {
        return None;
    }
    Some(SearchBox {
        action: HOME,
        text: scope.search().unwrap_or_default().to_owned(),
        max_chars: MAX_SEARCH_CHARS,
        clear_href: scope
            .search()
            .map(|_| list_href(HOME, None, 1, params.order, params.as_cards)),
    })
}

fn list_above(
    scope: &ListScope<'_>,
    categories: &[ReaderCategory],
    params: &ListParams,
) -> Option<ListLink> {
    let path = domain::category_path(categories, scope.category()?.number);
    let (name, base) = match path.split_last()?.1.last() {
        Some(parent) => (parent.name.clone(), category_href(parent)),
        None => ("전체 글".to_owned(), HOME.to_owned()),
    };
    Some(ListLink {
        name,
        href: list_href(&base, None, 1, params.order, params.as_cards),
    })
}

fn category_choices(
    scope: &ListScope<'_>,
    categories: &[ReaderCategory],
    params: &ListParams,
) -> Vec<CategoryChoice> {
    if scope.search().is_some() {
        return Vec::new();
    }
    let current = scope.category().map(|category| category.number);
    let top = current.and_then(|number| {
        domain::category_path(categories, number)
            .first()
            .copied()
            .filter(|top| !top.children.is_empty())
    });
    let shown = top.map_or(categories, |top| &top.children);
    if top.is_none() && (current.is_some() || shown.len() < 2) {
        return Vec::new();
    }
    let choice = |name: &str, post_count, base: &str, current| CategoryChoice {
        name: name.to_owned(),
        post_count,
        href: list_href(base, None, 1, params.order, params.as_cards),
        current,
    };
    let everything = match top {
        Some(top) => choice(
            "전체",
            top.post_count,
            &category_href(top),
            current == Some(top.number),
        ),
        None => choice(
            "전체",
            domain::total_posts(categories),
            HOME,
            current.is_none(),
        ),
    };
    std::iter::once(everything)
        .chain(shown.iter().map(|category| {
            choice(
                &category.name,
                category.post_count,
                &category_href(category),
                current == Some(category.number),
            )
        }))
        .collect()
}

fn flipped(order: Order) -> Order {
    match order {
        Order::Newest => Order::Oldest,
        Order::Oldest => Order::Newest,
    }
}

#[derive(Clone, Copy)]
enum Place {
    Home,
    Profile,
    Category { number: i64 },
    Post { category_number: Option<i64> },
    NotFound,
}

async fn frame(
    state: &AppState,
    blog: BlogId,
    categories: &[ReaderCategory],
    place: Place,
    link_preview: Option<LinkPreview>,
) -> Result<Frame, PageError> {
    let profile = blog::profile(&state.pool, blog).await?;
    Ok(named_frame(
        state,
        &profile,
        categories,
        place,
        link_preview,
    ))
}

fn named_frame(
    state: &AppState,
    profile: &BlogProfile,
    categories: &[ReaderCategory],
    place: Place,
    link_preview: Option<LinkPreview>,
) -> Frame {
    Frame {
        blog_name: profile.name.clone(),
        blog_picture: profile.picture.as_ref().map(ImageFile::url),
        feed_address: public_address(state, FEED),
        link_preview,
        at_home: matches!(place, Place::Home),
        at_profile: matches!(place, Place::Profile),
        total_posts: domain::total_posts(categories),
        categories: category_nav(categories, place),
    }
}

fn category_nav(categories: &[ReaderCategory], place: Place) -> Vec<CategoryNavItem> {
    let (current, holding_current_post) = match place {
        Place::Category { number } => (Some(number), None),
        Place::Post { category_number } => (None, category_number),
        Place::Home | Place::Profile | Place::NotFound => (None, None),
    };
    let open: Vec<i64> = current
        .or(holding_current_post)
        .map(|number| {
            domain::category_path(categories, number)
                .iter()
                .map(|c| c.number)
                .collect()
        })
        .unwrap_or_default();
    category_nav_items(categories, current, holding_current_post, &open)
}

fn category_nav_items(
    categories: &[ReaderCategory],
    current: Option<i64>,
    holding_current_post: Option<i64>,
    open: &[i64],
) -> Vec<CategoryNavItem> {
    categories
        .iter()
        .map(|c| CategoryNavItem {
            number: c.number,
            name: c.name.clone(),
            post_count: c.post_count,
            current: current == Some(c.number),
            holds_current_post: holding_current_post == Some(c.number),
            open: open.contains(&c.number),
            children: category_nav_items(&c.children, current, holding_current_post, open),
        })
        .collect()
}

async fn profile(State(state): State<AppState>, RequestBlog(blog): RequestBlog) -> Response {
    let page = async {
        let profile = blog::profile(&state.pool, blog).await?;
        let categories = usecases::categories(&state.pool, blog).await?;
        Ok(ProfilePage {
            sections: profile_sections(&state, blog).await?,
            frame: named_frame(
                &state,
                &profile,
                &categories,
                Place::Profile,
                Some(LinkPreview {
                    address: public_address(&state, PROFILE),
                    title: "프로필".to_owned(),
                    description: profile.description_in_one_line(),
                    image: None,
                    published_on: None,
                }),
            ),
            blog_description: &profile.description,
            github_url: profile.github_url.as_ref(),
            threads_url: profile.threads_url.as_ref(),
        }
        .render()?)
    }
    .await;
    respond(&state, blog, page).await
}

async fn profile_sections(state: &AppState, blog: BlogId) -> Result<ProfileSections, PageError> {
    let today = state.clock.today();
    let (info, record) = usecases::blog_info_and_writing_record(&state.pool, blog, today).await?;
    Ok(ProfileSections {
        blog_info: templates::blog_info_items(&info, today),
        writing_record: WritingRecordView::new(&record, today),
    })
}

#[derive(Serialize, TS)]
#[ts(export)]
pub struct ProfilePreview {
    pub page: String,
}

async fn profile_preview(
    State(state): State<AppState>,
    owner: Owner,
) -> Result<impl IntoResponse, ApiError> {
    let page = async {
        let sections = profile_sections(&state, owner.blog).await?;
        Ok::<_, PageError>(ProfileSectionsPage { sections }.render()?)
    }
    .await
    .map_err(|_| ApiError::new(ErrorCode::Internal, "프로필을 그리지 못했다"))?;
    Ok((
        [(header::CACHE_CONTROL, "private, no-store")],
        Json(ProfilePreview { page }),
    ))
}

async fn old_list_address(RawQuery(query): RawQuery) -> Redirect {
    match query {
        Some(query) => {
            let ascii_query = utf8_percent_encode(&query, CONTROLS);
            Redirect::permanent(&format!("{HOME}?{ascii_query}"))
        }
        None => Redirect::permanent(HOME),
    }
}

async fn home(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> Response {
    let page = async {
        let params = list_params(query).ok_or(PageError::NotFound)?;
        let range = PageRange::new(params.page, params.loaded);
        let profile = blog::profile(&state.pool, blog).await?;
        let categories = usecases::categories(&state.pool, blog).await?;
        let (scope, found) = match &params.search {
            Some(words) => {
                let results =
                    usecases::search_posts(&state.pool, blog, words, params.order, &range).await?;
                let scope = ListScope::Search {
                    text: words.text(),
                    total: results.total,
                };
                (scope, results.page)
            }
            None => (
                ListScope::All,
                usecases::all_posts(&state.pool, blog, params.order, &range).await?,
            ),
        };
        if found.cards.is_empty() && params.page > 1 {
            return Err(PageError::NotFound);
        }
        Ok(PostListPage {
            title: scope.title(&profile.name),
            frame: named_frame(
                &state,
                &profile,
                &categories,
                Place::Home,
                list_link_preview(&state, &profile, &scope, &params),
            ),
            list: list_view(
                &scope,
                &categories,
                &params,
                &range,
                found,
                state.clock.today(),
            ),
        }
        .render()?)
    }
    .await;
    respond(&state, blog, page).await
}

async fn post(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    number: Result<Path<String>, PathRejection>,
) -> Response {
    let page = async {
        let number = number
            .ok()
            .and_then(|Path(raw)| positive_number(&raw))
            .ok_or(PageError::NotFound)?;
        let detail = usecases::post_detail(&state.pool, blog, number)
            .await?
            .ok_or(PageError::NotFound)?;
        post_page(&state, blog, detail).await
    }
    .await;
    respond(&state, blog, page).await
}

async fn post_page(
    state: &AppState,
    blog: BlogId,
    detail: PostDetail,
) -> Result<String, PageError> {
    let PostDetail {
        number,
        post,
        category_number,
        categories,
        end,
    } = detail;
    let category_path = category_number
        .map(|number| domain::category_path(&categories, number))
        .unwrap_or_default();
    let today = state.clock.today();
    let place = Place::Post { category_number };
    let address = number.map(|number| public_address(state, &post_href(number)));
    let link_preview = address.clone().map(|address| LinkPreview {
        address,
        title: templates::post_title(&post.title).to_owned(),
        description: post.excerpt.clone(),
        image: share_image(state, post.cover.as_deref()),
        published_on: Some(post.published_on),
    });
    Ok(PostPage {
        cover: post.cover.as_deref(),
        frame: frame(state, blog, &categories, place, link_preview).await?,
        title: templates::post_title(&post.title),
        published_on: post.published_on,
        published_on_text: templates::korean_date(post.published_on),
        reading_time: templates::reading_time(post.reading_minutes),
        republished: (post.last_published_on > post.published_on).then(|| DateText {
            date: post.last_published_on,
            text: templates::list_date(post.last_published_on, today),
        }),
        safe_body_html: &post.body.html,
        contents: Contents::new(&post.body.sections),
        link_to_copy: address,
        other_posts: category_path
            .last()
            .and_then(|category| other_posts(category, end.other_posts, today)),
        previous: end.previous.map(|row| post_link(row, today)),
        next: end.next.map(|row| post_link(row, today)),
        category_path: category_path.into_iter().map(category_link).collect(),
    }
    .render()?)
}

#[derive(Deserialize, TS)]
#[ts(export)]
pub struct PreviewPostRequest {
    pub title: String,
    #[ts(type = "Record<string, unknown>")]
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
}

#[derive(Serialize, TS)]
#[ts(export)]
pub struct PostPreview {
    pub page: String,
}

async fn preview(
    State(state): State<AppState>,
    owner: Owner,
    web::Path(id): web::Path<Uuid>,
    Json(draft): Json<PreviewPostRequest>,
) -> Result<impl IntoResponse, ApiError> {
    let draft = Draft {
        title: draft.title,
        body: draft.body,
        cover: draft.cover,
        category_id: draft.category_id,
    };
    let detail =
        usecases::draft_as_published(&state.pool, state.clock.as_ref(), owner.blog, id, draft)
            .await
            .map_err(|e| match e {
                ReadingError::PublishedBody(unreadable) => {
                    ApiError::validation(unreadable.error.to_string())
                }
                other => ApiError::internal(other),
            })?
            .ok_or_else(ApiError::not_found)?;
    let page = post_page(&state, owner.blog, detail)
        .await
        .map_err(|_| ApiError::new(ErrorCode::Internal, "미리보기를 그리지 못했다"))?;
    Ok((
        [(header::CACHE_CONTROL, "private, no-store")],
        Json(PostPreview { page }),
    ))
}

fn category_link(category: &ReaderCategory) -> CategoryLink {
    CategoryLink {
        number: category.number,
        name: category.name.clone(),
    }
}

fn post_link(row: PublishedSummary, today: chrono::NaiveDate) -> PostLink {
    PostLink {
        number: row.number,
        title: templates::post_title(&row.title).to_owned(),
        published_on: row.published_on,
        published_on_text: templates::list_date(row.published_on, today),
    }
}

fn other_posts(
    category: &ReaderCategory,
    rows: Vec<PublishedSummary>,
    today: chrono::NaiveDate,
) -> Option<OtherPosts> {
    if rows.is_empty() {
        return None;
    }
    let shown = i64::try_from(rows.len()).unwrap_or(i64::MAX);
    Some(OtherPosts {
        category: category_link(category),
        posts: rows.into_iter().map(|row| post_link(row, today)).collect(),
        all_count: (category.post_count - 1 > shown).then_some(category.post_count),
    })
}

async fn category(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    number: Result<Path<String>, PathRejection>,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> Response {
    let page = async {
        let number = number
            .ok()
            .and_then(|Path(raw)| positive_number(&raw))
            .ok_or(PageError::NotFound)?;
        let params = list_params(query).ok_or(PageError::NotFound)?;
        let range = PageRange::new(params.page, params.loaded);
        let categories = usecases::categories(&state.pool, blog).await?;
        let category = domain::find_category(&categories, number).ok_or(PageError::NotFound)?;
        let found =
            usecases::category_posts(&state.pool, blog, category, params.order, &range).await?;
        if found.cards.is_empty() {
            return Err(PageError::NotFound);
        }
        let profile = blog::profile(&state.pool, blog).await?;
        let scope = ListScope::Category(category);
        Ok(PostListPage {
            title: scope.title(&profile.name),
            frame: named_frame(
                &state,
                &profile,
                &categories,
                Place::Category { number },
                list_link_preview(&state, &profile, &scope, &params),
            ),
            list: list_view(
                &scope,
                &categories,
                &params,
                &range,
                found,
                state.clock.today(),
            ),
        }
        .render()?)
    }
    .await;
    respond(&state, blog, page).await
}

fn positive_number(raw: &str) -> Option<i64> {
    let canonical =
        !raw.is_empty() && !raw.starts_with('0') && raw.bytes().all(|b| b.is_ascii_digit());
    canonical.then(|| raw.parse().ok()).flatten()
}

pub async fn not_found(State(state): State<AppState>, RequestBlog(blog): RequestBlog) -> Response {
    not_found_page(&state, blog).await
}

pub async fn not_found_page_instead_of_404(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    req: Request,
    next: Next,
) -> Response {
    let res = next.run(req).await;
    if res.status() == StatusCode::NOT_FOUND {
        return not_found_page(&state, blog).await;
    }
    res
}

async fn not_found_page(state: &AppState, blog: BlogId) -> Response {
    let page = async {
        let categories = usecases::categories(&state.pool, blog).await?;
        let today = state.clock.today();
        let recent_posts = usecases::recent_posts(&state.pool, blog)
            .await?
            .into_iter()
            .map(|row| RecentPost {
                number: row.number,
                title: templates::post_title(&row.title).to_owned(),
                published_on: row.published_on,
                published_on_text: templates::list_date(row.published_on, today),
            })
            .collect();
        Ok::<_, PageError>(
            NotFoundPage {
                frame: frame(state, blog, &categories, Place::NotFound, None).await?,
                recent_posts,
            }
            .render()?,
        )
    }
    .await;
    match page {
        Ok(html) => (StatusCode::NOT_FOUND, Html(html)).into_response(),
        Err(_) => server_error_page(),
    }
}

fn server_error_page() -> Response {
    match ServerErrorPage.render() {
        Ok(html) => (StatusCode::INTERNAL_SERVER_ERROR, Html(html)).into_response(),
        Err(e) => ApiError::internal(format!("템플릿: {e}")).into_response(),
    }
}

async fn cover(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    path: Result<Path<String>, PathRejection>,
) -> Response {
    let url = path.map(|Path(name)| format!("/covers/{name}"));
    let url = url.as_deref().unwrap_or_default();
    if let Some(svg) = posts::preset_svg(url) {
        return ([(header::CONTENT_TYPE, "image/svg+xml")], svg).into_response();
    }
    if let Some(jpeg) = posts::preset_share_jpeg(url) {
        return ([(header::CONTENT_TYPE, "image/jpeg")], jpeg).into_response();
    }
    not_found_page(&state, blog).await
}

fn respond_as(content_type: &'static str, document: Result<String, PageError>) -> Response {
    match document {
        Ok(text) => ([(header::CONTENT_TYPE, content_type)], text).into_response(),
        Err(_) => server_error_page(),
    }
}

async fn feed(State(state): State<AppState>, RequestBlog(blog): RequestBlog) -> Response {
    let document = async {
        let profile = blog::profile(&state.pool, blog).await?;
        let posts = usecases::feed_posts(&state.pool, blog)
            .await?
            .into_iter()
            .map(|post| FeedPost {
                address: public_address(&state, &post_href(post.number)),
                title: templates::xml_text(templates::post_title(&post.title)),
                excerpt: templates::xml_text(&post.excerpt),
                category_name: templates::xml_text(&post.category_name),
                image: share_image(&state, post.cover.as_deref()),
                published_at: templates::feed_date(post.published_on),
            })
            .collect();
        let description = if profile.description.is_empty() {
            profile.name.clone()
        } else {
            profile.description_in_one_line()
        };
        Ok(Feed {
            blog_name: templates::xml_text(&profile.name),
            blog_description: templates::xml_text(&description),
            home_address: public_address(&state, HOME),
            feed_address: public_address(&state, FEED),
            posts,
        }
        .render()?)
    }
    .await;
    respond_as("application/rss+xml; charset=utf-8", document)
}

async fn sitemap(State(state): State<AppState>, RequestBlog(blog): RequestBlog) -> Response {
    let document = async {
        let categories = usecases::categories(&state.pool, blog).await?;
        let posts = usecases::last_publications(&state.pool, blog).await?;
        let page = |path: &str, changed_on| SitemapPage {
            address: public_address(&state, path),
            changed_on,
        };
        let pages = [HOME, PROFILE]
            .into_iter()
            .map(|path| page(path, None))
            .chain(
                domain::every_category(&categories)
                    .into_iter()
                    .map(|category| page(&category_href(category), None)),
            )
            .chain(
                posts
                    .iter()
                    .map(|post| page(&post_href(post.number), Some(post.date()))),
            )
            .collect();
        Ok(Sitemap { pages }.render()?)
    }
    .await;
    respond_as("application/xml; charset=utf-8", document)
}

async fn robots(State(state): State<AppState>) -> String {
    format!(
        "User-agent: *\nDisallow: /admin\nDisallow: /api\n\nSitemap: {}\n",
        public_address(&state, SITEMAP)
    )
}
