interface SplitTextProps {
  text: string;
  by?: 'words' | 'letters';
}

/**
 * Text cut into pieces that can be moved one by one, by src/pages/landingMotion.ts
 * and by the camera journey. React draws the pieces, so changing the language keeps working.
 */
export default function SplitText({ text, by = 'words' }: SplitTextProps) {
  const words = text.split(' ').map((word, i) => (
    <span key={i}>
      {i > 0 && ' '}
      {by === 'words' ? (
        <span className="split"><span data-piece>{word}</span></span>
      ) : (
        <span className="word">
          {[...word].map((letter, n) => (
            <span key={n} className="split"><span data-piece>{letter}</span></span>
          ))}
        </span>
      )}
    </span>
  ));
  if (by === 'words') return words;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{words}</span>
    </>
  );
}
