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
    NotFound,
    EmptyName,
    SlashInName,
    NameTaken,
    TooDeep,
    HasChildren,
    PublicPostsUseIt,
}

pub fn forest(categories_in_display_order: Vec<Category>) -> Vec<CategoryNode> {
    let mut by_parent: HashMap<Option<Uuid>, Vec<Category>> = HashMap::new();
    for category in categories_in_display_order {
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
    if name.contains('/') {
        return Err(CategoryRefusal::SlashInName);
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

pub struct SiblingOrder {
    pub parent_id: Option<Uuid>,
    pub ids: Vec<Uuid>,
}

pub fn move_category(
    categories: &[Category],
    id: Uuid,
    parent_id: Option<Uuid>,
    position: usize,
) -> Result<Vec<SiblingOrder>, CategoryRefusal> {
    let current = categories
        .iter()
        .find(|c| c.id == id)
        .ok_or(CategoryRefusal::NotFound)?;
    if let Some(target) = parent_id {
        let parent_depth = depth(categories, target).ok_or(CategoryRefusal::NotFound)?;
        if target == id || categories.iter().any(|c| c.parent_id == Some(id)) {
            return Err(CategoryRefusal::TooDeep);
        }
        may_add_under(parent_depth)?;
    }
    if categories
        .iter()
        .any(|c| c.id != id && c.parent_id == parent_id && c.name == current.name)
    {
        return Err(CategoryRefusal::NameTaken);
    }

    let siblings = |parent_id| SiblingOrder {
        parent_id,
        ids: categories
            .iter()
            .filter(|c| c.id != id && c.parent_id == parent_id)
            .map(|c| c.id)
            .collect(),
    };
    let mut destination = siblings(parent_id);
    destination
        .ids
        .insert(position.min(destination.ids.len()), id);
    let mut changes = vec![destination];
    if current.parent_id != parent_id {
        changes.push(siblings(current.parent_id));
    }
    Ok(changes)
}

#[derive(Default, Clone, Copy)]
pub struct PostCounts {
    pub total: i64,
    pub published: i64,
}

pub type CountsByCategory = HashMap<Option<Uuid>, PostCounts>;

pub struct OwnerTree {
    pub total: i64,
    pub uncategorized: i64,
    pub categories: Vec<OwnerCategory>,
}

pub struct OwnerCategory {
    pub category: Category,
    pub counts: PostCounts,
    pub children: Vec<OwnerCategory>,
}

pub fn owner_tree(nodes: Vec<CategoryNode>, counts: CountsByCategory) -> OwnerTree {
    fn with_counts(node: CategoryNode, counts: &CountsByCategory) -> OwnerCategory {
        let children: Vec<_> = node
            .children
            .into_iter()
            .map(|child| with_counts(child, counts))
            .collect();
        let mut combined = counts
            .get(&Some(node.category.id))
            .copied()
            .unwrap_or_default();
        for child in &children {
            combined.total += child.counts.total;
            combined.published += child.counts.published;
        }
        OwnerCategory {
            category: node.category,
            counts: combined,
            children,
        }
    }
    OwnerTree {
        total: counts.values().map(|c| c.total).sum(),
        uncategorized: counts.get(&None).map_or(0, |c| c.total),
        categories: nodes
            .into_iter()
            .map(|node| with_counts(node, &counts))
            .collect(),
    }
}
