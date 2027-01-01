import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) return false;
        return count < 2;
      },
    },
  },
});

/**
 * Invalidates every cached query related to orders (customer, vendor, driver and admin views) and dashboards.
 * Query-key convention: order data lives under keys that contain the segment "orders" or "order",
 * dashboards under "dashboard", wallets under "wallet".
 */
export function invalidateOrderData() {
  return queryClient.invalidateQueries({
    predicate: (q) =>
      q.queryKey.some((k) => k === 'orders' || k === 'order' || k === 'dashboard' || k === 'wallet' || k === 'me' || k === 'summary'),
  });
}
