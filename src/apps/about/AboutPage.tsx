import { useState } from 'react'
import { pacificDayIndex } from '../../../shared/week'
import { PageTitle } from '../../design/ui'
import { BIO, QUOTES, VIDEO, type Quote } from './content/about'

function Credit({ quote }: { quote: Quote }) {
  if (!quote.author && !quote.note) return null
  return (
    <figcaption className="mt-3 text-muted">
      {quote.author && <span className="block font-semibold">{quote.author}</span>}
      {quote.note && <span className="mt-1 block">{quote.note}</span>}
    </figcaption>
  )
}

export default function AboutPage() {
  // One quote is featured each day, so everyone sees the same one.
  const [featuredIndex] = useState(() => pacificDayIndex(Date.now()) % QUOTES.length)
  const featured = QUOTES[featuredIndex]
  return (
    <div className="mx-auto max-w-2xl px-4 pb-20 sm:px-6">
      <PageTitle title="Victor Ranu" />
      <div className="space-y-4 text-lg leading-relaxed">
        {BIO.map((paragraph) => (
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
      <section className="border-t border-line pt-10" aria-labelledby="video">
        <h2 id="video" className="mb-4 font-semibold text-accent">
          {VIDEO.title}
        </h2>
        <iframe
          src="/video.html"
          title={VIDEO.title}
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          className="aspect-video w-full rounded-2xl bg-soft"
        />
        <a
          href={VIDEO.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex min-h-11 items-center font-semibold text-accent"
        >
          Watch on YouTube
        </a>
      </section>
    </div>
  )
}
