use axum::{
    extract::{Request, State},
    http::{HeaderMap, StatusCode, header::SET_COOKIE},
    middleware::Next,
    response::{IntoResponse, Response},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    domain::SESSION_LIFETIME,
    usecases::{self, ActiveSession, OwnerError, PasswordChange},
};
use crate::{
    AppState, blog,
    error::{ApiError, ErrorCode},
    web::{ClientIp, Json, Owner, RequestBlog},
};

const SESSION_COOKIE: &str = "artisan_session";

fn session_cookie(token: String, secure: bool) -> Cookie<'static> {
    let lifetime = time::Duration::seconds(SESSION_LIFETIME.num_seconds());
    Cookie::build((SESSION_COOKIE, token))
        .http_only(true)
        .same_site(SameSite::Lax)
        .path("/")
        .secure(secure)
        .max_age(lifetime)
        .build()
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct LoginRequest {
    pub password: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PasswordSetupStatus {
    pub registered: bool,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct PasswordSetupCheckRequest {
    pub code: String,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct RegisterPasswordRequest {
    pub code: String,
    pub password: String,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct ChangePasswordRequest {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct Me {
    pub blog_name: String,
    pub blog_description: String,
    pub blog_picture: Option<String>,
    pub public_url: String,
}

async fn owner_profile(
    state: &AppState,
    blog: crate::blog_id::BlogId,
) -> Result<Json<Me>, ApiError> {
    let profile = blog::profile(&state.pool, blog)
        .await
        .map_err(ApiError::internal)?;
    Ok(Json(Me {
        blog_name: profile.name,
        blog_description: profile.description,
        blog_picture: profile.picture.map(|file| file.url()),
        public_url: state.public_url.as_str().trim_end_matches('/').to_owned(),
    }))
}

fn api_error(e: OwnerError) -> ApiError {
    match e {
        OwnerError::LoginBlocked => ApiError::new(
            ErrorCode::TooManyAttempts,
            "비밀번호를 여러 번 틀려 잠시 로그인을 막았다",
        ),
        OwnerError::NoOwner => ApiError::unauthorized(),
        OwnerError::WrongPassword => {
            ApiError::new(ErrorCode::Unauthorized, "비밀번호가 맞지 않는다")
        }
        OwnerError::PasswordTooShort => ApiError::validation(e.to_string()),
        OwnerError::SetupLinkInvalid => ApiError::new(ErrorCode::SetupLinkInvalid, e.to_string()),
        OwnerError::FirstProfile(_) | OwnerError::Password(_) | OwnerError::Storage(_) => {
            ApiError::internal(e)
        }
    }
}

fn password_change_error(e: OwnerError) -> ApiError {
    match e {
        OwnerError::WrongPassword => {
            ApiError::new(ErrorCode::WrongPassword, "현재 비밀번호가 맞지 않는다")
        }
        e => api_error(e),
    }
}

pub async fn password_setup_status(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
) -> Result<Json<PasswordSetupStatus>, ApiError> {
    let registered = usecases::password_is_registered(&state.pool, blog)
        .await
        .map_err(api_error)?;
    Ok(Json(PasswordSetupStatus { registered }))
}

pub async fn check_password_setup(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    Json(req): Json<PasswordSetupCheckRequest>,
) -> Result<StatusCode, ApiError> {
    usecases::check_password_setup(&state.pool, state.clock.as_ref(), blog, &req.code)
        .await
        .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn register_password(
    State(state): State<AppState>,
    RequestBlog(blog): RequestBlog,
    jar: CookieJar,
    Json(req): Json<RegisterPasswordRequest>,
) -> Result<(CookieJar, Json<Me>), ApiError> {
    let token = usecases::register_password(
        &state.pool,
        state.clock.as_ref(),
        blog,
        &req.code,
        &req.password,
    )
    .await
    .map_err(api_error)?;
    Ok((
        jar.add(session_cookie(token, state.secure_cookies)),
        owner_profile(&state, blog).await?,
    ))
}

pub async fn change_password(
    State(state): State<AppState>,
    ClientIp(client): ClientIp,
    owner: Owner,
    Json(req): Json<ChangePasswordRequest>,
) -> Result<StatusCode, ApiError> {
    usecases::change_password(
        &state.pool,
        state.clock.as_ref(),
        &state.login_attempts,
        client,
        owner.blog,
        owner.session_id,
        PasswordChange {
            current: &req.current_password,
            new: &req.new_password,
        },
    )
    .await
    .map_err(password_change_error)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn me(State(state): State<AppState>, owner: Owner) -> Result<Json<Me>, ApiError> {
    owner_profile(&state, owner.blog).await
}

pub async fn log_out(
    State(state): State<AppState>,
    owner: Owner,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), ApiError> {
    usecases::log_out(&state.pool, owner.blog, owner.session_id)
        .await
        .map_err(ApiError::internal)?;
    Ok((
        jar.remove(Cookie::build(SESSION_COOKIE).path("/")),
        StatusCode::NO_CONTENT,
    ))
}

pub async fn log_out_everywhere(
    State(state): State<AppState>,
    owner: Owner,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), ApiError> {
    usecases::log_out_everywhere(&state.pool, owner.blog)
        .await
        .map_err(ApiError::internal)?;
    Ok((
        jar.remove(Cookie::build(SESSION_COOKIE).path("/")),
        StatusCode::NO_CONTENT,
    ))
}

pub async fn log_in(
    State(state): State<AppState>,
    ClientIp(client): ClientIp,
    RequestBlog(blog): RequestBlog,
    jar: CookieJar,
    Json(req): Json<LoginRequest>,
) -> Result<(CookieJar, Json<Me>), ApiError> {
    let token = usecases::log_in(
        &state.pool,
        state.clock.as_ref(),
        &state.login_attempts,
        client,
        blog,
        &req.password,
    )
    .await
    .map_err(api_error)?;
    Ok((
        jar.add(session_cookie(token, state.secure_cookies)),
        owner_profile(&state, blog).await?,
    ))
}

struct FoundSession {
    owner: Owner,
    extended: bool,
    token: String,
}

async fn session_of(state: &AppState, headers: &HeaderMap) -> Result<FoundSession, ApiError> {
    let jar = CookieJar::from_headers(headers);
    let token = jar
        .get(SESSION_COOKIE)
        .ok_or_else(ApiError::unauthorized)?
        .value()
        .to_owned();
    let ActiveSession { session, extended } =
        usecases::session_of_token(&state.pool, state.clock.as_ref(), &token)
            .await
            .map_err(ApiError::internal)?
            .ok_or_else(ApiError::unauthorized)?;
    Ok(FoundSession {
        owner: Owner {
            blog: session.blog,
            session_id: session.id,
        },
        extended,
        token,
    })
}

pub async fn require_owner(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Response {
    let found = match session_of(&state, req.headers()).await {
        Ok(found) => found,
        Err(e) => return e.into_response(),
    };
    req.extensions_mut().insert(found.owner);
    let res = next.run(req).await;
    if found.extended && !sets_session_cookie(&res) {
        let jar = CookieJar::new().add(session_cookie(found.token, state.secure_cookies));
        return (jar, res).into_response();
    }
    res
}

pub async fn identify_owner(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Response {
    match session_of(&state, req.headers()).await {
        Ok(found) => {
            req.extensions_mut().insert(found.owner);
        }
        Err(e) if e.code == ErrorCode::Unauthorized => {}
        Err(e) => return e.into_response(),
    }
    next.run(req).await
}

fn sets_session_cookie(res: &Response) -> bool {
    res.headers()
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .filter_map(|v| Cookie::parse(v).ok())
        .any(|c| c.name() == SESSION_COOKIE)
}
