/** Photos Snap accepts: what the browser may upload and a run may start from. */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_PATHNAME = /^snap\/[\w.-]+$/;
/** A run reads up to four photos of one item: front, back, a label, an ISBN or VIN close-up. */
export const PHOTO_MAX_COUNT = 4;
