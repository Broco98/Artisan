use std::net::SocketAddr;

use axum::{
    extract::{ConnectInfo, Request, State},
    http::{HeaderMap, StatusCode, header::SET_COOKIE},
    middleware::Next,
    response::{IntoResponse, Response},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    domain::SESSION_LIFETIME,
    usecases::{self, ActiveSession, OwnerError},
};
use crate::{
    AppState, blog,
    error::{ApiError, ErrorCode},
    web::{Json, Owner, RequestBlog},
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
pub struct Me {
    pub blog_name: String,
    pub blog_description: String,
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
        OwnerError::Password(_) | OwnerError::Storage(_) => ApiError::internal(e),
    }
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
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    RequestBlog(blog): RequestBlog,
    jar: CookieJar,
    Json(req): Json<LoginRequest>,
) -> Result<(CookieJar, Json<Me>), ApiError> {
    let token = usecases::log_in(
        &state.pool,
        state.clock.as_ref(),
        &state.login_attempts,
        peer.ip(),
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
