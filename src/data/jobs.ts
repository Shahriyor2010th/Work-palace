import { formatDate, formatDaysAgo, translate, translateCity, type Language } from "../i18n/translate";
import { companies, employerVacancies, type Vacancy } from "./data.js";
import { deadlineOf, findVacancy, openVacancies } from "./published";
import { locationText, salaryText } from "./search";

/** Everything the details page shows, already in the chosen language. */
export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  salary: string;
  posted: string;
  /** One sentence for the landing page. */
  summary: string;
  level: string;
  deadline: string;
  industry: string;
  companyMeta: string;
  about: string;
  overview: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  /** Written by the employer; otherwise the page shows the standard perks. */
  benefits?: string[];
}

/** Shown on the details page when no job is named in the address. */
const DEFAULT_ID = "senior-frontend-engineer";
const FEATURED_IDS = ["senior-product-designer", "staff-frontend-engineer", "product-marketing-lead"];

type WrittenTexts = Partial<
  Pick<Job, "level" | "about" | "overview" | "responsibilities" | "requirements" | "skills">
>;

/** Longer texts for these vacancies, instead of the shared ones below. */
const writtenTexts: Record<string, WrittenTexts> = {
  "senior-frontend-engineer": {
    level: "Senior (5+ yrs)",
    about: "Northstar Cloud builds real-time observability and telemetry tools for modern engineering teams. Backed by Series B funding, our 110-person distributed team processes over 40 billion events daily with a focus on speed, clarity, and developer happiness.",
    overview: "We are looking for a Senior Frontend Engineer to lead architecture and product delivery for our core analytics workspace. You will partner closely with product designers and backend engineers to craft responsive dashboards, query builders, and reusable TypeScript components.",
    responsibilities: [
      "Architect modular React 19 and TypeScript interfaces for high-density telemetry visualizations.",
      "Collaborate with design to evolve our internal component library and WCAG AA accessibility standards.",
      "Optimize client-side rendering performance for large datasets using virtualization and smart caching.",
      "Mentor mid-level engineers through thoughtful code reviews and architecture RFCs.",
    ],
    requirements: [
      "5+ years of production experience building complex web applications with React and TypeScript.",
      "Strong command of modern CSS, Tailwind CSS, semantic HTML, and browser performance profiling.",
      "Experience designing state management patterns and resilient REST/GraphQL API integrations.",
      "Clear written communication skills suited for a remote-first engineering culture.",
    ],
    skills: ["React", "TypeScript", "Tailwind CSS", "Design Systems", "GraphQL", "Accessibility (WCAG)"],
  },
  "senior-product-designer": {
    about: "Northstar Cloud builds real-time observability and telemetry tools for modern engineering teams. Backed by Series B funding, our 110-person distributed team processes over 40 billion events daily with a focus on speed, clarity, and developer happiness.",
    overview: "We are looking for a Senior Product Designer to own our design system and the analytics workflows developers use every day. You will work with product managers and engineers from first sketch to shipped feature.",
    responsibilities: [
      "Lead the design of analytics workflows, from early research to final interface.",
      "Grow our design system with clear patterns, tokens and documentation.",
      "Run regular interviews and usability tests with developers.",
      "Work side by side with engineers to ship accessible, polished features.",
    ],
    requirements: [
      "5+ years designing complex web products.",
      "A portfolio that shows both systems thinking and visual craft.",
      "Experience building or maintaining a design system.",
      "Clear written communication suited to a remote-first team.",
    ],
    skills: ["Figma", "Design Systems", "Prototyping", "User Research", "Data Visualization", "Accessibility (WCAG)"],
  },
  "staff-frontend-engineer": {
    level: "Staff (8+ yrs)",
    about: "VeloPay moves business payments across more than 30 countries. Over 4,000 finance teams use its treasury dashboards to see and control their money in real time.",
    overview: "We are looking for a Staff Frontend Engineer to set the technical direction of our treasury dashboards. You will keep them fast and dependable while finance teams work with live data.",
    responsibilities: [
      "Own the frontend architecture of our React and TypeScript dashboards.",
      "Keep live, data-heavy screens fast and reliable.",
      "Set standards for testing, accessibility and performance.",
      "Guide engineers across several product teams.",
    ],
    requirements: [
      "8+ years building web applications, including large React codebases.",
      "Deep TypeScript knowledge and strong performance skills.",
      "Experience leading technical decisions across teams.",
      "Able to work from our New York office part of the week.",
    ],
    skills: ["React", "TypeScript", "Architecture", "Web Performance", "Testing", "Mentoring"],
  },
  "product-marketing-lead": {
    level: "Lead (6+ yrs)",
    about: "KiteHealth runs a digital care platform that helps patients and care teams stay in touch between visits.",
    overview: "We are looking for a Product Marketing Lead to own how our platform is explained, launched and remembered. You will turn product work into stories that care teams and patients understand.",
    responsibilities: [
      "Own positioning and messaging for the care platform.",
      "Plan and run launch campaigns with product and sales.",
      "Find and tell customer stories.",
      "Measure what works and share it with the team.",
    ],
    requirements: [
      "6+ years in product marketing.",
      "A record of successful product launches.",
      "Excellent writing and storytelling skills.",
      "Experience in healthcare or another regulated industry is a plus.",
    ],
    skills: ["Positioning", "Go-to-Market", "Storytelling", "Campaigns", "Customer Research", "Analytics"],
  },
};

