import React, { useState } from "react";
import { FiUserPlus, FiBriefcase, FiMail, FiCheck } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { TalentFlowBadgeLogo, AuthSplitIllustration } from "./BrandAssets";
import { toast } from "react-toastify";
import { dashboardOf, logIn } from "../data/account";
import { loadProfile, saveProfile } from "../data/profile";
import SkillsPicker from "../components/SkillsPicker";
import Phrase from "../components/Phrase";
import SiteControls from "../components/SiteControls";
import { useSettings } from "../settings/SettingsContext";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";


interface Userinfo<T, U> {
  role: T;
  fullname: T;
  email: T;
  password: T;
  confirmPassword: T;
  agreed: U;
}

export default function RegistrationPage() {
  const { t } = useSettings();
  const navigate = useNavigate()
  const [params] = useSearchParams();
  // The job someone wanted to apply for before registering, if any.
  const state = useLocation().state;
  const [role, setRole] = useState<"seeker" | "employer">(
    params.get("role") === "employer" ? "employer" : "seeker"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const user: Userinfo<string, boolean> = {
      role: role,
      fullname: fullName.trim(),
      email: email.trim(),
      password: password,
      confirmPassword: confirmPassword,
      agreed: agreed,
    };

    if(!user.fullname){
      return(toast.error(t("Please write your name.")))
    }
    if(user.password !== user.confirmPassword){
      return(toast.error(t("Passwords are not the same!")))
    }
    const oldUser = localStorage.getItem('user')

    if (oldUser){
      navigate('/login', { state })
      return(toast.warning(t("You already have an account, please login!")))
    }

    localStorage.setItem('user', JSON.stringify(user))
    logIn(user.email)
    if(user.role == 'seeker'){
      saveProfile({ ...loadProfile(), skills })
    }
    navigate(state?.job ?? dashboardOf(role))
    return toast.success(t("Successfully registered!"))
  };

  return (
    <div className="min-h-screen flex bg-canvas text-body antialiased">
      {/* LEFT FORM COLUMN */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between px-6 sm:px-14 lg:px-20 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TalentFlowBadgeLogo />
          <SiteControls />
        </div>

        <div className="w-full max-w-[430px] mx-auto my-8">
          <h1 className="text-[28px] font-bold text-heading tracking-tight">
            {t("Create your account")}
          </h1>
          <p className="mt-1.5 text-[14px] text-subtle">
            {t("Choose how you want to use TalentFlow and get started in under a minute.")}
          </p>

          {/* Role Selector Cards */}
          <div className="mt-6 grid grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setRole("seeker")}
              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                role === "seeker"
                  ? "border-accent bg-tint-soft ring-1 ring-accent"
                  : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  role === "seeker"
                    ? "bg-fill text-white"
                    : "bg-chip text-brand"
                }`}
              >
                <FiUserPlus className="text-[17px]" />
              </div>
              <div>
                <div className="text-[13px] font-bold text-heading">
                  {t("Job Seeker")}
                </div>
                <div className="text-[11px] text-subtle leading-tight mt-0.5">
                  {t("Find & apply to roles")}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRole("employer")}
              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                role === "employer"
                  ? "border-accent bg-tint-soft ring-1 ring-accent"
                  : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  role === "employer"
                    ? "bg-fill text-white"
                    : "bg-chip text-brand"
                }`}
              >
                <FiBriefcase className="text-[17px]" />
              </div>
              <div>
                <div className="text-[13px] font-bold text-heading">
                  {t("Employer")}
                </div>
                <div className="text-[11px] text-subtle leading-tight mt-0.5">
                  {t("Post jobs & hire talent")}
                </div>
              </div>
            </button>
          </div>

          {/* Registration Form */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[13px] font-semibold text-body mb-1.5">
                {t("Full Name")}
              </label>
              <input
                type="text"
                required
                autoComplete="name"
                aria-label={t("Full Name")}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t("Maya Lin")}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-body mb-1.5">
                {t("Email Address")}
              </label>
              <div className="relative">
                <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle text-[16px]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  aria-label={t("Email Address")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("maya@example.com")}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[13px] font-semibold text-body mb-1.5">
                  {t("Password")}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-label={t("Password")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("8+ characters")}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-body mb-1.5">
                  {t("Confirm Password")}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  aria-label={t("Confirm Password")}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t("Repeat password")}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            {role === "seeker" && (
              <div>
                <SkillsPicker label={t("Skills and expertise")} value={skills} onChange={setSkills} />
                <p className="mt-1.5 text-[12px] text-subtle">
                  {t("We use them to recommend jobs that suit you.")}
                </p>
              </div>
            )}

            {/* Terms Checkbox */}
            <label className="relative flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                required
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="peer absolute w-4 h-4 opacity-0 cursor-pointer"
              />
              <span
                className={`peer-focus-visible:ring-2 ring-accent shrink-0 w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                  agreed
                    ? "bg-fill border-brand text-white"
                    : "border-line-strong bg-surface"
                }`}
              >
                {agreed && <FiCheck className="text-[10px] stroke-[3]" />}
              </span>
              <span className="text-[12px] text-subtle">
                <Phrase
                  text="I agree to the {terms} and {privacy}."
                  parts={{
                    terms: (
                      <Link to="/terms" target="_blank" className="text-brand font-medium hover:underline">
                        {t("Terms of Service")}
                      </Link>
                    ),
                    privacy: (
                      <Link to="/privacy" target="_blank" className="text-brand font-medium hover:underline">
                        {t("Privacy Policy")}
                      </Link>
                    ),
                  }}
                />
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-fill hover:bg-fill-hover text-white font-semibold text-[14px] py-3 rounded-lg transition-colors cursor-pointer"
            >
              {t("Create Account")}
            </button>

            <button
              type="button"
              onClick={() => toast.info(t("Google sign-in is not available yet. Please use your email and password."))}
              className="w-full bg-surface hover:bg-hover border border-line text-heading font-semibold text-[14px] py-2.5 rounded-lg flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <FcGoogle className="text-[18px]" />
              <span>{t("Sign up with Google")}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-subtle">
            {t("Already have an account?")}{" "}
            <Link to="/login" state={state} className="font-semibold text-brand hover:underline">
              {t("Login")}
            </Link>
          </p>
        </div>

        <p className="text-[12px] text-subtle">
          {t("© 2026 TalentFlow Inc.")}
        </p>
      </div>

      {/* RIGHT ILLUSTRATION COLUMN */}
      <AuthSplitIllustration
        title={t("Built for Modern Teams & Ambitious Talent.")}
        subtitle={t("Whether you are hiring your next founding engineer or exploring remote leadership roles, TalentFlow keeps every step transparent.")}
      />
    </div>
  );
}
