/** One photo of the item, as stored in private Blob. */
export interface RunPhoto {
  pathname: string;
  contentType: string;
}

/**
 * A run's photos, oldest input shape included. Runs started before
 * multi-photo support carry `photoPathname` and `contentType`; newer ones
 * carry `photos` (one to four). Both come out as a non-empty list, first
 * photo first, so the rest of the workflow has one shape to handle.
 */
export function runPhotos(input: { photos?: RunPhoto[]; photoPathname?: string; contentType?: string }): RunPhoto[] {
  if (Array.isArray(input.photos) && input.photos.length > 0) return input.photos;
  if (typeof input.photoPathname === 'string' && input.photoPathname) {
    return [{ pathname: input.photoPathname, contentType: input.contentType ?? 'image/jpeg' }];
  }
  throw new Error('A run needs at least one photo');
}
