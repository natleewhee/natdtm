import type { ReactNode } from 'react'
import VerdictBadge from './VerdictBadge'
import KopiConverter from './KopiConverter'

// The first thing on every result screen: the answer in one plain sentence,
// what it means in one more, then the figure behind it. Tables, assumptions
// and charts come after, folded, in ExploreSections.
export default function ResultHero({ verdictLabel, verdictBg, verdictColor, headline, sentence, valueLabel, value, amount }: {
  verdictLabel?: string; verdictBg?: string; verdictColor?: string
  headline: ReactNode; sentence?: ReactNode; valueLabel?: string; value?: string
  /** The figure as a number: offers it in kopi too. */
  amount?: number | null
}) {
  return (
    <div className="result-hero">
      {verdictLabel && <VerdictBadge label={verdictLabel} bg={verdictBg} color={verdictColor} size="lg" />}
      <h2 className="result-headline">{headline}</h2>
      {sentence && <p className="result-sentence">{sentence}</p>}
      {value != null && (
        <p className="result-figure">
          <span className="result-figure-label">{valueLabel}</span>
          <span className="result-figure-value">{value}</span>
        </p>
      )}
      {valueLabel && <KopiConverter amount={amount} what={valueLabel} />}
    </div>
  )
}
