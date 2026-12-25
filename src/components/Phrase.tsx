import { Fragment, type ReactNode } from 'react';
import { useSettings } from '../settings/SettingsContext';

/**
 * A translated sentence with links or bold parts inside, because each language
 * puts them in a different place: <Phrase text="Reach {number} people" parts={{ number: <b>5</b> }} />
 */
export default function Phrase({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  const { t } = useSettings();
  return t(text)
    .split(/\{(\w+)\}/)
    .map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>);
}
