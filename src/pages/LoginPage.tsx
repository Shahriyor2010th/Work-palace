import React, { useState } from "react";
import { FiMail, FiLock, FiCheck } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { TalentFlowBadgeLogo, AuthSplitIllustration } from "./BrandAssets";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { dashboardOf, logIn } from "../data/account";
import SiteControls from "../components/SiteControls";
import { useSettings } from "../settings/SettingsContext";


export default function LoginPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  // The job someone wanted to apply for before logging in, if any.
  const state = useLocation().state;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const user = localStorage.getItem("user");

    if(!user){
      navigate('/register', { state })
      return toast.warning(t("You don't have an account, please create one!"))
    }

    if (user) {
      if (
        JSON.parse(user).email.toLowerCase() === email.trim().toLowerCase() &&
        JSON.parse(user).password === password
      ) {
        logIn(JSON.parse(user).email, rememberMe);
        navigate(state?.job ?? dashboardOf(JSON.parse(user).role));
        return toast.success(t("Successfully signed in!"));
      }
      else{return toast.error(t("Email or password is wrong!"))}
    }
  };

  return (
    <div className="min-h-screen flex bg-canvas text-body antialiased">
      {/* LEFT FORM COLUMN */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between px-6 sm:px-14 lg:px-20 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TalentFlowBadgeLogo />
          <SiteControls />
        </div>

        <div className="w-full max-w-[420px] mx-auto my-8">
          <h1 className="text-[28px] font-bold text-heading tracking-tight">
            {t("Welcome back")}
          </h1>
          <p className="mt-1.5 text-[14px] text-subtle">
            {t("Sign in to manage your applications, saved vacancies, or hiring pipeline.")}
          </p>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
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
                  placeholder={t("you@example.com")}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-body mb-1.5">
                {t("Password")}
              </label>
              <div className="relative">
                <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle text-[16px]" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  aria-label={t("Password")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("Enter your password")}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="relative flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="peer absolute w-4 h-4 opacity-0 cursor-pointer"
                />
                <span
                  className={`peer-focus-visible:ring-2 ring-accent w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                    rememberMe
                      ? "bg-fill border-brand text-white"
                      : "border-line-strong bg-surface"
                  }`}
                >
                  {rememberMe && <FiCheck className="text-[10px] stroke-[3]" />}
                </span>
                <span className="text-[12px] text-subtle">{t("Remember me")}</span>
              </label>

              <button
                type="button"
                onClick={() => toast.info(t("Passwords cannot be reset online yet. Write to hello@talentflow.io and we will help you."))}
                className="cursor-pointer text-[12px] font-semibold text-brand hover:underline"
              >
                {t("Forgot password?")}
              </button>
            </div>

            <button
              type="submit"
              className="w-full bg-fill hover:bg-fill-hover text-white font-semibold text-[14px] py-3 rounded-lg transition-colors cursor-pointer"
            >
              {t("Login")}
            </button>

            <div className="relative flex items-center justify-center my-3">
              <div className="border-t border-line w-full" />
              <span className="bg-canvas px-3 text-[12px] text-subtle">
                {t("or")}
              </span>
              <div className="border-t border-line w-full" />
            </div>

            <button
              type="button"
              onClick={() => toast.info(t("Google sign-in is not available yet. Please use your email and password."))}
              className="w-full bg-surface hover:bg-hover border border-line text-heading font-semibold text-[14px] py-2.5 rounded-lg flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <FcGoogle className="text-[18px]" />
              <span>{t("Sign in with Google")}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-subtle">
            {t("Don't have an account?")}{" "}
            <Link
              to="/register"
              state={state}
              className="font-semibold text-brand hover:underline"
            >
              {t("Create one now")}
            </Link>
          </p>
        </div>

        <p className="text-[12px] text-subtle">
          {t("© 2026 TalentFlow Inc.")}
        </p>
      </div>

      {/* RIGHT ILLUSTRATION COLUMN */}
      <AuthSplitIllustration
        title={t("Your Next Chapter Starts With One Conversation.")}
        subtitle={t("Join 45,000+ professionals and 2,100+ verified employers building meaningful careers on TalentFlow.")}
      />
    </div>
  );
}
