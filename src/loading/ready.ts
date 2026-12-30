/** Settles when the landing page has built everything it needs, so the loading page can leave. */
let ready: Promise<void>;
let settle: () => void;
export const expectLanding = () => { ready = new Promise<void>((resolve) => { settle = resolve; }); };
expectLanding();
export const landingReady = () => ready;
export const reportReady = () => settle();
