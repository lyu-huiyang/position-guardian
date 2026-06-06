/**
 * Next.js startup hook. Prefer IPv4 in DNS resolution: on networks whose IPv6
 * route to some external hosts is dead (e.g. api.telegram.org here), Node
 * fetch's Happy Eyeballs would otherwise stall ~250ms on the dead IPv6 address
 * and intermittently fail. Forcing IPv4-first makes outbound calls (Telegram
 * notify, etc.) reliable and faster. No effect on the demo's core path.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const dns = await import('node:dns');
    dns.setDefaultResultOrder('ipv4first');
  }
}
