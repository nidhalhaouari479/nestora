// Early rows (universities, demo listing photos) still point to the original 2–3 MB PNGs of
// /public/images: they are served as the light JPEG copies (same picture, ~200 KB).
const HEAVY_PNG = /^\/images\/(tunis|welcome|auth)\.png$/;

export function lightImage(url: string) {
  return url.replace(HEAVY_PNG, "/images/$1.jpg");
}
