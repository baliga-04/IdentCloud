import type { ImgHTMLAttributes } from "react";

export default function Image({ alt, src, width, height, className }: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} src={src} width={width} height={height} className={className} loading="lazy" />;
}
