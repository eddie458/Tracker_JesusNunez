export function galleryIndex(photos, selectedId) {
  if (!photos.length) return -1;
  const index = photos.findIndex(photo => photo.id === selectedId);
  return index < 0 ? 0 : index;
}

export function stepPhotoIndex(index, direction, count) {
  if (count < 1) return -1;
  return ((index + direction) % count + count) % count;
}
