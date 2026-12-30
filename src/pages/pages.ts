import { lazy } from "react"
import { loadTexts } from "../i18n/translate"
import { landingReady } from "../loading/ready"

// Every page is a file of its own, so opening one does not download all the others.
const files = {
  landing: () => import("./Landingpage"),
  // The search finds jobs in every language, so it needs the translations too.
  jobs: async () => {
    const [page] = await Promise.all([import("./Findjobs"), loadTexts()])
    return page
  },
  job: () => import("./JobDescriptionPage"),
  login: () => import("./LoginPage"),
  register: () => import("./RegistrationPage"),
  employer: () => import("./EmployerDashboard"),
  seeker: () => import("./JobSeekerDashboard"),
}

export const Landingpage = lazy(files.landing)
export const Findjobs = lazy(files.jobs)
export const JobDescriptionPage = lazy(files.job)
export const LoginPage = lazy(files.login)
export const RegistrationPage = lazy(files.register)
export const EmployerDashboard = lazy(files.employer)
export const JobSeekerDashboard = lazy(files.seeker)

/** Fetches the other pages once this one has settled, so moving to them feels instant. */
export const fetchPages = () => {
  const settled = location.pathname === "/" ? landingReady() : Promise.resolve()
  settled.then(() => {
    setTimeout(() => Object.values(files).forEach((file) => { file().catch(() => {}) }), 2500)
  })
}
