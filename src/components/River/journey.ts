import { DESK, OFFICES, SCREEN } from "./offices";

/**
 * The camera's trip through the landing page: street, tower, three offices,
 * the reception desk, the skyline and back to the entrance.
 */
export interface Shot {
  angle: number;  // degrees around the tower, always growing
  radius: number; // meters from its center
  y: number;      // meters above the street
  look: number;   // height it looks at
  fov: number;
  shift: number;  // moves the picture sideways on wide screens, -1 to 1
  lift: number;   // moves the picture up or down, -1 to 1
  left: number;   // mist behind text on the left, 0 to 1
  veil: number;   // mist everywhere
  sway: number;   // how much the camera drifts and follows the pointer, 0 to 1
}
/** A shot and how far (in pixels) the page still has to scroll to reach it. */
export interface Stop { top: number; shot: Shot }

export interface Box { x: number; y: number; size: number }
/** What the camera sees after it moved. */
export interface View {
  width: number;
  height: number;
  screens: {
    matrix: string;   // CSS transform that lays a page element onto the computer screen
    distance: number; // meters from the camera; negative behind it
    icon: Box;        // where the cards form their icon, in the cards' own units
  }[];
  deskLine: number; // where the top of the reception desk is, in pixels from the top
}

export interface Journey {
  /** `drift`: how many pixels the camera is behind the page. */
  stops(drift: number, reading: number): Stop[];
  update(view: View, drift: number): void;
  /** How far the cards are into the shape of a scene, or null to follow its section. */
  progress(shape: string): number | null;
  icon(shape: string): Box | null;
  /** Below this line the cards are hidden by the reception desk. */
  cardLimit(): number | null;
  /** Scrolls to a job, for people who move through the page with the keyboard. */
  showJob(index: number): void;
}

const NARROW = 860;
const JOB_SHAPES = ["pen", "code", "megaphone"];
const STEP_SHAPES = ["profile", "target", "hired"];
const ARRIVE = 0.7; // part of the steps section spent on the way to the desk
const STEPS_LENGTH = ARRIVE + STEP_SHAPES.length;

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const view: Shot = {
  angle: 0, radius: 100, y: 40, look: 80, fov: 48, shift: 0, lift: 0, left: 0, veil: 0, sway: 1,
};

/** The size of a job's page in pixels. It is scaled to fit the computer screen. */
export const pageSize = (wide: boolean) => (wide ? { width: 1120, height: 706 } : { width: 350, height: 550 });

/** How far from the computer screen the camera stops, so its page fills the window. */
export const readingDistance = (width: number, height: number, fov: number) => {
  const screen = width >= NARROW ? SCREEN.wide : SCREEN.narrow;
  const pixels = Math.min(width * 0.9, ((height - 130) * screen.width) / screen.height);
  return ((height / pixels) * screen.width) / 2 / Math.tan((fov * Math.PI) / 360);
};

