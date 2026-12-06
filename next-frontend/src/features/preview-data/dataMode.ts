// EDIT BY NADA: Keep the mode selector usable from both Next server routes and client-side adapters.
export function isDevelopmentJsonMode(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_OBSERVER_DATA_PROVIDER !== "backend";
}
