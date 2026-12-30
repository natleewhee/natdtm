'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactPortal, type ReactNode, type ReactElement, type Key, type JSXElementConstructor } from 'react'
import ProfileSwitcher from './ProfileSwitcher'
import ThemeToggle from './ThemeToggle'
import { CALCULATORS, getCalculatorByPath, getToolByPath } from '@/lib/shared/tools'

// One header, not two stacked bars. The ndtm wordmark and "which tool am I
// in" are said exactly once — the tool switcher — so a page's own context
// (back button, page title, step count, links) never has to repeat the
// tool's name back to itself. Pages pass only the context that's actually
// theirs; a tool's own home page passes none of it.
export default function ShellHeader({
  title,
  breadcrumb,
  backHref,
  onBack,
  links = [],
  step,
  below,
}: { title?: any; breadcrumb?: any; backHref?: any; onBack?: any; links?: any; step?: any; below?: any; }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuRef = useRef<any>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const active = getToolByPath(pathname)
  const current = getCalculatorByPath(pathname)

  useEffect(() => {
    if (!open) return
    function onDocClick(e: Record<string, any>) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  useEffect(() => {
    // The header sits on top of sections that are the same surface color
    // as the header itself, so it can blend in until content is scrolled
    // under it — a shadow/border boost once that's happening makes it
    // read as floating above the page instead.
    function onScroll() {
      setScrolled(window.scrollY > 4)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const hasContext = !!(backHref || onBack || title || step || links.length > 0)

  return (
    <div className={`shell-header${scrolled ? ' shell-header--scrolled' : ''}`}>
      <div className="shell-header-row">
        <div className="shell-header-left">
          <Link href="/" className="shell-header-brand">ndtm</Link>
          {active && (
            <div className="shell-switcher shell-tool-switcher" ref={menuRef}
              onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); triggerRef.current?.focus() } }}
              onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
            >
              <button
                ref={triggerRef}
                type="button"
                className="shell-switcher-btn"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                aria-controls="shell-tool-menu"
              >
                {active.label}
                <span className="shell-switcher-caret" aria-hidden="true">▾</span>
              </button>
              {open && (
                <div className="shell-switcher-menu" id="shell-tool-menu">
                  {CALCULATORS.filter(c => c.route !== current?.route).map(c => (
                    <Link key={c.route} href={c.route} className="shell-switcher-item">
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
          <ProfileSwitcher />
        </div>

        <div className="shell-header-right">
          <ThemeToggle />
          {hasContext && (<>
            {(backHref || onBack) && (
              backHref ? (
                <Link href={backHref} className="shell-header-back" aria-label="Go back">←</Link>
              ) : (
                <button type="button" onClick={onBack} className="shell-header-back" aria-label="Go back">←</button>
              )
            )}
            {title && (
              <span className="shell-header-title">
                {breadcrumb ? `${breadcrumb} › ${title}` : title}
              </span>
            )}
            {step && <span className="shell-header-step">{step}</span>}
            {links.map((l: any) => (
              <Link key={l.href} href={l.href} className="shell-header-link">{l.label}</Link>
            ))}
          </>)}
        </div>
      </div>
      {/* Phones: the page's own links and status (e.g. DriveReady's live COE)
          move to a scrollable sub-row, so the main row stays one line at
          375px. Hidden on wider screens, where they sit in the main row. */}
      {hasContext && (step || links.length > 0) && (
        <nav className="shell-header-subnav" aria-label="This page">
          {step && <span className="shell-header-step">{step}</span>}
          {links.map((l: any) => (
            <Link key={l.href} href={l.href} className="shell-header-link">{l.label}</Link>
          ))}
        </nav>
      )}
      {below}
    </div>
  )
}
