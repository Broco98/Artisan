use std::{
    collections::BTreeSet,
    fs,
    path::{Path, PathBuf},
};

use archunit::{PatternSpec, assert_passes, pattern, project_files, project_layers};

const SOURCE: &str = "apps/server/src";

const FEATURES: [(&str, &[&str]); 11] = [
    (
        "reading",
        &["posts", "categories", "blog", "writing_records", "content"],
    ),
    ("categories", &["posts"]),
    ("posts", &["blog", "images", "writing_records", "content"]),
    ("cards", &["images", "content"]),
    ("drawers", &[]),
    ("owner", &["blog"]),
    ("writing_records", &["content"]),
    ("blog", &["images"]),
    ("images", &[]),
    ("link_previews", &[]),
    ("content", &[]),
];

const KERNEL: [&str; 6] = ["clock", "config", "error", "blog_id", "image_file", "web"];

const KERNEL_LAYER: &str = "kernel";

const COMPOSITION: [&str; 3] = ["lib", "main", "test_support"];

fn module_files(name: &str) -> [String; 2] {
    [format!("{SOURCE}/{name}.rs"), format!("{SOURCE}/{name}/**")]
}

fn feature_names() -> impl Iterator<Item = &'static str> {
    FEATURES.iter().map(|(feature, _)| *feature)
}

fn feature_files_except(more: &[&str]) -> PatternSpec {
    let outside_features = KERNEL
        .iter()
        .chain(COMPOSITION.iter())
        .flat_map(|name| module_files(name))
        .chain(more.iter().map(|path| format!("{SOURCE}/{path}")));
    pattern(format!("{SOURCE}/**")).except_all(outside_features)
}

#[test]
fn 기능은_표에_적은_기능만_부르고_공용_부품은_기능을_부르지_않는다() {
    let mut rule = project_layers();
    for feature in feature_names() {
        rule = rule
            .layer(feature)
            .defined_by(format!("{SOURCE}/{feature}/**"));
    }
    for files in KERNEL.iter().flat_map(|name| module_files(name)) {
        rule = rule.layer(KERNEL_LAYER).defined_by(files);
    }
    for (feature, may_call) in FEATURES {
        let may_call: Vec<&str> = may_call.iter().copied().chain([KERNEL_LAYER]).collect();
        rule = rule
            .where_layer(feature)
            .may_only_depend_on_layers(&may_call);
    }
    rule = rule
        .where_layer(KERNEL_LAYER)
        .may_only_depend_on_layers(&[]);
    assert_passes!(rule);
}

#[test]
fn 기능_폴더의_파일은_서로_돌아_부르지_않는다() {
    let rule = project_files()
        .in_path(feature_files_except(&[]))
        .should()
        .have_no_cycles();
    assert_passes!(rule);
}

#[test]
fn domain은_db도_http도_비동기_실행기도_모른다() {
    let rule = project_files()
        .in_path(format!("{SOURCE}/*/domain**"))
        .should_not()
        .depend_on_external_modules()
        .matching("sqlx")
        .matching("axum")
        .matching("axum_extra")
        .matching("tower_http")
        .matching("reqwest")
        .matching("tokio")
        .matching("ts_rs");
    assert_passes!(rule);
}

#[test]
fn domain은_store_usecases_http와_http_공용_부품을_부르지_않는다() {
    for target in [
        "*/store**",
        "*/usecases**",
        "*/http**",
        "web/**",
        "error.rs",
        "lib.rs",
    ] {
        let rule = project_files()
            .in_path(format!("{SOURCE}/*/domain**"))
            .should_not()
            .depend_on_files()
            .in_path(format!("{SOURCE}/{target}"));
        assert_passes!(rule);
    }
}

#[test]
fn api_오류와_요청_부품과_appstate는_기능의_http만_부른다() {
    for target in ["web/**", "error.rs", "lib.rs"] {
        let rule = project_files()
            .in_path(feature_files_except(&["*/http.rs", "*/http/**"]))
            .should_not()
            .depend_on_files()
            .in_path(format!("{SOURCE}/{target}"));
        assert_passes!(rule);
    }
}

#[test]
fn http_밖의_기능_파일은_axum도_템플릿도_ts_rs도_모른다() {
    let rule = project_files()
        .in_path(feature_files_except(&["*/http.rs", "*/http/**"]))
        .should_not()
        .depend_on_external_modules()
        .matching("axum")
        .matching("axum_extra")
        .matching("tower_http")
        .matching("askama")
        .matching("ts_rs");
    assert_passes!(rule);
}

