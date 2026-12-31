# syntax=docker/dockerfile:1

FROM node:24-trixie-slim AS admin
RUN npm install --global pnpm@11.15.0
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/studio/package.json apps/studio/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages packages
RUN pnpm install --frozen-lockfile --filter "@artisan/studio..."
COPY apps/studio apps/studio
RUN pnpm -C apps/studio exec vite build

FROM rust:1.97.1-slim-trixie AS server
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY .cargo .cargo
COPY .sqlx .sqlx
COPY xtask xtask
COPY apps/server apps/server
ENV SQLX_OFFLINE=true
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked --package artisan-server --bin artisan-server \
    && cp target/release/artisan-server /usr/local/bin/artisan-server

FROM debian:trixie-slim
LABEL org.opencontainers.image.source="https://github.com/Broco98/Artisan" \
      org.opencontainers.image.description="Artisan: 작업하며 배운 것을 쓰고 원하는 글만 공개하는 개인 블로그" \
      org.opencontainers.image.licenses="MIT"
RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 --user-group --home-dir /data --shell /usr/sbin/nologin artisan \
    && mkdir -p /data/media \
    && chown -R artisan:artisan /data
COPY --from=server /usr/local/bin/artisan-server /usr/local/bin/artisan-server
COPY --from=admin /src/apps/studio/dist /usr/share/artisan/admin
ENV ARTISAN_LISTEN=0.0.0.0:3000 \
    ARTISAN_ADMIN_DIR=/usr/share/artisan/admin \
    ARTISAN_MEDIA_DIR=/data/media
USER artisan
WORKDIR /data
EXPOSE 3000
CMD ["artisan-server"]
