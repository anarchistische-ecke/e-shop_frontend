import React, { useState } from 'react';
import { resolveImageUrl } from '../../utils/product';
import ResponsiveImage, { getResponsiveImageFallback } from './ResponsiveImage';

function CartPhotoImage({ media, src, original, children, ...props }) {
  const [failed, setFailed] = useState(false);
  if (failed) return children;

  // ResponsiveImage retries the original when a generated size is missing.
  function handleError({ currentTarget }) {
    const failedUrl = currentTarget.currentSrc || currentTarget.getAttribute('src');
    if (failedUrl === original || (!currentTarget.currentSrc && currentTarget.src === original)) {
      setFailed(true);
    }
  }

  return <ResponsiveImage media={media} src={src} onError={handleError} {...props} />;
}

export default function CartPhoto({ item, children = null, ...props }) {
  const media = item?.imageMedia;
  const src = item?.imageUrl;
  const fallback = getResponsiveImageFallback(media, src);
  if (!fallback) return children;
  const original = resolveImageUrl(media?.originalUrl || src || media?.url || fallback);
  return (
    <CartPhotoImage key={JSON.stringify([fallback, original])} media={media} src={src} original={original} {...props}>
      {children}
    </CartPhotoImage>
  );
}
