/**
 * The navigation entry for the current page: the longest `to` that matches the path
 * (exactly, for `end` entries). So /admin/drivers/live picks "Live map", not "Riders",
 * and /vendor/orders/42 still picks "Orders".
 */
export function activeNavItem<T extends { to: string; end?: boolean }>(items: T[], pathname: string): T | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  let best: T | undefined;
  for (const item of items) {
    const hit = path === item.to || (!item.end && path.startsWith(`${item.to}/`));
    if (hit && (!best || item.to.length > best.to.length)) best = item;
  }
  return best;
}
