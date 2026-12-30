// The loading page: covers the landing page until every part of it is there.
import { expectLanding, landingReady } from "./ready";
import type { FromCube, ToCube } from "./cube";

// Only for when something broke without a word: seconds of looking at the loading page.
const LONGEST = 120;
const SCROLL_KEYS = [" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
const WORDS: Record<string, string> = { en: "Loading", ru: "Загрузка", uz: "Yuklanmoqda" }; // as in index.html
const root = document.documentElement;
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

const rgb = (name: string): [number, number, number] => {
  const hex = getComputedStyle(root).getPropertyValue(name).trim();
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
};

/** Resolves when the city, all fonts and all pictures are there. One that cannot be loaded is not waited for. */
async function everything() {
  await landingReady();
  const site = document.getElementById("root")!;
  site.getBoundingClientRect(); // the browser now knows which fonts the page needs
  await Promise.all([document.fonts.ready, ...[...site.querySelectorAll("img")].map((image) => image.decode().catch(() => {}))]);
}

/** Resolves after LONGEST. Time in a hidden tab does not count: browsers slow the work down there. */
const patience = (over: AbortSignal) => new Promise<void>((resolve) => {
  let seconds = 0;
  const timer = setInterval(() => {
    if (document.hidden || ++seconds < LONGEST) return;
    clearInterval(timer);
    resolve();
  }, 1000);
  over.addEventListener("abort", () => clearInterval(timer));
});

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

interface Loading { finished: boolean; remove(): void }

function startLoading(page: HTMLElement): Loading {
  const state: Loading = { finished: false, remove: () => remove() };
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
  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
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

  const canvas = page.querySelector("canvas")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!calm && "transferControlToOffscreen" in canvas) {
    const giveUp = () => {
      cube?.terminate();
      cube = null;
      page.classList.remove("loading--cube");
      if (state.finished) fade();
    };
    try {
      cube = new Worker(new URL("./cube.ts", import.meta.url), { type: "module" });
      cube.onerror = giveUp;
      cube.onmessage = ({ data }: MessageEvent<FromCube>) => {
        // The page keeps its own background until now: the first pictures of the cube can come late.
        if (data === "finishing") page.classList.add("loading--cube", "loading--finishing");
        else if (data === "leaving") release();
        else if (data === "done") remove();
        else if (data === "failed") giveUp();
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

  const gone = new AbortController();
  // Someone who goes back to another page should not wait for the city.
  const left = new Promise<void>((resolve) => {
    window.addEventListener("popstate", () => { if (location.pathname !== "/") resolve(); }, { signal: gone.signal });
  });
  Promise.race([everything().then(steady), left, patience(gone.signal)]).then(() => {
    gone.abort();
    state.finished = true;
    if (cube) cube.postMessage({ finish: true } satisfies ToCube);
    else fade();
  });
  return state;
}

const first = document.getElementById("loading")!;
const fresh = first.cloneNode(true) as HTMLElement; // a canvas can be used only once
let current: Loading | null = null;

/** When the website opens: the loading page is already on the screen if the page needs it. */
export function openWebsite() {
  if (root.dataset.covered !== undefined) current = startLoading(first);
  else first.remove();
}

/** When the landing page is reached from another page of the website: its city has to be built again. */
export function coverLanding() {
  if (current && !current.finished) return; // still covered
  current?.remove();
  const page = fresh.cloneNode(true) as HTMLElement;
  page.querySelector("span")!.textContent = WORDS[root.lang] ?? WORDS.en;
  page.hidden = false;
  root.dataset.covered = "";
  document.body.prepend(page);
  expectLanding();
  current = startLoading(page);
}
