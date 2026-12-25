import { Link } from 'react-router-dom';
import Header from '../components/Header/Header';
import { useSettings } from '../settings/SettingsContext';

interface InfoPageProps {
  title: string;
  paragraphs: string[];
}

/** A plain page of text: terms, privacy, and addresses that do not exist. */
export default function InfoPage({ title, paragraphs }: InfoPageProps) {
  const { t } = useSettings();
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-body antialiased">
      <Header />
      <main className="flex-1 w-full max-w-[720px] mx-auto px-6 py-14">
        <h1 className="text-[28px] font-bold text-heading tracking-tight">{t(title)}</h1>
        {paragraphs.map((text) => (
          <p key={text} className="mt-4 text-[15px] leading-relaxed">{t(text)}</p>
        ))}
        <Link to="/" className="mt-8 inline-block text-[14px] font-semibold text-brand hover:underline">
          {t('Go to the home page')}
        </Link>
      </main>
    </div>
  );
}
