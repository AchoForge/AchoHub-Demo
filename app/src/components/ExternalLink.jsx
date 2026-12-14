export const isWebUrl = u => typeof u === 'string' && /^https?:\/\//i.test(u);
export function webHref(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  let candidate = null;
  if (isWebUrl(v)) candidate = v;else if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(v)) candidate = `https://${v}`;
  if (!candidate) return null;
  try {
    return new URL(candidate).hostname ? candidate : null;
  } catch {
    return null;
  }
}
export const linkLabel = href => new URL(href).hostname;
export default function ExternalLink({
  href,
  children
}) {
  if (!isWebUrl(href)) return <span>{children}</span>;
  return <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>;
}
