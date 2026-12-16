export const supportImageMimes: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];
export const supportImageCount = 3;
export const supportImageBytes = 5 * 1024 * 1024;

export function withSupportImages(fields: Record<string, string>, images: readonly File[]) {
  if (!images.length) return fields;

  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  for (const file of images) form.append('files[]', file);
  return form;
}
