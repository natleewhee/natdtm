'use client'
import type { CSSProperties } from 'react'

import { useState, useRef, useEffect, type SetStateAction } from 'react'
import { C } from '@/lib/drive/theme'
import { SGD, parseMoneyOrNull } from '@/lib/shared/money'
import { calc, calcCeiling, resolveJointSharePct, COE_FALLBACK, COE_FALLBACK_AS_OF, isCoeFallbackStale, withCategoryAndLoan } from '@/lib/drive/calc'
import { COE_ENDPOINT, CAR_CATALOG_ENDPOINT } from '@/lib/drive/endpoints'
import { calcUsed } from '@/lib/drive/used-car'
import { useDebounce } from '@/lib/drive/hooks'
import { type UsedForm, EMPTY_USED_FORM, sameUsedCar, STORAGE_KEY, serializeToParams, deserializeFromParams, sanitizeState, deserializeFromJSON, mergeRestoredState, homeLoanDebt } from '@/lib/drive/persist'
import { loadGarage, saveGarage, makeGarageEntry, addEntry, removeEntry, renameEntry, defaultEntryName } from '@/lib/drive/garage'
import { loadMyNumbers, saveToolInputs, loadToolInputs } from '@/lib/shared/profile'
import { SectionDivider, MoneyInput, Segmented, PercentInput } from '@/components/shared/inputs'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount } from '@/lib/shared/moreDetail'
import CalcButton from '@/components/shared/CalcButton'
import { useRevealResult } from '@/components/shared/useRevealResult'
import { CarPicker } from '@/components/drive/CarPicker'
import { UsedCarForm } from '@/components/drive/UsedCarForm'
import { ResultPanel } from '@/components/drive/ResultPanel'
import SaveResultImage from '@/components/shared/SaveResultImage'
import { AffordabilityCeilingCard } from '@/components/drive/AffordabilityCeilingCard'
import OwnCarCard from '@/components/drive/OwnCarCard'
import { GaragePanel } from '@/components/drive/GaragePanel'
import ShellHeader from '@/components/shared/ShellHeader'
import RatesChecked from '@/components/shared/RatesChecked'
import ToolHero from '@/components/shared/ToolHero'
import ToolDisclaimer from '@/components/shared/ToolDisclaimer'
import { knownBasics } from '@/lib/shared/basics'
import Button from '@/components/shared/Button'
import AutosaveIndicator from '@/components/shared/AutosaveIndicator'

// Car prices come from /public/data/cars.json (or Supabase, when
// configured), refreshed weekly by .github/workflows/refresh-data.yml —
// see src/app/drive/api/car-catalog/route.ts. There is deliberately no
// live per-request fetch of the LTA PDF here: onemotoring.lta.gov.sg
// reliably blocks that kind of traffic (no browser-like headers, coming
// from a shared serverless IP range), so it never worked in practice —
// see the removal note in docs/architecture.md.
// COE premiums come from /drive/api/coe (live from data.gov.sg's mirror of LTA's COE dataset)

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
/** The last query string this page wrote itself, for this tab. */
const MIRROR_KEY = 'driveready:mirror'

