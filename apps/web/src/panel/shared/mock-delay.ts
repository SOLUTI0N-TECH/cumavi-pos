/** Simulated latency of the mock repositories, so loading states are visible. */
export function mockDelay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
