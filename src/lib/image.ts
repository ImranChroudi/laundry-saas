"use client";

/**
 * Resize an image file on the client using a canvas and return a Blob.
 */
export async function resizeImage(
  file: File,
  maxWidth = 800,
  quality = 0.6
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("no canvas context"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);

      const tryFormat = (type: string, q: number) =>
        new Promise<Blob | null>((res) => {
          canvas.toBlob((b) => res(b), type, q);
        });

      (async () => {
        let blob = await tryFormat("image/avif", quality);
        if (!blob) blob = await tryFormat("image/webp", quality);
        if (!blob) blob = await tryFormat("image/jpeg", quality);
        if (blob) resolve(blob);
        else reject(new Error("toBlob failed"));
      })();
    };
    img.onerror = () => reject(new Error("image load failed"));
    img.src = URL.createObjectURL(file);
  });
}