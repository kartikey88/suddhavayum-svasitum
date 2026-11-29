export {};

declare global {
  interface Window {
    __cspViolations?: Array<{
      directive: string;
      blockedURI: string;
    }>;
  }
}
