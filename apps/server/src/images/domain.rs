use uuid::Uuid;

use crate::image_file::ImageFormat;

pub const MAX_BYTES: usize = 10 * 1024 * 1024;

pub const MAX_PIXELS: u64 = 40_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageUser {
    Card(Uuid),
    PostBody(Uuid),
    PostPublished(Uuid),
    BlogProfile,
}

impl ImageUser {
    pub fn is_published_copy_of_saved_body(self) -> bool {
        matches!(self, Self::PostPublished(_))
    }
}

pub struct Image {
    pub id: Uuid,
    pub width: i32,
    pub height: i32,
}

pub struct StoredImage {
    pub image: Image,
    pub created: bool,
}

pub struct Inspected {
    pub format: ImageFormat,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageRefusal {
    TooManyBytes,
    TooManyPixels,
    TooWide,
    TooHigh,
    TypeNotAllowed,
}

pub fn inspect(bytes: &[u8]) -> Result<Inspected, ImageRefusal> {
    if bytes.len() > MAX_BYTES {
        return Err(ImageRefusal::TooManyBytes);
    }
    let not_allowed = |_| ImageRefusal::TypeNotAllowed;
    let format = match imagesize::image_type(bytes).map_err(not_allowed)? {
        imagesize::ImageType::Jpeg => ImageFormat::Jpeg,
        imagesize::ImageType::Png => ImageFormat::Png,
        imagesize::ImageType::Webp => ImageFormat::Webp,
        imagesize::ImageType::Gif => ImageFormat::Gif,
        _ => return Err(ImageRefusal::TypeNotAllowed),
    };
    let size = imagesize::blob_size(bytes).map_err(not_allowed)?;
    if size.width == 0 || size.height == 0 {
        return Err(ImageRefusal::TypeNotAllowed);
    }
    let pixels = u64::try_from(size.width)
        .ok()
        .zip(u64::try_from(size.height).ok())
        .and_then(|(w, h)| w.checked_mul(h));
    if pixels.is_none_or(|pixels| pixels > MAX_PIXELS) {
        return Err(ImageRefusal::TooManyPixels);
    }
    let width = i32::try_from(size.width).map_err(|_| ImageRefusal::TooWide)?;
    let height = i32::try_from(size.height).map_err(|_| ImageRefusal::TooHigh)?;
    Ok(Inspected {
        format,
        width,
        height,
    })
}
