# TalentFlow brand: Daylight current

**Voice:** calm, direct and confident, like a friend who knows who's hiring.

**Signature:** a 3D river of 12,480 job cards, one for each open job. It bends around the cursor and runs the whole landing page, reshaping into stacks, icons, waves and a suitcase as the visitor scrolls.

| Color | Hex | Use |
|---|---|---|
| Night water | `#06191e` | Page background |
| Night surface | `#0b262c` | Cards and panels |
| Foam | `#eef9f9` | Text |
| Light teal | `#5ed3d8` | Links |
| Deep teal | `#0b7887` | Main buttons |
| Coral | `#FF6B4A` | Matches and saved items only |
| Window red | `#ff2716` | Tower windows of the category under the cursor only |

**Type:** Anybody for headlines and figures (its width axis is the "flow"), Caveat Brush for the one handwritten word in the main headline, Hanken Grotesk for everything else.

Tokens live in `src/index.css`. Use the variables, not raw values.

**Backdrop:** a live 3D office tower at night, tied to the content. The camera starts at the sign, lights windows red for a hovered category, flies through a window into a different office for each top job (the job is on the PC screen), stops at the reception desk for the three steps, then rises over the city and returns to the entrance. Code in `src/components/River/`: `city.ts` (city, tower, picture quality), `offices.ts` (rooms and lobby), `surfaces.ts` (textures, trees and cars, all made in code), `journey.ts` (camera stops and what the page shows at each), `river.ts` (the job cards). The look is realistic: worn and damp materials, moonlight, warm street lamps, and rooms lit by their own lamps. The logo on the tower stays dim. With reduced motion the sections simply stack over one still view. Text over the city needs the mist, a glass panel or a halo.

**Login and register pages:** a 3D suitcase of 60,000 tiny particles in one color (`--accent`) spins slowly; only light and shadow show its shape. The mouse sweeps the particles along in its direction, then they fly back. With reduced motion it stands still. Code in `src/components/ParticleSuitcase.tsx` and `suitcaseShape.ts`.

**Loading page:** a plain teal 2x2 cube (`#0a98a3`) on soft white (`#efebe2`) turns its layers while the city is built, then falls apart; its color sweeps down and deepens into the night. It shows every time the landing page opens, also from another page of the website, and stays until the city, the fonts and the pictures are all there. Look and words in `index.html`, code in `src/loading/`.

## Dark only, and languages

The site is always dark; there is no switcher. The dark values sit under `[data-theme="dark"]` in `src/index.css`.

English is written in the code. Russian and Uzbek are in `src/i18n/interfaceTexts.ts` and `src/i18n/vacancyTexts.ts`, looked up by the English text. Russian uses Unbounded, Onest and Caveat, because the Latin fonts have no Cyrillic letters.
