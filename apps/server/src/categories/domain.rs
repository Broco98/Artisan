use std::collections::HashMap;

use chrono::{DateTime, Utc};
use uuid::Uuid;

pub const MAX_DEPTH: usize = 2;

pub struct Category {
    pub id: Uuid,
    pub number: i64,
    pub name: String,
    pub parent_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

pub struct CategoryNode {
    pub category: Category,
    pub children: Vec<CategoryNode>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CategoryRefusal {
    EmptyName,
    NameTaken,
    TooDeep,
    HasChildren,
    PublicPostsUseIt,
}

pub fn forest(categories_in_number_order: Vec<Category>) -> Vec<CategoryNode> {
    let mut by_parent: HashMap<Option<Uuid>, Vec<Category>> = HashMap::new();
    for category in categories_in_number_order {
        by_parent
            .entry(category.parent_id)
            .or_default()
            .push(category);
    }
    fn children(
        parent: Option<Uuid>,
        by_parent: &mut HashMap<Option<Uuid>, Vec<Category>>,
    ) -> Vec<CategoryNode> {
        let categories = by_parent.remove(&parent).unwrap_or_default();
        categories
            .into_iter()
            .map(|category| {
                let children = children(Some(category.id), by_parent);
                CategoryNode { category, children }
            })
            .collect()
    }
    children(None, &mut by_parent)
}

pub fn valid_name(name: &str) -> Result<&str, CategoryRefusal> {
    let name = name.trim();
    if name.is_empty() {
        return Err(CategoryRefusal::EmptyName);
    }
    Ok(name)
}

pub fn depth(categories: &[Category], id: Uuid) -> Option<usize> {
    let parent_of: HashMap<Uuid, Option<Uuid>> =
        categories.iter().map(|c| (c.id, c.parent_id)).collect();
    let mut depth = 1;
    let mut parent = *parent_of.get(&id)?;
    while let Some(id) = parent {
        depth += 1;
        parent = parent_of.get(&id).copied().flatten();
    }
    Some(depth)
}

pub fn may_add_under(parent_depth: usize) -> Result<(), CategoryRefusal> {
    if parent_depth >= MAX_DEPTH {
        return Err(CategoryRefusal::TooDeep);
    }
    Ok(())
}
