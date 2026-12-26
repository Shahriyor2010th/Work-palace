import React from 'react';
import { Link } from 'react-router-dom';
import { FiZap } from 'react-icons/fi';
import ParticleSuitcase from '../components/ParticleSuitcase';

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
}> = ({ title, subtitle }) => (
  <div className="relative hidden lg:block flex-1 overflow-clip bg-tint-soft">
    <div className="sticky top-0 flex min-h-screen flex-col items-center justify-center p-12 text-center">
      <ParticleSuitcase className="h-[380px] w-[380px] max-w-full" />
      <h2 className="relative mt-6 text-[26px] font-bold text-heading leading-tight max-w-xs">
        {title}
      </h2>
      <p className="relative mt-3 text-[14px] text-muted leading-relaxed max-w-md">
        {subtitle}
      </p>
    </div>
  </div>
);
