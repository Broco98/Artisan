use axum::{
    extract::Request,
    http::{Method, StatusCode},
    middleware::Next,
    response::Response,
};

use super::error_response;
use crate::error::{ApiError, ErrorCode};

const HEADER: &str = "x-artisan";

pub async fn require_artisan_header(req: Request, next: Next) -> Response {
    let reads = matches!(*req.method(), Method::GET | Method::HEAD | Method::OPTIONS);
    let has_header = req.headers().get(HEADER).is_some_and(|v| v == "1");
    if reads || has_header {
        return next.run(req).await;
    }
    error_response(
        StatusCode::FORBIDDEN,
        ApiError::new(
            ErrorCode::Unauthorized,
            "상태를 바꾸는 요청에는 X-Artisan: 1 헤더가 있어야 한다",
        ),
    )
}
