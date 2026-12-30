// The first code of the website: puts the loading page to work, then fetches everything else.
import "@fontsource-variable/anybody/wdth.css";
import { landingReady } from "./ready";
import type { FromCube, ToCube } from "./cube";

const LONGEST = 25000; // never keep anyone waiting longer than this, in milliseconds
const SCROLL_KEYS = [" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
const root = document.documentElement;
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

const rgb = (name: string): [number, number, number] => {
  const hex = getComputedStyle(root).getPropertyValue(name).trim();
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
};

/** Resolves once frames arrive on time again: the first full pictures of the city are heavy. */
async function steady() {
  const until = performance.now() + 1500;
  let good = 0, before = performance.now();
  while (good < 10 && performance.now() < until) {
    await Promise.race([new Promise(requestAnimationFrame), wait(200)]);
    const now = performance.now();
    good = now - before < 45 ? good + 1 : 0;
    before = now;
  }
}

function startLoading(page: HTMLElement) {
  const site = document.getElementById("root")!;
  site.inert = true;
  const hold = (event: Event) => {
    if (!(event instanceof KeyboardEvent) || SCROLL_KEYS.includes(event.key)) event.preventDefault();
  };
  const holding = ["wheel", "touchmove", "keydown"];
  holding.forEach((type) => window.addEventListener(type, hold, { passive: false }));
  const release = () => {
    holding.forEach((type) => window.removeEventListener(type, hold));
    site.inert = false;
    delete root.dataset.covered;
  };

  let cube: Worker | null = null;
  const size = () => ({ width: innerWidth, height: innerHeight, density: Math.min(devicePixelRatio, 1.5) });
  const resize = () => cube?.postMessage({ size: size() } satisfies ToCube);
  const remove = () => {
    release();
    window.removeEventListener("resize", resize);
    cube?.terminate();
    page.remove();
  };
  // Without the cube (no 3D, or less motion wanted) the page simply fades out.
  const fade = () => {
    page.classList.add("loading--gone");
    setTimeout(remove, 300);
  };

  let finished = false;
  const canvas = page.querySelector("canvas")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!calm && "transferControlToOffscreen" in canvas) {
    const giveUp = () => {
      cube?.terminate();
      cube = null;
      page.classList.remove("loading--cube");
      if (finished) fade();
    };
    try {
      cube = new Worker(new URL("./cube.ts", import.meta.url), { type: "module" });
      cube.onerror = giveUp;
      cube.onmessage = ({ data }: MessageEvent<FromCube>) => {
        if (data === "started") page.classList.add("loading--cube");
        else if (data === "finishing") page.classList.add("loading--finishing");
        else if (data === "leaving") release();
        else if (data === "done") remove();
        else giveUp();
      };
      const offscreen = canvas.transferControlToOffscreen();
      const start: ToCube = {
        canvas: offscreen, size: size(), color: rgb("--loading-cube"), paper: rgb("--loading-paper"),
      };
      cube.postMessage(start, [offscreen]);
      window.addEventListener("resize", resize);
    } catch {
      giveUp();
    }
  }

  // Someone who goes back to another page should not wait for the city.
  const left = new Promise<void>((resolve) => {
    window.addEventListener("popstate", () => { if (location.pathname !== "/") resolve(); });
  });
  Promise.race([landingReady.then(steady), left, wait(LONGEST)]).then(() => {
    finished = true;
    if (cube) cube.postMessage({ finish: true } satisfies ToCube);
    else fade();
  });
}

const page = document.getElementById("loading");
if (page && root.dataset.covered !== undefined) startLoading(page);
else page?.remove();
import("../main");
// The page that is being opened is fetched side by side with the rest, not after it.
({
  "/": () => {
    import("../pages/Landingpage");
    import("../components/River/river");
    import("../components/River/journey");
  },
  "/findjobs": () => { import("../pages/Findjobs"); import("../i18n/interfaceTexts"); import("../i18n/vacancyTexts"); },
  "/jbdesc": () => { import("../pages/JobDescriptionPage"); },
  "/login": () => { import("../pages/LoginPage"); },
  "/register": () => { import("../pages/RegistrationPage"); },
  "/emdash": () => { import("../pages/EmployerDashboard"); },
  "/sekdash": () => { import("../pages/JobSeekerDashboard"); },
} as Record<string, () => void>)[location.pathname]?.();
