/** Link tokens (?t=) open a karigar's account or confirm page; logs keep the path, not the key. */
export function hideLinkTokens(url: string): string {
  return url.replace(/([?&]t=)[^&#]*/g, '$1[redacted]');
}
