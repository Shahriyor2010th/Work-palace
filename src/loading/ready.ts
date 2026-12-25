/** Settles when the landing page has everything it needs, so the loading page can leave. */
let settle: () => void;
export const landingReady = new Promise<void>((resolve) => { settle = resolve; });
export const reportReady = () => settle();
