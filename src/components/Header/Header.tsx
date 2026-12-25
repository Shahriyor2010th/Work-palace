import { useState, type PointerEvent } from "react";
import { FiMenu, FiX, FiZap } from "react-icons/fi";
import { Link } from "react-router-dom";
import { currentAccount, dashboardOf, postVacancyPath } from "../../data/account";
import { useSettings } from "../../settings/SettingsContext";
import SiteControls from "../SiteControls";
import "./Header.css";

const Header = () => {
  const { t } = useSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  const account = currentAccount();
  const links = [
    { to: "/", label: "Home" },
    { to: "/findjobs", label: "Find Jobs" },
    { to: postVacancyPath(), label: "For Employers" },
    { to: "/#about", label: "About Us" },
  ];
  // Someone who is logged in needs their dashboard, not another login.
  const accountLinks = account ? (
    <Link to={dashboardOf(account.role)} className="site-header__signup" onClick={close}>{t("My dashboard")}</Link>
  ) : (
    <>
      <Link to="/login" onClick={close}>{t("Login")}</Link>
      <Link to="/register" className="site-header__signup" onClick={close}>{t("Sign Up")}</Link>
    </>
  );

  // The highlight on the glass follows the pointer, like light on a wet surface.
  const moveLight = (event: PointerEvent<HTMLDivElement>) => {
    const bar = event.currentTarget;
    const box = bar.getBoundingClientRect();
    bar.style.setProperty("--gx", `${event.clientX - box.left}px`);
    bar.style.setProperty("--gy", `${event.clientY - box.top}px`);
  };

  return (
    <header
      className="site-header"
      onKeyDown={(event) => event.key === "Escape" && close()}
    >
      <div className="glass site-header__bar" onPointerMove={moveLight}>
        <Link to="/" className="site-header__logo" onClick={close}>
          <FiZap size={22} aria-hidden="true" />
          TalentFlow
        </Link>

        <nav className="site-header__links" aria-label={t("Main")}>
          {links.map((link) => (
            <Link key={link.label} to={link.to}>{t(link.label)}</Link>
          ))}
        </nav>

        <div className="site-header__account">
          {accountLinks}
        </div>

        <SiteControls className="site-header__controls" />

        <button
          type="button"
          className="site-header__toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-expanded={menuOpen}
          aria-label={t(menuOpen ? "Close menu" : "Open menu")}
        >
          {menuOpen ? <FiX size={24} /> : <FiMenu size={24} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="glass site-header__menu" aria-label={t("Main")}>
          {links.map((link) => (
            <Link key={link.label} to={link.to} onClick={close}>{t(link.label)}</Link>
          ))}
          {accountLinks}
        </nav>
      )}
    </header>
  );
};

export default Header;