// What the work and the requirements look like in each category.
const categoryDetails: Record<string, { responsibilities: string[]; requirements: string[] }> = {
  "Software Engineering": {
    responsibilities: [
      "Design, build and maintain features from first idea to release.",
      "Write clear, tested code and review the work of teammates.",
      "Work with designers and product managers to choose simple solutions.",
    ],
    requirements: [
      "Good knowledge of testing, version control and code review.",
      "Able to explain technical choices in plain words.",
    ],
  },
  "Product Design": {
    responsibilities: [
      "Turn research and business goals into clear, useful designs.",
      "Share sketches and prototypes early and improve them with feedback.",
      "Work with engineers until the finished result matches the design.",
    ],
    requirements: [
      "A portfolio that shows how you think, not only the final screens.",
      "Comfortable giving and receiving honest feedback.",
    ],
  },
  "Data & AI": {
    responsibilities: [
      "Turn open questions into data work with a clear answer.",
      "Check the quality of data and results before others rely on them.",
      "Explain findings to people who do not work with data.",
    ],
    requirements: [
      "Solid understanding of statistics and data quality.",
      "Careful, well-documented way of working.",
    ],
  },
  "Customer Success": {
    responsibilities: [
      "Build trust with customers and understand what they need.",
      "Solve problems quickly and follow up until they are fixed.",
      "Share what customers say with the product team.",
    ],
    requirements: [
      "Friendly, clear communication in writing and on calls.",
      "Well organized, even on busy days.",
    ],
  },
  "Growth & Marketing": {
    responsibilities: [
      "Plan and deliver campaigns with clear goals.",
      "Measure results and decide what to do more or less of.",
      "Work with design, product and sales to tell one story.",
    ],
    requirements: [
      "Strong writing skills and an eye for detail.",
      "Comfortable using numbers to make decisions.",
    ],
  },
  "Product Management": {
    responsibilities: [
      "Talk to users often and turn what you learn into priorities.",
      "Keep the roadmap clear and explain the reasons behind it.",
      "Work with design and engineering from idea to launch.",
    ],
    requirements: [
      "Able to make decisions with incomplete information.",
      "Clear communication with technical and non-technical teams.",
    ],
  },
  "Finance & Operations": {
    responsibilities: [
      "Keep records accurate and processes running on time.",
      "Find slow or manual work and make it simpler.",
      "Give teams the numbers they need to make good decisions.",
    ],
    requirements: [
      "Accurate, organized and careful with confidential information.",
      "Confident with spreadsheets and business software.",
    ],
  },
  "Cloud & Security": {
    responsibilities: [
      "Keep systems secure, available and well documented.",
      "Automate repeated work and remove weak points.",
      "Take part in incident response and learn from every incident.",
    ],
    requirements: [
      "Good understanding of networks, operating systems and access control.",
      "Calm and methodical under pressure.",
    ],
  },
};

