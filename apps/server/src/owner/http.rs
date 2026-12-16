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

use super::usecases::{self, LIFETIME, OwnerSession};
use crate::{
    AppState, blog,
    error::ApiError,
    web::{Json, Owner, RequestBlog},
};

const SESSION_COOKIE: &str = "ferry_session";

fn session_cookie(token: String, secure: bool) -> Cookie<'static> {
    let lifetime = time::Duration::seconds(LIFETIME.num_seconds());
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
}

pub async fn me(State(state): State<AppState>, owner: Owner) -> Result<Json<Me>, ApiError> {
    let profile = blog::profile(&state.pool, owner.blog).await?;
    Ok(Json(Me {
        blog_name: profile.name,
        blog_description: profile.description,
    }))
}

pub async fn log_out(
    State(state): State<AppState>,
    owner: Owner,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), ApiError> {
    usecases::log_out(&state.pool, &owner).await?;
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
    usecases::log_out_everywhere(&state.pool, &owner).await?;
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
    .await?;
    let profile = blog::profile(&state.pool, blog).await?;
    Ok((
        jar.add(session_cookie(token, state.secure_cookies)),
        Json(Me {
            blog_name: profile.name,
            blog_description: profile.description,
        }),
    ))
}

struct FoundSession {
    session: OwnerSession,
    token: String,
}

async fn session_of(state: &AppState, headers: &HeaderMap) -> Result<FoundSession, ApiError> {
    let jar = CookieJar::from_headers(headers);
    let token = jar
        .get(SESSION_COOKIE)
        .ok_or_else(ApiError::unauthorized)?
        .value()
        .to_owned();
    let session = usecases::owner_of_session(&state.pool, state.clock.as_ref(), &token)
        .await?
        .ok_or_else(ApiError::unauthorized)?;
    Ok(FoundSession { session, token })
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
    req.extensions_mut().insert(found.session.owner);
    let res = next.run(req).await;
    if found.session.extended && !sets_session_cookie(&res) {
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
            req.extensions_mut().insert(found.session.owner);
        }
        Err(e) if e.code == crate::error::ErrorCode::Unauthorized => {}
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