export default function DriveReadyPage() {
  // ── Live data state ────────────────────────────────────────────────────────
  const [baseCars,    setBaseCars]    = useState<any[]>([])  // loaded from /drive/api/car-catalog
  const [carsUpdatedAt, setCarsUpdatedAt] = useState<any>(null)
  const [coeData,     setCoeData]     = useState<any>(null)
  const [coeStatus,   setCoeStatus]   = useState<any>(null)      // 'live' | 'no_key' | 'auth_rejected' | …
  const [coeLoading,  setCoeLoading]  = useState(true)

  // loanCap is worked out from omv here rather than trusted from the
  // catalogue, so nobody is shown a 70% loan a bank would only give at 60%.
  // This is the one point every car passes through.
  const allCars = baseCars.map(withCategoryAndLoan)

  const top5Cars = allCars.filter(c => c.top5).sort((a,b) => a.rank - b.rank)

  useEffect(() => {
    // 1. Load base car data (names, OMV, price, etc) — Supabase-backed when
    // configured, bundled JSON snapshot otherwise (see car-catalog/route.js)
    fetch(CAR_CATALOG_ENDPOINT)
      .then(r => r.json())
      .then(d => {
        if (d.cars?.length > 0) setBaseCars(d.cars)
        if (d.updatedAt) setCarsUpdatedAt(d.updatedAt)
      })
      .catch(() => {})

    // 2. Fetch live COE from data.gov.sg
    // Keep the failure status, don't swallow it — a missing key, a rejected
    // key and LTA being down are three different problems, and the strip
    // below (plus /drive/data-status) can only tell them apart if the
    // status code survives this far.
    fetch(COE_ENDPOINT)
      .then(r => r.json())
      .then(d => {
        setCoeStatus(d?.status ?? 'network_error')
        if (d.catA && d.catB) setCoeData(d)
      })
      .catch(() => setCoeStatus('network_error'))
      .finally(() => setCoeLoading(false))
  }, [])

  // ── Form state ────────────────────────────────────────────────────────────
  const [salaryRaw, setSalaryRaw] = useState('')
  const [salary,    setSalary]    = useState('')
  const [downRaw,   setDownRaw]   = useState('')
  const [down,      setDown]      = useState('')
  const [existingDebtRaw, setExistingDebtRaw] = useState('')
  const [existingDebt,    setExistingDebt]    = useState('')
  const [homeLoanFilled,  setHomeLoanFilled]  = useState('') // the home instalment last put in that field
  // Joint car loan: when set, only YOUR share of the instalment counts
  // against YOUR TDSR (see resolveJointSharePct/calc.js) — the instalment
  // itself is unchanged, it's just serviced by two incomes. 'income' mode
  // derives your share from gross incomes (MAS's actual apportionment
  // method); 'manual' lets you type your share directly.
  const [isJointCarLoan, setIsJointCarLoan] = useState(false)
  const [carShareMode, setCarShareMode] = useState('income') // 'income' | 'manual'
  const [coBorrowerIncomeRaw, setCoBorrowerIncomeRaw] = useState('')
  const [coBorrowerIncome,    setCoBorrowerIncome]    = useState('')
  const [manualCarSharePctRaw, setManualCarSharePctRaw] = useState('')
  const [tenure,    setTenure]    = useState(7)
  const [mode,      setMode]      = useState('single')
  const [carA,      setCarA]      = useState<any>(null)
  const [carB,      setCarB]      = useState<any>(null)
  const [customPriceA, setCustomPriceA] = useState('')
  const [customPriceB, setCustomPriceB] = useState('')
  // New-vs-used per slot. Used-car details are kept with this profile's other
  // inputs, but not in a shared link or the garage, which hold car IDs only.
  const [conditionA, setConditionA] = useState('new') // 'new' | 'used'
  const [conditionB, setConditionB] = useState('new')
  const [usedFormA,  setUsedFormA]  = useState<UsedForm>(EMPTY_USED_FORM)
  const [usedFormB,  setUsedFormB]  = useState<UsedForm>(EMPTY_USED_FORM)
  const [usedCarA,   setUsedCarA]   = useState<any>(null)
  const [usedCarB,   setUsedCarB]   = useState<any>(null)
  const [calculated,setCalculated]= useState(false)
  const { ref: resultsRef, reveal } = useRevealResult()

  // ── Persistence: restore inputs from a shared URL (wins) or the last
  // session's localStorage (fallback) on mount, then keep both in sync as
  // inputs change. Car selections are stored as IDs and resolved against
  // allCars once it's loaded (see the effect below). `hasRestored` gates the
  // persist effect so it doesn't overwrite storage with blank initial state
  // before the restore effect has had a chance to apply it.
  const [hasRestored, setHasRestored] = useState(false)
  const [pendingCarIds, setPendingCarIds] = useState<any>(null)
  const [justSaved, setJustSaved] = useState(false)
  // Increments on every autosave, unlike the justSaved boolean below —
  // a boolean set to `true` while already `true` is a no-op that wouldn't
  // re-arm the fade-out timer for back-to-back keystrokes.
  const [savedTick, setSavedTick] = useState(0)

  // Fully replaces the form state from a restored/loaded input snapshot —
  // shared by the mount-time restore effect below and the garage "load"
  // handler, so loading a saved scenario mid-session behaves identically to
  // restoring one on page load.
  const applyRestoredState = (restored: Record<string, any>) => {
    const salaryRawVal = restored.salaryRaw || ''
    const downRawVal = restored.downRaw || ''
    const existingDebtRawVal = restored.existingDebtRaw || ''
    setSalaryRaw(salaryRawVal); setSalary(salaryRawVal ? Number(salaryRawVal).toLocaleString('en-SG') : '')
    setDownRaw(downRawVal); setDown(downRawVal ? Number(downRawVal).toLocaleString('en-SG') : '')
    setExistingDebtRaw(existingDebtRawVal); setExistingDebt(existingDebtRawVal ? Number(existingDebtRawVal).toLocaleString('en-SG') : '')
    const coBorrowerIncomeRawVal = restored.coBorrowerIncomeRaw || ''
    setIsJointCarLoan(!!restored.isJointCarLoan)
    setCarShareMode(restored.carShareMode === 'manual' ? 'manual' : 'income')
    setCoBorrowerIncomeRaw(coBorrowerIncomeRawVal)
    setCoBorrowerIncome(coBorrowerIncomeRawVal ? Number(coBorrowerIncomeRawVal).toLocaleString('en-SG') : '')
    setManualCarSharePctRaw(restored.manualCarSharePctRaw || '')
    setTenure(restored.tenure || 7)
    setMode(restored.mode || 'single')
    setCustomPriceA(restored.customPriceA || '')
    setCustomPriceB(restored.customPriceB || '')
    setCalculated(!!restored.calculated)
    setConditionA(restored.conditionA === 'used' ? 'used' : 'new')
    setConditionB(restored.conditionB === 'used' ? 'used' : 'new')
    if (restored.usedFormA) setUsedFormA(restored.usedFormA)
    if (restored.usedFormB) setUsedFormB(restored.usedFormB)
    setPendingCarIds({ a: restored.carAId ?? null, b: restored.carBId ?? null })
  }

  useEffect(() => {
    // Profile-scoped storage is the source of truth, same as every other
    // tool — switching profiles must switch DriveReady's data too. A
    // one-time migration reads (and clears) the OLD global key so a
    // browser that already had DriveReady inputs doesn't lose them the
    // first time this ships, then never touches that key again.
    let fromStorage = sanitizeState(loadToolInputs('drive') || {})
    if (Object.keys(fromStorage).length === 0) {
      const legacy = deserializeFromJSON(window.localStorage.getItem(STORAGE_KEY))
      if (Object.keys(legacy).length > 0) {
        fromStorage = legacy
        window.localStorage.removeItem(STORAGE_KEY)
      }
    }
    // The address also mirrors this form. Our own mirror is no link: it may be
    // older than the saved figures, or belong to the profile you switched from.
    const mirrored = window.sessionStorage.getItem(MIRROR_KEY) === window.location.search
    const fromUrl = mirrored ? {} : deserializeFromParams(new URLSearchParams(window.location.search))
    const restored = mergeRestoredState(fromStorage, fromUrl)
    if (Object.keys(restored).length > 0) applyRestoredState(restored)
    const knownSalary = knownBasics(loadMyNumbers()).monthlySalary
    if (!restored.salaryRaw && knownSalary) { setSalaryRaw(knownSalary); setSalary(Number(knownSalary).toLocaleString('en-SG')) }

    // Someone else's link is priced with their debts, not your home loan.
    const house = loadMyNumbers().house
    const homeLoan = house?.monthlyInstalment > 0 ? String(Math.round(house.monthlyInstalment)) : ''
    if (Object.keys(fromUrl).length === 0) {
      const debt = homeLoanDebt(restored.existingDebtRaw || '', restored.homeLoanFilled, homeLoan)
      if (debt !== null) { setExistingDebtRaw(debt); setExistingDebt(debt ? Number(debt).toLocaleString('en-SG') : '') }
    }
    setHomeLoanFilled(homeLoan)

    setHasRestored(true)
  }, [])

  // Resolve pending car IDs once the car list has loaded.
  useEffect(() => {
    if (!pendingCarIds || allCars.length === 0) return
    if (pendingCarIds.a) setCarA(allCars.find(c => c.id === pendingCarIds.a) ?? null)
    if (pendingCarIds.b) setCarB(allCars.find(c => c.id === pendingCarIds.b) ?? null)
    setPendingCarIds(null)
  }, [pendingCarIds, allCars])

  // Persist on every change, once initial restore has completed — scoped
  // to whichever profile is active, same as every other tool.
  useEffect(() => {
    if (!hasRestored) return
    const state = { salaryRaw, downRaw, existingDebtRaw, isJointCarLoan, carShareMode, coBorrowerIncomeRaw, manualCarSharePctRaw, tenure, mode, carAId: carA?.id ?? null, carBId: carB?.id ?? null, customPriceA, customPriceB, calculated, conditionA, conditionB, usedFormA, usedFormB, homeLoanFilled }
    const ok = saveToolInputs('drive', state)
    // Only flash "Saved" when the write actually landed — saveToolInputs
    // returns false on a silently-swallowed quota/private-browsing failure.
    if (ok) {
      setSavedTick(t => t + 1)
    }
    const params = serializeToParams(state)
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
    try { window.sessionStorage.setItem(MIRROR_KEY, qs ? `?${qs}` : '') } catch {}
  }, [hasRestored, salaryRaw, downRaw, existingDebtRaw, isJointCarLoan, carShareMode, coBorrowerIncomeRaw, manualCarSharePctRaw, tenure, mode, carA?.id, carB?.id, customPriceA, customPriceB, calculated, conditionA, conditionB, usedFormA, usedFormB, homeLoanFilled])

  useEffect(() => {
    if (savedTick === 0) return
    setJustSaved(true)
    const t = setTimeout(() => setJustSaved(false), 1400)
    return () => clearTimeout(t)
  }, [savedTick])

  const dSalary = useDebounce(parseInt(salaryRaw||'0', 10), 120)
  const dDown   = useDebounce(parseInt(downRaw||'0',   10), 120)
  const dExistingDebt = useDebounce(parseInt(existingDebtRaw||'0', 10), 120)
  const dCoBorrowerIncome = useDebounce(parseInt(coBorrowerIncomeRaw||'0', 10), 120)
  const dTenure = useDebounce(tenure, 80)
  const carSharePct = isJointCarLoan
    ? resolveJointSharePct(carShareMode as 'income' | 'manual', dSalary, dCoBorrowerIncome, manualCarSharePctRaw === '' ? null : parseInt(manualCarSharePctRaw, 10))
    : 100

  // Pass live COE to calc so it uses real premiums when available
  const liveCOE = coeData ? { catA: coeData.catA.premium, catB: coeData.catB.premium } : null
  // Merge user-overridden prices into car objects before calculations (new-car
  // slots only — used-car forms already collect price directly).
  const effCarA = conditionA === 'used' ? usedCarA : (carA && customPriceA ? { ...carA, price: parseInt(customPriceA.replace(/,/g,''), 10) } : carA)
  const effCarB = conditionB === 'used' ? usedCarB : (carB && customPriceB ? { ...carB, price: parseInt(customPriceB.replace(/,/g,''), 10) } : carB)
  const calcForSlot = (condition: string, ...args: any[]) => condition === 'used' ? (calcUsed as any)(...args) : (calc as any)(...args)
  const rA = (calculated && downRaw !== '' && effCarA)                      ? calcForSlot(conditionA, dSalary, dDown, dTenure, effCarA, liveCOE, dExistingDebt, carSharePct) : null
  const rB = (calculated && downRaw !== '' && effCarB && mode==='compare')   ? calcForSlot(conditionB, dSalary, dDown, dTenure, effCarB, liveCOE, dExistingDebt, carSharePct) : null

  // Accepts "80k"/"1.2m" shorthand alongside plain digits. The displayed
  // field (salary/down/existingDebt) is left as literal typed text while
  // focused — reformatting it on every keystroke was the bug: converting
  // "1." to "1" the instant it's typed meant a "2" typed next appended to
  // "1" instead of "1.", turning "1.2m" into "12m". MoneyInput's onBlur
  // normalizes the display once typing is done; salaryRaw (used for calc,
  // persistence, URL-sync) is kept in sync live either way, always as a
  // plain digit string, same shape it's always been.
  const handleSalary = (e: Record<string, any>) => { const v=e.target.value; setSalary(v); const p=parseMoneyOrNull(v); setSalaryRaw(p!=null?String(p):'') }
  const handleDown   = (e: Record<string, any>) => { const v=e.target.value; setDown(v);   const p=parseMoneyOrNull(v); setDownRaw(p!=null?String(p):'') }
  const handleExistingDebt = (e: Record<string, any>) => { const v=e.target.value; setExistingDebt(v); const p=parseMoneyOrNull(v); setExistingDebtRaw(p!=null?String(p):'') }
  const handleCoBorrowerIncome = (e: Record<string, any>) => { const v=e.target.value; setCoBorrowerIncome(v); const p=parseMoneyOrNull(v); setCoBorrowerIncomeRaw(p!=null?String(p):'') }
  const missing = [
    ...(salaryRaw ? [] : [{ id: 'salary-input', label: 'your salary' }]),
    ...(downRaw ? [] : [{ id: 'down-input', label: 'your cash downpayment' }]),
    ...(effCarA ? [] : [{ id: 'car-slot-a', label: mode==='compare' ? 'the first car' : 'a car' }]),
    ...(mode==='single' || effCarB ? [] : [{ id: 'car-slot-b', label: 'the second car' }]),
  ]
  // Garage saves rely on IDs to restore new-car selections — used-car
  // scenarios (manually entered, not persisted) can't round-trip through
  // that path, so saving is disabled while either slot is in used-car mode.
  const canSaveToGarage = conditionA === 'new' && (mode === 'single' || conditionB === 'new')

  const handleCalc = () => {
    setCalculated(true)
    reveal()
  }

  // ── Garage: save/compare multiple calculated scenarios ─────────────────────
  const [garage, setGarage] = useState<any[]>([])
  useEffect(() => {
    setGarage(loadGarage())
  }, [])

  const summarizeResult = (r: Record<string,any>|null) => r ? { name: r.car.name, price: r.car.price, monthly: r.monthly, totalCoo: r.totalCoo, verdict: r.verdict, tdsrExceeded: r.tdsrExceeded } : null

  const handleSaveToGarage = () => {
    const inputs = { salaryRaw, downRaw, existingDebtRaw, tenure, mode, carAId: carA?.id ?? null, carBId: carB?.id ?? null, customPriceA, customPriceB, calculated: true, homeLoanFilled }
    const summary = { carA: summarizeResult(rA), carB: summarizeResult(rB) }
    const name = defaultEntryName(carA?.name, mode === 'compare' ? carB?.name : null)
    const next = addEntry(garage, makeGarageEntry({ name, inputs, summary }))
    setGarage(next)
    saveGarage(next)
  }

  const handleLoadFromGarage = (entry: Record<string, any>) => { applyRestoredState(entry.inputs); setHomeLoanFilled(entry.inputs.homeLoanFilled ?? '') }

  const handleDeleteFromGarage = (id: string) => {
    const next = removeEntry(garage, id)
    setGarage(next)
    saveGarage(next)
  }

  const handleRenameInGarage = (id: string, name: string) => {
    const next = renameEntry(garage, id, name)
    setGarage(next)
    saveGarage(next)
  }

  const trackPct   = ((tenure-1)/6*100).toFixed(1)
  const trackStyle = `linear-gradient(90deg,${C.accent} ${trackPct}%,${C.border} ${trackPct}%)`

  return (
    <div style={{minHeight:'100vh',background:C.bg,display:'flex',flexDirection:'column',fontFamily:C.fontBody}}>

      {/* ── STRUCTURED DATA ─── */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        '@context':'https://schema.org','@type':'WebApplication',
        name:'DriveReady · nat does the math',url:'https://natdtm.vercel.app/drive',
        description:'Singapore car affordability calculator. Know your true monthly cost before you commit.',
        applicationCategory:'FinanceApplication',operatingSystem:'Web',
        offers:{'@type':'Offer',price:'0',priceCurrency:'SGD'},
        audience:{'@type':'Audience',geographicArea:{'@type':'Country',name:'Singapore'}}
      }) }} />

      <ShellHeader
        links={[
          { href: '/drive/renew-or-replace', label: 'Renew or Replace?' },
          { href: '/drive/the-math', label: 'The Math' },
        ]}
        step={
          coeLoading ? (
            <span style={{ fontSize: C.xs, color: C.faint }}>Fetching COE…</span>
          ) : coeData ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: C.xs, color: C.faint }}>Latest COE</span>
              <span style={{ fontSize: C.xs, background: C.accentBg, border: `1px solid ${C.accent}33`, borderRadius: 100, padding: '2px 10px', color: C.accentText, fontFamily: C.fontMono, fontWeight: 600 }}>A: {SGD(coeData.catA.premium)}</span>
              <span style={{ fontSize: C.xs, background: C.accentBg, border: `1px solid ${C.accent}33`, borderRadius: 100, padding: '2px 10px', color: C.accentText, fontFamily: C.fontMono, fontWeight: 600 }}>B: {SGD(coeData.catB.premium)}</span>
            </span>
          ) : (
            <span style={{ fontSize: C.xs, color: C.faint }}>Car prices indicative</span>
          )
        }
      />

      <ToolHero
        eyebrow="Singapore Car Loan Calculator"
        title="Be Ready to Drive."
        lede="Your salary, your cash, your real number. I'll do the math."
        badges={['50+ SG models', 'True cost incl. depreciation']}
      />

      <ToolDisclaimer>
        Educational tool only · Not financial advice · Not affiliated with any insurer or MAS-licensed entity · <RatesChecked mathRoute="/drive/the-math" />
      </ToolDisclaimer>

      {/* ── MAIN CONTENT ── */}
      <div style={{flex:1,display:'flex',justifyContent:'center',}} className="drive-body">
        <div style={{width:'100%',maxWidth:mode==='compare'?1140:660,transition:'max-width 0.4s ease'}}>

          <GaragePanel garage={garage} canSave={calculated && !!rA && canSaveToGarage}
            onSave={handleSaveToGarage} onLoad={handleLoadFromGarage}
            onDelete={handleDeleteFromGarage} onRename={handleRenameInGarage}/>

          {/* INPUT CARD */}
          <div style={{background:C.surface,border:`1.5px solid ${C.border}`,borderRadius:C.rXL,boxShadow:C.shadowMd,overflow:'hidden',marginBottom:20}}>
            <div style={{padding:'22px 28px 18px',borderBottom:`1px solid ${C.border}`,background:C.bg,display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12}}>
              <div>
                <div style={{fontSize:C.xs,fontWeight:700,color:C.accent,textTransform:'uppercase',letterSpacing:'0.14em',marginBottom:4}}>Step 1 · Your finances</div>
                <h2 style={{fontFamily:C.fontDisplay,fontSize:22,color:C.primary,lineHeight:1.1}}>Enter your details</h2>
              </div>
              <div style={{display:'flex',background:C.surface,border:`1.5px solid ${C.border}`,borderRadius:C.r,padding:3}}>
                {['single','compare'].map(m => (
                  <button key={m} type="button" onClick={() => { setMode(m); setCalculated(false) }}
                    aria-pressed={mode===m}
                    style={{padding:'7px 16px',fontSize:C.xs,fontWeight:700,letterSpacing:'0.06em',textTransform:'uppercase',cursor:'pointer',borderRadius:6,border:'none',fontFamily:C.fontBody,background:mode===m?C.ndtm:'transparent',color:mode===m?'#fff':C.muted,transition:'all 0.2s',boxShadow:mode===m?'0 2px 8px rgba(0,0,0,0.35)':'none'}}>
                    {m==='single'?'Single Car':'Compare Two'}
                  </button>
                ))}
              </div>
            </div>
            <div style={{padding:'22px 28px 26px'}}>
              <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:18,marginBottom:4}}>
                <MoneyInput grouped id="salary-input" label="Monthly Gross Salary" value={salary} onChange={handleSalary}
                  hint={salaryRaw && parseInt(salaryRaw)>0
                    ? `Take-home after CPF: S$${Math.floor(parseInt(salaryRaw)*0.8).toLocaleString('en-SG')}/mo · 30% limit: S$${Math.floor(parseInt(salaryRaw)*0.8*0.3).toLocaleString('en-SG')}/mo`
                    : 'Your gross income before CPF deductions'}/>
                <MoneyInput grouped id="down-input" label="Cash Downpayment" value={down} onChange={handleDown}
                  hint="More cash above the minimum means a smaller loan and less interest"/>
              </div>
              <MoreDetail
                title="Other loans or a joint loan"
                fields={[
                  { name: 'other loan payments', changed: hasAmount(existingDebtRaw), assume: 'no other loans' },
                  { name: 'joint loan', changed: isJointCarLoan, assume: 'the loan is only in your name' },
                ]}
              >
              <div>
                <MoneyInput grouped id="debt-input" label="Existing Monthly Debt Payments (optional)" value={existingDebt} onChange={handleExistingDebt}
                  hint={`${homeLoanFilled && existingDebtRaw === homeLoanFilled ? 'Filled with your home loan instalment. Add any other loans' : 'Home loan, other loans, credit cards and so on'}. They count against the bank's 55% TDSR limit alongside this car's instalment.`}/>
              </div>

              <div style={{marginTop:16}}>
                <button
                  type="button" onClick={() => setIsJointCarLoan(j => !j)} aria-pressed={isJointCarLoan}
                  style={{
                    display:'flex',alignItems:'center',gap:8,padding:'9px 14px',
                    background:isJointCarLoan?C.accentBg:C.bg,border:`1.5px solid ${isJointCarLoan?C.accent:C.border}`,
                    borderRadius:100,cursor:'pointer',fontSize:C.xs,fontWeight:700,
                    color:isJointCarLoan?C.accent:C.muted,fontFamily:C.fontBody,
                  }}
                >
                  {isJointCarLoan ? '✓ ' : ''} This is a joint car loan
                </button>
                {isJointCarLoan && (
                  <div style={{marginTop:12,maxWidth:340}}>
                    <div id="car-share-label" style={{fontSize:C.sm,fontWeight:600,color:C.primary,marginBottom:7}}>How&apos;s your share worked out?</div>
                    <Segmented
                      labelledBy="car-share-label"
                      value={carShareMode}
                      onChange={setCarShareMode}
                      options={[{value:'income',label:'By income'},{value:'manual',label:'Manual %'}]}
                    />
                    {carShareMode === 'income' ? (
                      <div style={{marginTop:10}}>
                        <MoneyInput grouped id="co-borrower-income" label="Co-borrower's monthly gross income" value={coBorrowerIncome} onChange={handleCoBorrowerIncome}
                          hint="Your share of the instalment = your income ÷ (your income + theirs), the same income-weighted apportionment a bank uses on a joint TDSR assessment."/>
                        {dSalary > 0 && (
                          <p style={{marginTop:8,fontSize:C.xs,color:C.muted,lineHeight:1.5}}>
                            Your share: <strong style={{color:C.accent,fontFamily:C.fontMono}}>{carSharePct.toFixed(1)}%</strong> of this loan&apos;s instalment counts against your own TDSR.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div style={{marginTop:10,maxWidth:160}}>
                        <PercentInput placeholder="0" id="manual-car-share-pct" label="Your share" value={manualCarSharePctRaw} onChange={(e: any) => setManualCarSharePctRaw(e.target.value)}/>
                      </div>
                    )}
                    <p style={{marginTop:10,fontSize:C.xs,color:C.muted,lineHeight:1.5}}>
                      The instalment itself doesn&apos;t change. This only affects how much of it counts against YOUR own TDSR limit below, since your co-borrower services the rest with their own income.
                    </p>
                  </div>
                )}
              </div>
              </MoreDetail>

              <SectionDivider align="center" label="Your budget range"/>
              <AffordabilityCeilingCard salary={dSalary} down={dDown} tenure={dTenure} existingDebt={dExistingDebt} mySharePct={carSharePct}/>

              <SectionDivider align="center" label="Loan tenure"/>
              <div style={{marginBottom:26}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
                  <div>
                    <div style={{fontSize:C.sm,fontWeight:600,color:C.text}}>How many years to repay?</div>
                    {calculated && <div style={{fontSize:C.xs,color:C.muted,marginTop:2}}>Drag to update results live</div>}
                  </div>
                  <div style={{display:'flex',alignItems:'baseline',gap:4}}>
                    <span style={{fontSize:C.hero,fontFamily:C.fontMono,fontWeight:500,color:C.primary,lineHeight:1}}>{tenure}</span>
                    <span style={{fontSize:C.sm,color:C.muted}}>year{tenure>1?'s':''}</span>
                  </div>
                </div>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:8,padding:'0 10px'}}>
                  {[1,2,3,4,5,6,7].map(y => (
                    <button key={y} type="button" onClick={() => setTenure(y)}
                      aria-label={`Set loan tenure to ${y} year${y>1?'s':''}`} aria-pressed={tenure===y}
                      style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:3,cursor:'pointer',background:'none',border:'none',padding:'4px 2px',minWidth:36,minHeight:44}}>
                      <div aria-hidden="true" style={{width:1,height:6,background:tenure===y?C.accent:C.border}}/>
                      <span style={{fontSize:C.xs,fontFamily:C.fontMono,color:tenure===y?C.accent:C.faint,fontWeight:tenure===y?700:400}}>{y}</span>
                    </button>
                  ))}
                </div>
                <input type="range" className="zz-slider" min={1} max={7} step={1} value={tenure}
                  onChange={e => setTenure(Number(e.target.value))}
                  aria-label="Loan tenure in years" aria-valuetext={`${tenure} year${tenure>1?'s':''}`}
                  style={{background:'transparent', '--slider-fill': trackStyle} as CSSProperties}/>
                <div style={{display:'flex',justifyContent:'space-between',marginTop:8}}>
                  <span style={{fontSize:C.xs,color:C.muted}}>↑ Less total interest</span>
                  <span style={{fontSize:C.xs,color:C.muted}}>Lower monthly payment ↓</span>
                </div>
              </div>

              <SectionDivider align="center" label="Choose your car"/>
              <div className={mode==='compare' ? 'compare-grid compare-grid--form' : undefined} style={{marginBottom:4}}>
                <div id="car-slot-a" tabIndex={-1} className="result-anchor">
                  <div style={{display:'flex',background:C.surface,border:`1.5px solid ${C.border}`,borderRadius:C.r,padding:3,marginBottom:14,width:'fit-content'}}>
                    {['new','used'].map(cnd => (
                      <button key={cnd} type="button" aria-pressed={conditionA===cnd}
                        onClick={() => { setConditionA(cnd); setCalculated(false) }}
                        style={{padding:'6px 14px',fontSize:C.xs,fontWeight:700,letterSpacing:'0.04em',textTransform:'uppercase',cursor:'pointer',borderRadius:6,border:'none',fontFamily:C.fontBody,background:conditionA===cnd?C.primary:'transparent',color:conditionA===cnd?C.bg:C.muted,transition:'all 0.2s'}}>
                        {cnd==='new'?'New Car':'Used Car'}
                      </button>
                    ))}
                  </div>
                  {conditionA === 'new' ? (
                    <CarPicker value={carA} onChange={(c: SetStateAction<null>) => { setCarA(c); setCustomPriceA(''); setCalculated(false) }} slot="A"
                      ceiling={calcCeiling(dSalary, dDown, dTenure, dExistingDebt, carSharePct)} down={dDown}
                      allCars={allCars} top5Cars={top5Cars} coeData={liveCOE}
                      customPrice={customPriceA} onCustomPrice={(v: SetStateAction<string>) => { setCustomPriceA(v); setCalculated(false) }}/>
                  ) : (
                    <>
                      <UsedCarForm slot="A" form={usedFormA} onForm={(f) => { setUsedFormA(f); if (!sameUsedCar(f, usedFormA)) setCalculated(false) }} onChange={setUsedCarA}/>
                      <p style={{marginTop:8,fontSize: '12px',color:C.faint,lineHeight:1.5}}>Kept in this browser. Your garage and shared links hold new cars only.</p>
                    </>
                  )}
                </div>
                {mode==='compare' && (
                  <div id="car-slot-b" tabIndex={-1} className="result-anchor">
                    <div style={{display:'flex',background:C.surface,border:`1.5px solid ${C.border}`,borderRadius:C.r,padding:3,marginBottom:14,width:'fit-content'}}>
                      {['new','used'].map(cnd => (
                        <button key={cnd} type="button" aria-pressed={conditionB===cnd}
                          onClick={() => { setConditionB(cnd); setCalculated(false) }}
                          style={{padding:'6px 14px',fontSize:C.xs,fontWeight:700,letterSpacing:'0.04em',textTransform:'uppercase',cursor:'pointer',borderRadius:6,border:'none',fontFamily:C.fontBody,background:conditionB===cnd?C.primary:'transparent',color:conditionB===cnd?C.bg:C.muted,transition:'all 0.2s'}}>
                          {cnd==='new'?'New Car':'Used Car'}
                        </button>
                      ))}
                    </div>
                    {conditionB === 'new' ? (
                      <CarPicker value={carB} onChange={(c: SetStateAction<null>) => { setCarB(c); setCustomPriceB(''); setCalculated(false) }} slot="B"
                        ceiling={calcCeiling(dSalary, dDown, dTenure, dExistingDebt, carSharePct)} down={dDown}
                        allCars={allCars} top5Cars={top5Cars} coeData={liveCOE}
                        customPrice={customPriceB} onCustomPrice={(v: SetStateAction<string>) => { setCustomPriceB(v); setCalculated(false) }}/>
                    ) : (
                      <>
                        <UsedCarForm slot="B" form={usedFormB} onForm={(f) => { setUsedFormB(f); if (!sameUsedCar(f, usedFormB)) setCalculated(false) }} onChange={setUsedCarB}/>
                        <p style={{marginTop:8,fontSize: '12px',color:C.faint,lineHeight:1.5}}>Kept in this browser. Your garage and shared links hold new cars only.</p>
                      </>
                    )}
                  </div>
                )}
              </div>

              <CalcButton variant="dark" missing={missing} onCalc={handleCalc}>
                {calculated
                  ? 'See my answer  ↓'
                  : mode==='compare'
                    ? `Compare ${effCarA?.short??effCarA?.name} vs ${effCarB?.short??effCarB?.name}  →`
                    : `Check if I can afford the ${effCarA?.short??effCarA?.name}  →`}
              </CalcButton>
              {calculated && <p style={{marginTop:8,textAlign:'center',fontSize:C.xs,color:C.muted}}>Results update live as you drag the tenure slider</p>}
              <AutosaveIndicator justSaved={justSaved} C={C} style={{ textAlign: 'center' }} />
              {/* COE used in calculation */}
              <div style={{marginTop:8,padding:'8px 12px',background:C.bg,borderRadius:C.r,border:`1px solid ${C.border}`,display:'flex',alignItems:'center',justifyContent:'center',gap:12,flexWrap:'wrap'}}>
                <span style={{fontSize:C.xs,color:C.faint}}>COE used in calculations:</span>
                {coeLoading
                  ? <span style={{fontSize:C.xs,color:C.faint}}>Fetching live COE…</span>
                  : coeData
                    ? <><span style={{fontSize:C.xs,fontFamily:C.fontMono,fontWeight:700,color:C.primary}}>Cat A: {SGD(coeData.catA.premium)}</span><span style={{fontSize:C.xs,color:C.faint}}>·</span><span style={{fontSize:C.xs,fontFamily:C.fontMono,fontWeight:700,color:C.primary}}>Cat B: {SGD(coeData.catB.premium)}</span><span style={{color:C.faint,fontSize: '12px'}}> · {coeData.month} · Live from LTA</span></>
                    : <><span style={{fontSize:C.xs,fontFamily:C.fontMono,fontWeight:700,color:C.amberText}}>Cat A: ~{SGD(COE_FALLBACK.catA)}</span><span style={{fontSize:C.xs,color:C.faint}}>·</span><span style={{fontSize:C.xs,fontFamily:C.fontMono,fontWeight:700,color:C.amberText}}>Cat B: ~{SGD(COE_FALLBACK.catB)}</span><span style={{color:C.amberText,fontSize: '12px'}}> · {isCoeFallbackStale() ? `⚠ Estimate may be outdated, as of ${COE_FALLBACK_AS_OF}` : `Estimated as of ${COE_FALLBACK_AS_OF}. Live LTA data is temporarily unavailable`}</span></>
                }
                {/* Always reachable, whether live or not — "is the feed
                    actually working?" should never require reading code. */}
                <a href="/drive/data-status" style={{display:'inline-flex',alignItems:'center',minHeight:'var(--tap-min)',fontSize: '12px',color:C.faint,textDecoration:'underline'}}>
                  {coeLoading ? 'Data status' : coeStatus === 'live' ? '✓ Live · data status' : 'Why? · data status'}
                </a>
              </div>
              <p style={{marginTop:6,textAlign:'center',fontSize:C.xs,color:C.faint}}>
                Prices indicative incl. COE{carsUpdatedAt ? ` · Car prices as of ${new Date(carsUpdatedAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''} · Figures based on latest applicable policies · Educational tool only
              </p>
            </div>
          </div>

          {/* RESULTS */}
          <div ref={resultsRef} tabIndex={-1} className="result-anchor" role="region" aria-label="Your answer">
            {mode==='single'
              ? <>
                  <ResultPanel r={rA} tenure={dTenure} visible={!!rA}/>
                  {rA && <OwnCarCard r={rA}/>}
                </>
              : (
                <div>
                  {(rA||rB) && (
                    <div style={{marginBottom:12,display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8}}>
                      <span style={{fontSize:C.sm,fontWeight:700,color:C.primary,fontFamily:C.fontDisplay,fontStyle:'italic'}}>Side-by-side comparison</span>
                      {rA&&rB&&rA.monthly&&rB.monthly && (
                        <div style={{display:'flex',alignItems:'center',gap:8,background:C.surface,border:`1px solid ${C.border}`,borderRadius:100,padding:'5px 14px',boxShadow:C.shadow}}>
                          <span style={{fontSize:C.xs,color:C.muted}}>Monthly diff:</span>
                          <span style={{fontSize:C.sm,fontFamily:C.fontMono,fontWeight:700,color:C.primary}}>{SGD(Math.abs(rA.monthly-rB.monthly))}/mo</span>
                          <span style={{fontSize:C.xs,color:C.accent,fontWeight:600}}>({rA.monthly<rB.monthly?`${rA.car.short} cheaper`:`${rB.car.short} cheaper`})</span>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="compare-grid">
                    <ResultPanel r={rA} tenure={dTenure} visible={!!rA} slim/>
                    <ResultPanel r={rB} tenure={dTenure} visible={!!rB} slim/>
                  </div>
                  {rA&&rB&&rA.canDown&&rB.canDown && (
                    <SaveResultImage card={{
                      tool: 'DriveReady',
                      title: `${rA.car.short} or ${rB.car.short}?`,
                      verdict: `${rA.totalCoo <= rB.totalCoo ? rA.car.short : rB.car.short} costs less`,
                      tone: 'good',
                      headline: { label: 'Difference in total cost', value: SGD(Math.abs(rA.totalCoo - rB.totalCoo)) },
                      sentence: `Over ${dTenure} years, with the downpayment and every instalment counted. Monthly instalments differ by ${SGD(Math.abs(rA.monthly - rB.monthly))}.`,
                      rows: [
                        { label: `${rA.car.short}: monthly`, value: `${SGD(rA.monthly)}/mo` },
                        { label: `${rB.car.short}: monthly`, value: `${SGD(rB.monthly)}/mo` },
                        { label: `${rA.car.short}: total cost`, value: SGD(rA.totalCoo) },
                        { label: `${rB.car.short}: total cost`, value: SGD(rB.totalCoo) },
                        { label: `${rA.car.short}: burden on pay`, value: `${(rA.ratio * 100).toFixed(1)}%` },
                        { label: `${rB.car.short}: burden on pay`, value: `${(rB.ratio * 100).toFixed(1)}%` },
                      ],
                    }} />
                  )}
                  {rA&&rB&&rA.canDown&&rB.canDown && (
                    <div style={{marginTop:12,background:C.surface,border:`1.5px solid ${C.border}`,borderRadius:C.rL,padding:'20px 24px',boxShadow:C.shadowMd}}>
                      <div style={{fontFamily:C.fontDisplay,fontSize:20,color:C.primary,marginBottom:4}}>Total cost over {dTenure} years</div>
                      <p style={{fontSize:C.sm,color:C.muted,marginBottom:18}}>Downpayment + all monthly instalments combined</p>
                      {[{r:rA,slot:'A',color:C.primary,badge:C.ndtm},{r:rB,slot:'B',color:C.blue,badge:C.blue}].map(({r,slot,color,badge}) => {
                        const maxTco = Math.max(rA.totalCoo, rB.totalCoo)
                        const pct = (r.totalCoo/maxTco)*100
                        const cheaper = r.totalCoo <= Math.min(rA.totalCoo,rB.totalCoo)
                        return (
                          <div key={slot} style={{marginBottom:16}}>
                            <div style={{display:'flex',justifyContent:'space-between',marginBottom:7,alignItems:'center'}}>
                              <div style={{display:'flex',alignItems:'center',gap:10}}>
                                <span style={{background:badge,color:'#fff',fontSize:C.xs,fontWeight:700,borderRadius:4,padding:'2px 8px',fontFamily:C.fontMono}}>{slot}</span>
                                <span style={{fontSize:C.sm,fontWeight:600,color:C.text}}>{r.car.name}</span>
                                {cheaper && <span style={{fontSize:C.xs,fontWeight:700,color:C.accentText,background:C.accentBg,border:`1px solid ${C.accent}44`,borderRadius:100,padding:'1px 8px'}}>CHEAPER</span>}
                              </div>
                              <span style={{fontSize:C.lg,fontFamily:C.fontMono,fontWeight:700,color}}>{SGD(r.totalCoo)}</span>
                            </div>
                            <div style={{height:8,background:C.bg,borderRadius:4,overflow:'hidden',border:`1px solid ${C.border}`}}>
                              <div style={{height:'100%',width:`${pct}%`,background:color,borderRadius:4,transition:'width 1s cubic-bezier(0.16,1,0.3,1) 0.3s'}}/>
                            </div>
                          </div>
                        )
                      })}
                      <div style={{marginTop:16,paddingTop:16,borderTop:`1px solid ${C.border}`,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                        <div>
                          <div style={{fontSize:C.sm,fontWeight:600,color:C.text}}>Choosing {rA.totalCoo<=rB.totalCoo?rA.car.short:rB.car.short} saves you</div>
                          <div style={{fontSize:C.xs,color:C.muted,marginTop:2}}>over the full {dTenure}-year loan period</div>
                        </div>
                        <span style={{fontFamily:C.fontDisplay,fontSize:C.xxl,color:C.accent}}>{SGD(Math.abs(rA.totalCoo-rB.totalCoo))}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>

    </div>
  )
}
