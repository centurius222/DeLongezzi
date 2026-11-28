// A canvas as WebP, or JPEG where the browser can't make WebP (Safari gives PNG then). Written out
// three times before (REVIEW_980.md R3-10: customThemes.js twice, brewVideos.js). A browser that
// can't encode the canvas at all (toBlob gives null, e.g. a canvas over iOS's size limit) now gets
// a clear error instead of a TypeError or an empty upload (R3-6).
export async function canvasToPicture(canvas, quality) {
  const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  const webp = await encode('image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await encode('image/jpeg');
  if (!jpeg) throw new Error("This browser couldn't make the picture (too big for it?). Try a smaller picture.");
  return jpeg;
}
