import { Route, Routes } from "react-router-dom"
import Landingpage from "./pages/Landingpage"
import Findjobs from "./pages/Findjobs"
import LoginPage from "./pages/LoginPage"
import RegistrationPage from "./pages/RegistrationPage"
import EmployerDashboard from "./pages/EmployerDashboard"
import JobSeekerDashboard from "./pages/JobSeekerDashboard"
import JobDescriptionPage from "./pages/JobDescriptionPage"
import InfoPage from "./pages/InfoPage"
import RequireLogin from "./components/RequireLogin"
import SettingsProvider from "./settings/SettingsProvider"
import ConfirmProvider from "./settings/ConfirmProvider"

const App = () => {
  return (
    <SettingsProvider>
    <ConfirmProvider>
      <Routes>
        <Route path="/" element={<Landingpage/>}/>
        <Route path="/findjobs" element={<Findjobs/>}/>
        <Route path="/login" element={<LoginPage/>}/>
        <Route path="/register" element={<RegistrationPage/>}/>
        <Route path="/emdash" element={<RequireLogin role="employer"><EmployerDashboard/></RequireLogin>}/>
        <Route path="/sekdash" element={<RequireLogin role="seeker"><JobSeekerDashboard/></RequireLogin>}/>
        <Route path="/jbdesc" element={<JobDescriptionPage/>}/>
        <Route path="/terms" element={<InfoPage title="Terms of use" paragraphs={[
          "TalentFlow helps people find jobs and helps employers find people. It is free for job seekers and employers.",
          "Please write only true information about yourself, your company and your vacancies.",
          "An employer decides who to invite and who to hire. TalentFlow does not promise a job or a candidate.",
          "You can delete your account at any time in your dashboard.",
        ]}/>}/>
        <Route path="/privacy" element={<InfoPage title="Privacy" paragraphs={[
          "Your account, profile, applications, saved jobs and certificates are kept only in this browser. TalentFlow does not send them to a server.",
          "Anyone who uses this browser on this computer may be able to see them, so please do not use a password that you use anywhere else.",
          "Clearing the browser data also deletes your TalentFlow account.",
          "To delete everything yourself, open your dashboard and press Delete Account.",
        ]}/>}/>
        <Route path="*" element={<InfoPage title="Page not found" paragraphs={[
          "This address does not exist. The page may have moved, or the link has a mistake.",
        ]}/>}/>
      </Routes>
    </ConfirmProvider>
    </SettingsProvider>
  )
}

export default App