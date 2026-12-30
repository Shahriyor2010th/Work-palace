// The first code of the website: puts the loading page to work, then fetches everything else.
import "@fontsource-variable/anybody/wdth.css";
import { openWebsite } from "./page";

openWebsite();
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
