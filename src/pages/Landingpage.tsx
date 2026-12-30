import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react"
import { animate, createTimeline, svg } from "animejs"
import {
  FiArrowRight,
  FiBookmark,
  FiGithub,
  FiLinkedin,
  FiPause,
  FiPlay,
  FiSearch,
  FiZap,
} from "react-icons/fi"
import { Link, useLocation } from "react-router-dom"
import Header from "../components/Header/Header"
import { postVacancyPath } from "../data/account";
import type { Journey } from "../components/River/journey"
import type { River, Scene } from "../components/River/river"
import { featuredJobs } from "../data/jobs"
import Phrase from "../components/Phrase"
import SplitText from "../components/SplitText"
import { useSavedJobs } from "../hooks/useSavedJobs"
import { formatNumber } from "../i18n/translate"
import { coverLanding } from "../loading/page"
import { reportReady } from "../loading/ready"
import { useSettings } from "../settings/SettingsContext"
import { startLandingMotion } from "./landingMotion"
import "./Landingpage.css"

const TOTAL_JOBS = 12480

const fields = [
  { name: "Software Engineering", jobs: 3420 },
  { name: "Data & AI", jobs: 1640 },
  { name: "Product Design", jobs: 1180 },
  { name: "Customer Success", jobs: 1090 },
  { name: "Growth & Marketing", jobs: 920 },
  { name: "Product Management", jobs: 875 },
  { name: "Finance & Operations", jobs: 740 },
  { name: "Cloud & Security", jobs: 630 },
]
const mostJobs = Math.max(...fields.map((field) => field.jobs))

// The shape the cards form beside each job and step. See River/icons.ts
const jobShapes = ["pen", "code", "megaphone"]

const steps = [
  {
    shape: "profile",
    title: "Create your profile",
    description:
      "Add your skills, preferred work model and salary expectations once. No repetitive forms.",
  },
  {
    shape: "target",
    title: "Match with precision",
    description:
      "Filter verified vacancies by tech stack, pay range and remote flexibility.",
  },
  {
    shape: "hired",
    title: "Interview and get hired",
    description:
      "Track every application in real time and talk directly with hiring managers.",
  },
]

const companies = ["Northstar", "VeloPay", "KiteHealth", "Arcadia AI", "BeaconOps", "ClearLedger"]
const ARC_NAMES = 42 // a full circle of names, so the arc never runs out

const comments = [
  {
    name: "Maya Lin",
    role: "Senior Product Designer, Northstar Cloud",
    photo: "photo-1534528741775-53994a69daeb",
    text: "I filtered for remote TypeScript roles with transparent salary bands and had three interviews booked within four days. The status tracker kept me calm the entire time.",
  },
  {
    name: "Carlos Rivera",
    role: "VP of Engineering, VeloPay",
    photo: "photo-1500648767791-00dcc994a43e",
    text: "Publishing our engineering vacancies took five minutes, and the applicant pipeline let our hiring leads shortlist candidates without drowning in spreadsheets.",
  },
]

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

