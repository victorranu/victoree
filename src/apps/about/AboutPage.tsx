import { useState } from 'react'
import { pacificDayIndex } from '../../../shared/week'
import { PageTitle } from '../../design/ui'
import { BIO, QUOTES, type Quote } from './content/about'

function PlaceholderTag() {
  return (
    <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">
      placeholder
    </span>
  )
}

function Credit({ quote }: { quote: Quote }) {
  return (
    <figcaption className="mt-3 flex flex-wrap items-center gap-2 text-muted">
      <span className="font-semibold">{quote.author}</span>
      {quote.isPlaceholder && <PlaceholderTag />}
      {quote.note && <span className="basis-full">{quote.note}</span>}
    </figcaption>
  )
}

export default function AboutPage() {
  // One quote is featured each day, so everyone sees the same one.
  const [featuredIndex] = useState(() => pacificDayIndex(Date.now()) % QUOTES.length)
  const featured = QUOTES[featuredIndex]
  return (
    <div className="mx-auto max-w-2xl px-4 pb-20 sm:px-6">
      <PageTitle title="Victor Ranu">{BIO.isPlaceholder && <PlaceholderTag />}</PageTitle>
      <div className="space-y-4 text-lg leading-relaxed">
        {BIO.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <section className="mt-14 border-t border-line pt-10" aria-labelledby="wisdom">
        <h2 id="wisdom" className="mb-8 font-semibold text-accent">
          Life Wisdom
        </h2>
        <figure className="mb-14">
          <blockquote className="text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
            {featured.text}
          </blockquote>
          <Credit quote={featured} />
        </figure>
        {QUOTES.filter((quote) => quote !== featured).map((quote) => (
          <figure key={quote.text} className="border-t border-line py-7">
            <blockquote className="text-xl leading-snug font-medium text-pretty">
              {quote.text}
            </blockquote>
            <Credit quote={quote} />
          </figure>
        ))}
      </section>
    </div>
  )
}
