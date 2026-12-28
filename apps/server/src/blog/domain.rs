use crate::{config::WebAddress, image_file::ImageFile};

const MAX_NAME_CHARS: usize = 60;
const MAX_DESCRIPTION_CHARS: usize = 400;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BlogProfile {
    pub name: String,
    pub description: String,
    pub picture: Option<ImageFile>,
    pub threads_url: Option<WebAddress>,
    pub github_url: Option<WebAddress>,
}

pub struct ProfileDraft {
    pub name: String,
    pub description: String,
    pub picture_url: Option<String>,
    pub threads_url: String,
    pub github_url: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum ProfileRefusal {
    #[error("블로그 이름이 비었다")]
    EmptyName,
    #[error("{what}: {max}자까지 적는다")]
    TooLong { what: &'static str, max: usize },
    #[error("{0} 주소는 http://나 https://로 시작해야 한다")]
    NotWebAddress(&'static str),
    #[error("프로필 사진은 이 블로그에 올린 그림이어야 한다")]
    UnknownPicture,
}

impl TryFrom<ProfileDraft> for BlogProfile {
    type Error = ProfileRefusal;

    fn try_from(draft: ProfileDraft) -> Result<Self, ProfileRefusal> {
        Self {
            name: draft.name,
            description: draft.description,
            picture: picture(draft.picture_url.as_deref())?,
            threads_url: address(&draft.threads_url, "Threads")?,
            github_url: address(&draft.github_url, "GitHub")?,
        }
        .tidied()
    }
}

impl BlogProfile {
    pub fn tidied(self) -> Result<Self, ProfileRefusal> {
        let name = within(one_line(&self.name), "블로그 이름", MAX_NAME_CHARS)?;
        if name.is_empty() {
            return Err(ProfileRefusal::EmptyName);
        }
        Ok(Self {
            name,
            description: within(
                written_lines(&self.description),
                "소개",
                MAX_DESCRIPTION_CHARS,
            )?,
            ..self
        })
    }

    pub fn description_in_one_line(&self) -> String {
        one_line(&self.description)
    }
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn written_lines(text: &str) -> String {
    text.lines()
        .map(one_line)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn within(text: String, what: &'static str, max: usize) -> Result<String, ProfileRefusal> {
    if text.chars().count() > max {
        return Err(ProfileRefusal::TooLong { what, max });
    }
    Ok(text)
}

fn picture(url: Option<&str>) -> Result<Option<ImageFile>, ProfileRefusal> {
    url.map(|url| ImageFile::from_url(url).ok_or(ProfileRefusal::UnknownPicture))
        .transpose()
}

fn address(text: &str, site: &'static str) -> Result<Option<WebAddress>, ProfileRefusal> {
    let text = text.trim();
    if text.is_empty() {
        return Ok(None);
    }
    text.parse()
        .map(Some)
        .map_err(|_| ProfileRefusal::NotWebAddress(site))
}
