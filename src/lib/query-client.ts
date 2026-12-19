import { QueryClient } from "@tanstack/react-query";

/**
 * Shared React Query configuration.
 *
 * Keep cached data available between route changes. Realtime subscriptions and
 * query-specific polling handle live game updates; a global timer would poll
 * every mounted query and create unnecessary background traffic.
 */
export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 2 * 60_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: true,
        retry: 1,
      },
    },
  });
}
