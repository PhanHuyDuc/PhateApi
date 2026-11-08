// lib/cloudinary-loader.ts
export default function cloudinaryLoader({
  src,
  width,
}: {
  src: string;
  width: number;
}) {
  // Non-Cloudinary images (local files, other hosts) pass through unchanged
  if (!src.includes("res.cloudinary.com")) return src;
  return src.replace("/upload/", `/upload/f_auto,q_auto,w_${width}/`);
}