export function createJourney(root: HTMLElement): Journey {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const hero = find(".hero");
  const fields = find(".sorted");
  const jobs = find(".jobs");
  const steps = find(".steps");
  const numbers = find(".proof__numbers");
  const comments = find(".comments");
  const employers = find(".scene--employers");
  const pages = [...root.querySelectorAll<HTMLElement>(".pc")];
  const stepItems = [...root.querySelectorAll<HTMLElement>(".step")].map((item) => ({
    item,
    text: item.querySelector<HTMLElement>(".scene__text")!,
    slot: item.querySelector<HTMLElement>(".scene__slot")!,
    // Every letter falls a little differently, but always the same way.
    letters: [...item.querySelectorAll<HTMLElement>("[data-piece]")].map((letter, i, all) => ({
      letter,
      start: (i / all.length) * 0.62 + ((i * 37) % 17) / 17 * 0.12,
      turn: (((i * 53) % 31) / 31 - 0.5) * 420,
      slide: (((i * 29) % 23) / 23 - 0.5) * 90,
    })),
    shown: -1,
    fallen: -1,
  }));

  const icons: (Box | null)[] = JOB_SHAPES.map(() => null);
  let limit: number | null = null;

  const top = (element: HTMLElement, drift = 0) => element.getBoundingClientRect().top + drift;
  const jobLength = () => (jobs.offsetHeight - window.innerHeight) / OFFICES.length;
  const stepLength = () => (steps.offsetHeight - window.innerHeight) / STEPS_LENGTH;
  /** 0 when the first job starts, 1 at the second, and so on. */
  const jobAt = (drift = 0) => -top(jobs, drift) / jobLength();
  /** 0 when the first step starts to rise from behind the desk. */
  const stepAt = (drift = 0) => -top(steps, drift) / stepLength() - ARRIVE;

  return {
    stops(drift, reading) {
      const screen = window.innerHeight;
      const stops: Stop[] = [];
      const add = (at: number, shot: Partial<Shot>) => stops.push({ top: at, shot: { ...view, ...shot } });

      add(top(hero, drift), { angle: 24, radius: 112, y: 2.4, look: 96, shift: 0.42, fov: 54, left: 0.6 });
      add(top(fields, drift), { angle: 56, radius: 112, y: 40, look: 92, shift: 0.1, left: 0.25, veil: 0.14 });

      const [first, job] = [top(jobs, drift), jobLength()];
      OFFICES.forEach((office, i) => {
        const y = office.floor + SCREEN.y;
        const at = (part: number, shot: Partial<Shot>) =>
          add(first + (i + part) * job, { angle: office.angle, y, look: y, sway: 0.1, ...shot });
        const near = SCREEN.radius + reading;
        at(0, { radius: 42, y: y + 3, sway: 0.6 });
        at(0.18, { radius: 21 });
        at(0.36, { radius: near + reading * 0.16, angle: office.angle - 0.2, lift: -0.06, sway: 0.03 });
        at(0.64, { radius: near, angle: office.angle + 0.2, lift: -0.06, sway: 0.03 });
        at(0.74, { radius: 21 });
        const next = OFFICES[i + 1];
        at(0.87, {
          angle: office.angle + 44, radius: 47, sway: 0.6,
          y: next ? (y + next.floor) / 2 : y * 0.7, look: next ? (y + next.floor) / 2 : y * 0.8,
        });
      });

      const [desk, step] = [top(steps, drift), stepLength()];
      add(desk - screen * 0.55, { angle: 338, radius: 72, y: 22, look: 30, fov: 50, left: 0.2 });
      add(desk, { angle: 358, radius: 52, y: 3.4, look: 6, fov: 50, sway: 0.4, left: 0.1 });
      add(desk + step * 0.38, { angle: 359.5, radius: 28, y: 2.5, look: 2.4, sway: 0.1 });
      add(desk + step * ARRIVE, { angle: 359.6, radius: DESK.camera, y: 2.25, look: 2.2, sway: 0.05, left: 0.3 });
      add(desk + step * STEPS_LENGTH, { angle: 360.4, radius: DESK.camera - 0.7, y: 2.2, look: 2.15, sway: 0.05, left: 0.3 });

      const count = top(numbers, drift);
      add(count - screen * 0.62, { angle: 361, radius: 34, y: 3.6, look: 7, fov: 50, sway: 0.4 });
      add(count, { angle: 374, radius: 172, y: 248, look: 122, fov: 50 });
      const talk = top(comments, drift);
      add(talk, { angle: 388, radius: 184, y: 224, look: 108 });
      add(talk + comments.offsetHeight - screen, { angle: 414, radius: 134, y: 104, look: 80, shift: 0.1, fov: 46 });
      const last = top(employers, drift);
      add(last, { angle: 440, radius: 74, y: 8, look: 30, shift: 0.4, fov: 52, left: 0.2 });
      add(last + employers.offsetHeight, { angle: 456, radius: 60, y: 3.5, look: 22, shift: 0.35, fov: 54, left: 0.2 });
      return stops;
    },

    update({ width, screens, deskLine }, drift) {
      // The jobs are ordinary page elements, laid onto the computers in the offices.
      screens.forEach(({ matrix, distance, icon }, i) => {
        const page = pages[i];
        const near = distance > 0 ? 1 - smooth(4.5, 8, distance) : 0;
        page.style.opacity = near.toFixed(3);
        page.classList.toggle("pc--open", distance > 0 && distance < 2.2);
        if (near > 0) page.style.transform = matrix;
        // Between offices the cards travel along with the camera.
        const away = distance > 0 ? smooth(1.2, 4.6, distance) : 1;
        const free = width >= NARROW ? { x: 3.5, y: -1.7, size: 2.3 } : { x: 0, y: -2.2, size: 1.7 };
        icons[i] = {
          x: icon.x + (free.x - icon.x) * away,
          y: icon.y + (free.y - icon.y) * away,
          size: icon.size + (free.size - icon.size) * away,
        };
      });

      const at = stepAt(drift);
      const pinned = top(steps) <= 1 && at < STEP_SHAPES.length;
      limit = at > -0.12 && pinned ? deskLine : null;
      if (at < -1.6 || at > STEP_SHAPES.length + 1.2) return;
      steps.style.setProperty("--desk", `${deskLine.toFixed(1)}px`);
      const slotRise = at < -0.12 ? 1.6 : 1 - smooth(0, 0.34, at);
      stepItems.forEach((step, i) => {
        step.slot.style.transform = `translateY(${(slotRise * deskLine).toFixed(1)}px)`;
        const shown = 1 - smooth(i, i + 0.34, at);
        if (shown !== step.shown) {
          step.shown = shown;
          step.text.style.transform = `translateY(${(shown * deskLine).toFixed(1)}px)`;
          step.item.style.visibility = shown === 1 ? "hidden" : "visible";
        }
        const fallen = clamp((at - i - 0.62) / 0.4);
        if (fallen === step.fallen) return;
        step.fallen = fallen;
        step.letters.forEach(({ letter, start, turn, slide }) => {
          const t = clamp((fallen - start) / 0.26);
          letter.style.transform = t
            ? `translate(${(slide * t).toFixed(1)}px, ${(t * t * deskLine * 1.1).toFixed(1)}px) rotate(${(turn * t).toFixed(1)}deg)`
            : "";
        });
        if (fallen === 1) step.item.style.visibility = "hidden";
        else if (shown < 1) step.item.style.visibility = "visible";
      });
    },

    progress(shape) {
      const job = JOB_SHAPES.indexOf(shape);
      if (job === 0) return clamp((jobAt() + 0.25) / 0.45);
      if (job > 0) return clamp((jobAt() - job + 0.32) / 0.5);
      const step = STEP_SHAPES.indexOf(shape);
      if (step === 0) return clamp((jobAt() - 2.72) / 0.5);
      if (step > 0) return clamp((stepAt() - step + 0.2) / 0.45);
      return null;
    },
    icon: (shape) => icons[JOB_SHAPES.indexOf(shape)] ?? null,
    cardLimit: () => limit,

    showJob(index) {
      const away = top(jobs) + (index + 0.5) * jobLength();
      // Already being read there: a click on the page must not move it.
      if (Math.abs(away) < jobLength() * 0.3) return;
      window.scrollTo(0, window.scrollY + away);
    },
  };
}
