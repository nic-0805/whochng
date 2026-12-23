import { useEffect, useState } from 'react';

/**
 * Make an image ahead of time. iPhones only open the share menu straight after a tap, so the
 * picture has to be ready before the button is pressed.
 *
 * `make` should be memoised; a new function means a new image.
 */
export function useImage(make: () => Promise<Blob>): { blob: Blob; url: string } | null {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    let current = true;
    make().then(
      // The previous image stays up until its replacement is ready, so it doesn't flicker.
      (blob) => current && setImage({ blob, url: URL.createObjectURL(blob) }),
      () => {}, // No image; the buttons stay disabled and everything else still works.
    );
    return () => {
      current = false;
    };
  }, [make]);
  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image]);
  return image;
}