#[test]
fn src_맨_위의_모듈은_기능이거나_공용_부품이다() {
    let known: BTreeSet<&str> = feature_names().chain(KERNEL).chain(COMPOSITION).collect();
    let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut unknown: Vec<String> = fs::read_dir(&source)
        .expect("src 폴더를 읽는다")
        .map(|entry| {
            let name = entry.expect("src 폴더 항목").file_name();
            let name = name.to_str().expect("파일 이름은 UTF-8").to_owned();
            name.strip_suffix(".rs").map_or(name.clone(), str::to_owned)
        })
        .chain(declared_modules(&source.join("lib.rs")))
        .filter(|name| !known.contains(name.as_str()))
        .collect();
    unknown.sort();
    unknown.dedup();
    assert!(
        unknown.is_empty(),
        "src 맨 위의 {unknown:?}는 기능(tests/architecture.rs의 FEATURES)도 공용 부품(KERNEL)도 아니다. 기능이면 표에 자리를 정한다"
    );
}

fn declared_modules(lib: &Path) -> Vec<String> {
    let text = fs::read_to_string(lib).expect("lib.rs를 읽는다");
    text.lines()
        .map(str::trim)
        .filter(|line| !line.starts_with("#["))
        .map(|line| {
            line.strip_prefix("pub(crate) ")
                .or_else(|| line.strip_prefix("pub "))
                .unwrap_or(line)
        })
        .filter_map(|line| line.strip_prefix("mod "))
        .map(|rest| {
            rest.split(|c: char| !(c.is_alphanumeric() || c == '_'))
                .next()
                .unwrap_or_default()
                .to_owned()
        })
        .collect()
}

#[test]
fn 쿼리는_기능의_store에서만_돌린다() {
    let source = source_dir();
    let mut outside_store: Vec<String> = rust_files(&source)
        .into_iter()
        .filter(|path| !is_store(&source, path))
        .filter(|path| runs_queries(&fs::read_to_string(path).expect("소스를 읽는다")))
        .map(|path| {
            path.strip_prefix(&source)
                .unwrap_or(&path)
                .display()
                .to_string()
        })
        .collect();
    outside_store.sort();
    assert!(
        outside_store.is_empty(),
        "{outside_store:?}가 쿼리를 돌린다. SQL은 기능의 store.rs에만 둔다(ADR 0019, 0026)"
    );
}

#[test]
fn blog_id는_쿼리_결과로만_생긴다() {
    let text = fs::read_to_string(source_dir().join("blog_id.rs")).expect("blog_id.rs를 읽는다");
    let other_ways = [
        "Self(",
        "Default",
        "Deserialize",
        "FromStr",
        "From<",
        "Into<",
    ];
    let found: Vec<&str> = other_ways
        .into_iter()
        .filter(|way| text.contains(way))
        .chain((text.matches("BlogId(").count() != 1).then_some("BlogId("))
        .collect();
    assert!(
        found.is_empty(),
        "blog_id.rs에 BlogId를 만드는 다른 길({found:?})이 생겼다. BlogId는 store.rs의 쿼리가 \"id: BlogId\"로 돌려줄 때만 생긴다(ADR 0021)"
    );
}

fn source_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("src")
}

fn rust_files(dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for entry in fs::read_dir(dir).expect("폴더를 읽는다") {
        let path = entry.expect("폴더 항목").path();
        if path.is_dir() {
            files.extend(rust_files(&path));
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            files.push(path);
        }
    }
    files
}

fn is_store(source: &Path, path: &Path) -> bool {
    let inside = path.strip_prefix(source).unwrap_or(path);
    let mut parts = inside.iter().filter_map(|part| part.to_str());
    let _feature = parts.next();
    parts
        .next()
        .is_some_and(|part| part == "store.rs" || part == "store")
}

fn runs_queries(text: &str) -> bool {
    let query_words = [
        "sqlx::query",
        "query!",
        "query_as",
        "query_scalar",
        "query_file",
        "QueryBuilder",
        "raw_sql",
    ];
    query_words.iter().any(|word| text.contains(word))
        || text.match_indices("use sqlx::").any(|(start, _)| {
            let statement = text[start..].split(';').next().unwrap_or_default();
            statement
                .split(|c: char| !(c.is_alphanumeric() || c == '_'))
                .any(|word| word == "query")
        })
}
