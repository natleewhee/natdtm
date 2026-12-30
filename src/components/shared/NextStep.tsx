import Link from 'next/link'

/** One thing to do after an answer. Keep it to one per results screen. */
export default function NextStep({ href, title, copy }: { href: string; title: string; copy: string }) {
  return (
    <Link href={href} className="next-step">
      <span>
        <span className="next-step-title">{title}</span>
        <span className="next-step-copy">{copy}</span>
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  )
}
