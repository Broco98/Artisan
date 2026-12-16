use std::{collections::BTreeSet, fs, path::Path};

use archunit::{assert_passes, pattern, project_files, project_layers};

const SOURCE: &str = "apps/server/src";

const FEATURES: [(&str, &[&str]); 10] = [
    (
        "reading",
        &["posts", "categories", "blog", "writing_records", "content"],
    ),
    ("categories", &["posts"]),
    ("posts", &["blog", "images", "writing_records", "content"]),
    ("cards", &["images", "content"]),
    ("owner", &["blog"]),
    ("writing_records", &["content"]),
    ("blog", &[]),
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
    let outside_features = KERNEL
        .iter()
        .chain(COMPOSITION.iter())
        .flat_map(|name| module_files(name));
    let rule = project_files()
        .in_path(pattern(format!("{SOURCE}/**")).except_all(outside_features))
        .should()
        .have_no_cycles();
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