function Landingpage() {
  const [active, setActive] = useState(2)
  const [hovered, setHovered] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const [noRiver, setNoRiver] = useState(false)
  const [builds, setBuilds] = useState(1)
  // The camera journey needs motion and 3D. Without them the sections simply stack.
  const [calm] = useState(reducedMotion)
  const travels = !calm && !noRiver
  const { savedJobs, toggleSaved } = useSavedJobs()
  const { language, t } = useSettings()
  const count = (n: number) => formatNumber(language, n)

  const { hash } = useLocation()
  const main = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const commentSection = useRef<HTMLDivElement>(null)
  const river = useRef<River | null>(null)
  const journey = useRef<Journey | null>(null)
  const wanted = useRef({ active, paused })

  // Nobody sees this page before every part of it is there.
  useLayoutEffect(coverLanding, [builds])

  useEffect(() => {
    let live = true
    const withoutRiver = () => { // plain CSS bars take over
      if (!live) return
      river.current?.dispose()
      river.current = null
      setNoRiver(true)
      reportReady()
    }
    Promise.all([import("../components/River/river"), import("../components/River/journey")])
      .then(([{ createRiver }, { createJourney }]) => {
        if (!live || !canvas.current || !main.current) return
        const all = (selector: string) => [...main.current!.querySelectorAll<HTMLElement>(selector)]
        journey.current = reducedMotion() ? null : createJourney(main.current)
        river.current = createRiver({
          host: canvas.current,
          counts: fields.map((field) => field.jobs),
          total: TOTAL_JOBS,
          bins: all("[data-bin]"),
          scenes: all("[data-shape]").map((section) => ({
            shape: section.dataset.shape as Scene["shape"],
            section,
            slot: section.querySelector<HTMLElement>("[data-slot]"),
          })),
          journey: journey.current,
          reducedMotion: reducedMotion(),
          onFail: withoutRiver,
          onLost: () => { // build it again behind the loading page, but not forever
            if (builds < 3) setBuilds(builds + 1)
            else withoutRiver()
          },
        })
        river.current.setActive(wanted.current.active)
        river.current.setPaused(wanted.current.paused)
      })
      .catch(withoutRiver) // no WebGL
    return () => {
      live = false
      river.current?.dispose()
      river.current = null
    }
  }, [builds])

  // The headline widens into place as the river arrives, then gets underlined.
  useEffect(() => {
    if (!title.current || reducedMotion()) return
    const lines = title.current.querySelectorAll<HTMLElement>(".hero__line")
    const underline = title.current.querySelector("path")
    const load = createTimeline({ defaults: { ease: "outExpo", duration: 800 } })
    lines.forEach((line, i) => load.add(line, { "--wdth": [62, 112] }, i * 100))
    if (underline) load.add(svg.createDrawable(underline), { draw: ["0 0", "0 1"], duration: 500 }, 400)
    return () => { load.revert() }
  }, [language])

  // Headings, numbers and cards come alive as they scroll into view.
  useLayoutEffect(() => {
    if (!main.current || reducedMotion()) return
    return startLandingMotion(main.current, language, () => wanted.current.paused)
  }, [language])

  // Scrolling down through the pinned comments moves them sideways.
  useEffect(() => {
    const section = commentSection.current
    if (!section || reducedMotion()) return
    const slide = () => {
      const { top, height } = section.getBoundingClientRect()
      const scrolled = -top / (height - window.innerHeight)
      section.style.setProperty("--slide", String(Math.min(Math.max(scrolled, 0), 1)))
    }
    slide()
    window.addEventListener("scroll", slide, { passive: true })
    window.addEventListener("resize", slide)
    return () => {
      window.removeEventListener("scroll", slide)
      window.removeEventListener("resize", slide)
    }
  }, [])

  useEffect(() => {
    wanted.current.active = active
    river.current?.setActive(active)
  }, [active])

  // Offices in the tower light up red for the field under the pointer.
  useEffect(() => { river.current?.highlight(hovered) }, [hovered])

  useEffect(() => {
    wanted.current.paused = paused
    river.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [hash])
  // Other pages should open at the top, not at this page's scroll position.
  useEffect(() => () => { window.scrollTo(0, 0) }, [])

  const toggleSave = (id: string, event: MouseEvent<HTMLButtonElement>) => {
    const saving = !savedJobs.includes(id)
    toggleSaved(id)
    const icon = event.currentTarget.querySelector("svg")
    if (saving && icon && !reducedMotion()) {
      animate(icon, { scale: [0.6, 1], duration: 250, ease: "outBack(3)" })
    }
  }

  return (
    <div className={`landing${paused ? " landing--paused" : ""}${noRiver ? " landing--flat" : ""}${travels ? " landing--travels" : ""}`}>
      <Header />

      <main ref={main}>
        <div className="backdrop" aria-hidden="true">
          <div className="backdrop__canvas" ref={canvas} />
        </div>

        <section className="hero wrap" data-shape="river">
          <h1 ref={title} className="hero__title" key={language}>
            <span className="hero__line">
              <Phrase
                text="Find the {work}"
                parts={{
                  work: (
                    <span className="hero__work">
                      {t("work")}
                      <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M4 13 C46 5 88 6 118 9 S170 13 196 6" />
                      </svg>
                    </span>
                  ),
                }}
              />
            </span>{" "}
            <span className="hero__line">{t("you love.")}</span>
          </h1>
          <Link to="/findjobs" className="button button--large">
            <FiSearch size={22} aria-hidden="true" /> {t("Search jobs")}
          </Link>
        </section>

        <section className="sorted wrap" id="fields" data-shape="bins">
          <div className="sorted__head">
            <h2 data-animate="words"><SplitText text={t("Now sorted by field")} /></h2>
          </div>
          <ul className="bars">
            {fields.map((field, i) => (
              <li key={field.name}>
                <Link
                  to={`/findjobs?category=${encodeURIComponent(field.name)}`}
                  className={i === active ? "bar bar--active" : "bar"}
                  onPointerEnter={() => { setActive(i); setHovered(i) }}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => { setActive(i); setHovered(i) }}
                  onBlur={() => setHovered(null)}
                >
                  <span className="bar__track">
                    <span
                      data-bin
                      className="bar__fill"
                      style={{ "--share": field.jobs / mostJobs } as CSSProperties}
                    />
                  </span>
                  <span className="bar__count" data-animate="count" data-count={field.jobs}>{count(field.jobs)}</span>
                  <span className="button bar__name">{t(field.name)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="intro wrap" id="jobs">
          <h2 data-animate="words"><SplitText text={t("Salary first, always")} /></h2>
          <p>
            {t("Three picks from teams hiring this week.")}{" "}
            <Link to="/findjobs" className="text-link">
              {t("See all {count} jobs", { count: count(TOTAL_JOBS) })} <FiArrowRight aria-hidden="true" />
            </Link>
          </p>
        </div>
        {/* The camera flies through a window for each job and stops at this screen. */}
        <div className="jobs">
        {featuredJobs(language).map((job, i) => {
          const saved = savedJobs.includes(job.id)
          return (
            <article
              key={job.id}
              className={`scene pc${i % 2 ? " scene--flip" : ""}`}
              onFocus={() => journey.current?.showJob(i)}
              data-shape={jobShapes[i]}
            >
              <div className="scene__body wrap">
                <div className="scene__text">
                  <p className="scene__figure">{job.salary}</p>
                  <h3>{job.title}</h3>
                  <p className="scene__meta">
                    {job.company}, {job.location}. {job.type}. {t("Posted {when}", { when: job.posted })}.
                  </p>
                  <p className="scene__copy">{job.summary}</p>
                  <div className="scene__actions">
                    <Link to={`/jbdesc?job=${job.id}`} className="button" aria-label={`${t("View this job")}: ${job.title}`}>
                      {t("View this job")} <FiArrowRight aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      className="save"
                      aria-pressed={saved}
                      aria-label={`${t("Save Job")}: ${job.title}`}
                      onClick={(event) => toggleSave(job.id, event)}
                    >
                      <FiBookmark size={20} fill={saved ? "currentColor" : "none"} />
                    </button>
                  </div>
                </div>
                <div className="scene__slot" data-slot aria-hidden="true" />
              </div>
            </article>
          )
        })}
        </div>

        <div className="intro wrap" id="about">
          <h2 data-animate="words"><SplitText text={t("From profile to signed offer")} /></h2>
        </div>
        {/* These rise from behind the reception desk and crumble, see River/journey.ts */}
        <div className="steps">
        <ol className="steps__pin">
          {steps.map((step, i) => (
            <li key={step.title} className="scene step" data-shape={step.shape}>
              <div className="scene__body wrap">
                <div className="scene__text">
                  <span className="scene__number" aria-hidden="true">
                    <SplitText text={String(i + 1)} />
                  </span>
                  <h3><SplitText text={t(step.title)} by="letters" /></h3>
                  <p className="scene__copy"><SplitText text={t(step.description)} by="letters" /></p>
                </div>
                <div className="scene__slot" data-slot aria-hidden="true" />
              </div>
            </li>
          ))}
        </ol>
        </div>

        <section className="proof" data-shape="waves" aria-label={t("TalentFlow in numbers")}>
          <div className="proof__numbers wrap">
            <p className="glass figure-card" data-animate="card" data-tilt><strong data-animate="count" data-count={2140}>{count(2140)}</strong> {t("verified companies hire here")}</p>
            <p className="glass figure-card" data-animate="card" data-tilt><strong data-animate="count" data-count={38900} data-suffix="+">{`${count(38900)}+`}</strong> {t("people have found their job")}</p>
          </div>

          <div className="comments" ref={commentSection}>
            <div className="comments__pin">
              <div className="arc">
                <ul className="arc__ring" aria-label={t("Companies hiring on TalentFlow")}>
                  {Array.from({ length: ARC_NAMES }, (_, i) => (
                    <li
                      key={i}
                      aria-hidden={i >= companies.length}
                      style={{ "--turn": `${(i * 360) / ARC_NAMES}deg` } as CSSProperties}
                    >
                      {companies[i % companies.length]}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="comments__window">
                <div className="comments__track">
                  {comments.map((comment) => (
                    <div className="comments__slide wrap" key={comment.name}>
                      <figure className="glass comment" data-tilt>
                        <blockquote data-animate="quote"><SplitText text={`“${t(comment.text)}”`} /></blockquote>
                        <figcaption>
                          <img
                            src={`https://images.unsplash.com/${comment.photo}?auto=format&fit=crop&w=144&h=144&q=80`}
                            alt="" width="72" height="72"
                          />
                          <span><strong>{comment.name}</strong>{t(comment.role)}</span>
                        </figcaption>
                      </figure>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="scene scene--employers" id="employers" data-shape="briefcase">
          <div className="scene__body wrap">
            <div className="glass employers" data-animate="card" data-tilt>
              <h2 data-animate="words"><SplitText text={t("Put your job in the current")} /></h2>
              <p>
                <Phrase
                  text="Reach {number} vetted engineers, designers and product leaders, and manage every applicant from one dashboard."
                  parts={{ number: <strong data-animate="count" data-count={45000} data-suffix="+">{`${count(45000)}+`}</strong> }}
                />
              </p>
              <div className="employers__actions">
                <Link to={postVacancyPath()} className="button">{t("Post a vacancy")}</Link>
                <Link to="/findjobs" className="button button--quiet">{t("Find a job")}</Link>
              </div>
            </div>
            <div className="scene__slot" data-slot aria-hidden="true" />
          </div>
        </section>

        <button
          type="button"
          className="motion-toggle"
          onClick={() => setPaused(!paused)}
          aria-label={t(paused ? "Play motion" : "Pause motion")}
          title={t(paused ? "Play motion" : "Pause motion")}
        >
          {paused ? <FiPlay size={18} /> : <FiPause size={18} />}
        </button>
      </main>

      <footer className="footer">
        <div className="footer__grid wrap">
          <div>
            <p className="footer__logo"><FiZap aria-hidden="true" /> TalentFlow</p>
            <p>{t("The job marketplace where talent meets transparent teams.")}</p>
          </div>
          <nav aria-label={t("For job seekers")}>
            <h2>{t("For job seekers")}</h2>
            <Link to="/findjobs">{t("Browse vacancies")}</Link>
            <Link to="/sekdash">{t("Candidate dashboard")}</Link>
            <Link to="/#jobs">{t("Featured roles")}</Link>
          </nav>
          <nav aria-label={t("For employers")}>
            <h2>{t("For employers")}</h2>
            <Link to={postVacancyPath()}>{t("Post a vacancy")}</Link>
            <Link to="/emdash">{t("Employer dashboard")}</Link>
            <Link to={postVacancyPath()}>{t("Create company account")}</Link>
          </nav>
          <div>
            <h2>{t("Contact")}</h2>
            <a href="mailto:hello@talentflow.io">hello@talentflow.io</a>
            <p>{t("548 Market St, San Francisco, CA")}</p>
            <p className="footer__social">
              <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer" aria-label="LinkedIn"><FiLinkedin size={20} /></a>
              <a href="https://x.com/" target="_blank" rel="noreferrer" aria-label="X">X</a>
              <a href="https://github.com/" target="_blank" rel="noreferrer" aria-label="GitHub"><FiGithub size={20} /></a>
            </p>
          </div>
          <p className="footer__legal">{t("© 2026 TalentFlow Inc. All rights reserved.")}</p>
        </div>
      </footer>
    </div>
  )
}

export default Landingpage
