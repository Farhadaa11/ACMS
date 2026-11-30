/** Decode and re-encode untrusted media; never return the original bytes on decoder failure. */
export async function optimizeMediaImage(
  input: Buffer,
  loadSharp: () => Promise<any>,
): Promise<{ data: Buffer; width: number; height: number }> {
  const sharp = await loadSharp();
  const result = await sharp(input, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  if (!result || !Buffer.isBuffer(result.data) || result.data.length < 1 ||
      !Number.isInteger(result.info?.width) || !Number.isInteger(result.info?.height) ||
      result.info.width < 1 || result.info.height < 1) {
    throw new Error('Image decoder returned an invalid transformed image.');
  }
  return { data: result.data, width: result.info.width, height: result.info.height };
}