const experience: Record<Vacancy["experienceLevel"], [level: string, requirement: string]> = {
  "Entry / Junior": ["Entry (0–2 yrs)", "Up to 2 years of experience. We welcome people starting their career."],
  "Mid-Level": ["Mid-Level (3+ yrs)", "3+ years of experience in a similar role."],
  "Senior / Staff": ["Senior (5+ yrs)", "5+ years of experience, including leading projects or people."],
};

/** The skills a job asks for, exactly as its details page lists them. */
export const requiredSkills = (vacancy: Vacancy): string[] =>
  (vacancy.id === DEFAULT_ID ? undefined : writtenTexts[vacancy.id]?.skills) ?? vacancy.skills;

const toJob = (vacancy: Vacancy, language: Language, written: WrittenTexts = {}): Job => {
  const t = (text: string, values?: Record<string, string | number>) => translate(language, text, values);
  const all = (texts: string[]) => texts.map((text) => t(text));

  const company = Object.hasOwn(companies, vacancy.company) ? companies[vacancy.company] : undefined;
  const details = categoryDetails[vacancy.category];
  const [level, requirement] = experience[vacancy.experienceLevel];
  const requirements = written.requirements ?? vacancy.requirements;
  return {
    id: vacancy.id,
    title: t(vacancy.title),
    company: vacancy.company,
    location: locationText(vacancy, language),
    type: t(vacancy.employmentType),
    salary: salaryText(vacancy, language),
    posted: formatDaysAgo(language, vacancy.postedDaysAgo),
    summary: t(vacancy.description),
    level: t(written.level ?? level),
    deadline: formatDate(language, deadlineOf(vacancy)),
    industry: company
      ? `${t(company.industry)} · ${t("{count} employees", { count: company.employees })}`
      : t(vacancy.category),
    companyMeta: company
      ? `${translateCity(language, company.headquarters)} · ${t("Verified Employer")}`
      : t("New on TalentFlow"),
    about: written.about
      ? t(written.about)
      : company
        ? t(company.about)
        : t("{company} is hiring on TalentFlow.", { company: vacancy.company }),
    overview: t(written.overview ?? vacancy.description),
    responsibilities: all(
      written.responsibilities ?? vacancy.responsibilities ?? details?.responsibilities ?? []
    ),
    requirements: requirements
      ? all(requirements)
      : [
          t(requirement),
          t("Working knowledge of: {skills}.", { skills: all(vacancy.skills.slice(0, 3)).join(", ") }),
          ...all(details?.requirements ?? []),
        ],
    skills: all(written.skills ?? vacancy.skills),
    benefits: vacancy.benefits && all(vacancy.benefits),
  };
};

/** Undefined when the vacancy does not exist, for example because it was deleted. */
export const findJob = (id: string | null, language: Language): Job | undefined => {
  if (!id) {
    const vacancy = employerVacancies.find((item) => item.id === DEFAULT_ID);
    return vacancy && toJob(vacancy, language, writtenTexts[DEFAULT_ID]);
  }
  const vacancy = findVacancy(id);
  // An employer can edit the default vacancy, so there only their own words count.
  return vacancy && toJob(vacancy, language, id === DEFAULT_ID ? undefined : writtenTexts[id]);
};

/** The three picks on the landing page. */
export const featuredJobs = (language: Language): Job[] =>
  FEATURED_IDS.flatMap((id) => findJob(id, language) ?? []);

/** Other vacancies in the same category, the ones sharing most skills first. */
export const similarJobs = (id: string, amount: number): Vacancy[] => {
  const vacancies = openVacancies();
  const current = findVacancy(id);
  if (!current) return vacancies.slice(0, amount);
  const shared = (item: Vacancy) =>
    item.skills.filter((skill) => current.skills.includes(skill)).length;
  return vacancies
    .filter((item) => item.id !== id && item.category === current.category)
    .sort((a, b) => shared(b) - shared(a))
    .slice(0, amount);
};
