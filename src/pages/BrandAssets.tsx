import React from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../settings/SettingsContext';
import { FiZap, FiTrendingUp, FiUsers, FiBriefcase } from 'react-icons/fi';

export const TalentFlowNavbarLogo: React.FC = () => (
  <Link to="/" className="flex items-center gap-2.5">
    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path d="M5 12L17 4V11L5 19V12Z" fill="#06282D" />
        <path d="M11 15L19 10V16L11 21V15Z" fill="#06282D" fillOpacity="0.85" />
      </svg>
    </div>
    <span className="text-[19px] font-bold tracking-tight text-heading">
      TalentFlow
    </span>
  </Link>
);

export const TalentFlowBadgeLogo: React.FC = () => (
  <Link to="/" className="flex items-center gap-2.5">
    <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-on-accent">
      <FiZap className="text-[20px] stroke-[2.5]" />
    </div>
    <span className="text-[20px] font-bold tracking-tight text-heading">
      TalentFlow
    </span>
  </Link>
);

export const AuthSplitIllustration: React.FC<{
  title: string;
  subtitle: string;
}> = ({ title, subtitle }) => {
  const { t } = useSettings();
  return (
  <div className="hidden lg:flex flex-1 bg-tint-soft flex-col items-center justify-center p-12 text-center">
    {/* Illustration Card */}
    <div className="w-[270px] h-[340px] bg-surface rounded-3xl p-3 shadow-[0_12px_32px_rgba(4,100,115,0.08)] border border-line-tint">
      <div className="w-full h-full rounded-2xl bg-gradient-to-b from-art-from via-art-via to-art-to p-4 flex flex-col justify-between relative overflow-hidden">
        <div>
          <span className="text-[10px] font-extrabold tracking-widest uppercase text-heading">
            {t("UPWARD GROWTH")}
          </span>
          {/* Growth Chart Graphic */}
          <div className="mt-2 flex items-end justify-center gap-2 h-16 relative">
            <div className="w-5 h-6 bg-growth-1 rounded-t-sm" />
            <div className="w-5 h-9 bg-growth-2 rounded-t-sm" />
            <div className="w-5 h-12 bg-accent rounded-t-sm" />
            <div className="w-5 h-15 bg-fill rounded-t-sm" />
            <FiTrendingUp className="absolute -top-1 right-6 text-brand text-[26px]" />
          </div>
        </div>

        {/* Floating Badges */}
        <div className="grid grid-cols-2 gap-2 my-1">
          <div className="bg-surface/90 border border-line-tint rounded-lg p-1.5 flex items-center gap-1.5 shadow-2xs">
            <FiBriefcase className="text-brand text-[12px] shrink-0" />
            <span className="text-[9px] font-semibold text-body leading-tight text-left">
              {t("Career Match")}
            </span>
          </div>
          <div className="bg-surface/90 border border-line-tint rounded-lg p-1.5 flex items-center gap-1.5 shadow-2xs">
            <FiUsers className="text-brand text-[12px] shrink-0" />
            <span className="text-[9px] font-semibold text-body leading-tight text-left">
              {t("Mentorship")}
            </span>
          </div>
        </div>

        {/* Team Collaboration Visual */}
        <div className="bg-surface/80 backdrop-blur-xs rounded-xl p-3 border border-line-tint flex flex-col items-center">
          <div className="flex -space-x-2">
            <div className="w-8 h-8 rounded-full bg-fill text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-surface">
              ML
            </div>
            <div className="w-8 h-8 rounded-full bg-accent text-on-accent text-[11px] font-bold flex items-center justify-center ring-2 ring-surface">
              LP
            </div>
            <div className="w-8 h-8 rounded-full bg-avatar text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-surface">
              PN
            </div>
            <div className="w-8 h-8 rounded-full bg-tint-strong text-brand text-[11px] font-bold flex items-center justify-center ring-2 ring-surface">
              {t("+4k")}
            </div>
          </div>
          <div className="mt-2.5 w-32 h-2 rounded-full bg-accent/30" />
          <div className="mt-1 w-20 h-1.5 rounded-full bg-fill/20" />
        </div>
      </div>
    </div>

    <h2 className="mt-8 text-[26px] font-bold text-heading leading-tight max-w-xs">
      {title}
    </h2>
    <p className="mt-3 text-[14px] text-muted leading-relaxed max-w-md">
      {subtitle}
    </p>
  </div>
  );
};
