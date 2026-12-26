use crate::config::WebAddress;

const MAX_NAME_CHARS: usize = 60;
const MAX_TAGLINE_CHARS: usize = 80;
const MAX_DESCRIPTION_CHARS: usize = 300;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BlogProfile {
    pub name: String,
    pub description: String,
    pub tagline: String,
    pub threads_url: Option<WebAddress>,
    pub github_url: Option<WebAddress>,
}

pub struct ProfileDraft {
    pub name: String,
    pub description: String,
    pub tagline: String,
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
}

impl TryFrom<ProfileDraft> for BlogProfile {
    type Error = ProfileRefusal;

    fn try_from(draft: ProfileDraft) -> Result<Self, ProfileRefusal> {
        Self {
            name: draft.name,
            tagline: draft.tagline,
            description: draft.description,
            threads_url: address(&draft.threads_url, "Threads")?,
            github_url: address(&draft.github_url, "GitHub")?,
        }
        .tidied()
    }
}

impl BlogProfile {
    pub fn tidied(self) -> Result<Self, ProfileRefusal> {
        let name = one_line(&self.name, "블로그 이름", MAX_NAME_CHARS)?;
        if name.is_empty() {
            return Err(ProfileRefusal::EmptyName);
        }
        Ok(Self {
            name,
            tagline: one_line(&self.tagline, "한 줄 소개", MAX_TAGLINE_CHARS)?,
            description: one_line(&self.description, "블로그 소개", MAX_DESCRIPTION_CHARS)?,
            ..self
        })
    }
}

fn one_line(text: &str, what: &'static str, max: usize) -> Result<String, ProfileRefusal> {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.chars().count() > max {
        return Err(ProfileRefusal::TooLong { what, max });
    }
    Ok(line)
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
