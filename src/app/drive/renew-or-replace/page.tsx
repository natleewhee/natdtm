'use client'

import { useState, useEffect, useMemo, type ReactPortal, type ReactNode, type ReactElement, type Key, type JSXElementConstructor, type SetStateAction } from 'react'
import Link from 'next/link'
import { calcRenewOption, calcBuyNewOption, calcBuyUsedOption, getVerdict, calcARF, calcPARF, calcCOERebate, getAnnualMaintenance, calcEEAI, parfRegimeForAge, registrationDateForAge, MAINTENANCE_BY_BRAND } from './renew-math'
import { COE_FALLBACK, omvToLtv } from '@/lib/drive/calc'
import { pqpFor, coePaidFor, sgMonth } from '@/lib/drive/coe-history'
import { useCoeHistory } from '@/components/drive/useCoeHistory'
import CalcButton from '@/components/shared/CalcButton'
import ShellHeader from '@/components/shared/ShellHeader'
import { SGD, parseMoney } from '@/lib/shared/money'
import { MoneyInput, Slider, SelectInput } from '@/components/shared/inputs'
import { C } from '@/lib/drive/theme'
import { loadMyNumbers, loadToolInputs } from '@/lib/shared/profile'
import { fillKnown, knownBasics } from '@/lib/shared/basics'
import { useKeepForm } from '@/components/shared/useKeepForm'
import FormNote from '@/components/shared/FormNote'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount } from '@/lib/shared/moreDetail'
import { useRevealResult } from '@/components/shared/useRevealResult'
import Button from '@/components/shared/Button'
import SaveResultImage from '@/components/shared/SaveResultImage'

// Magnitudes only: signs are carried by the surrounding copy.
const absSGD = (n: number) => SGD(Math.abs(n))
// Reuses the same fallback constant as the main calculator (src/lib/calc.js)
// instead of keeping a second copy that can drift out of sync with it.
const PQP_FALLBACK = COE_FALLBACK
const BRAND_OPTIONS = Object.entries(MAINTENANCE_BY_BRAND)
  .sort((a,b) => a[1].label.localeCompare(b[1].label))
  .map(([key,val]) => ({ key, label: val.label }))

// ─── SMALL UI COMPONENTS ─────────────────────────────────────────────────────
// Form fields come from the shared kit (components/shared/inputs.tsx); the
// layout pieces below are this page's own.

const into = (set: (v: string) => void) => (e: any) => set(e.target.value)
const num = parseMoney

function BrandSelect({ id, value, onChange }: { id?: any; value?: any; onChange?: any; }) {
  return (
    <SelectInput
      id={id} label="Brand" value={value} onChange={(e: Record<string, any>) => onChange(e.target.value)}
      options={BRAND_OPTIONS.map(b => ({ value: b.key, label: b.label }))}
    />
  )
}
function Label({ children }: { children?: any; }) {
  return <div style={{fontSize:C.xs,fontWeight:700,color:C.primary,textTransform:'uppercase',letterSpacing:'0.1em',marginBottom:4}}>{children}</div>
}
function Hint({ children }: { children?: any; }) {
  return <div style={{fontSize: '12px',color:C.faint,marginBottom:6,lineHeight:1.5}}>{children}</div>
}
function Card({ children, highlight=false }: { children?: any; highlight?: any; }) {
  return (
    <div style={{background:C.surface,border:`1.5px solid ${highlight?C.accent:C.border}`,borderRadius:C.rL,padding:20,boxShadow:C.shadow}}>
      {children}
    </div>
  )
}
function SectionTitle({ children }: { children?: any; }) {
  return <div style={{fontFamily:C.fontDisplay,fontSize:16,color:C.primary,marginBottom:16}}>{children}</div>
}

// ─── RESULT CARD ─────────────────────────────────────────────────────────────
const yearsText = (r: any) => {
  const n = Number(r.renewYears || r.usefulYears || r.years)
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'year' : 'years'}`
}

function ResultCard({ result, isWinner }: { result?: any; isWinner?: any; }) {
  const LABELS = { renew:'Renew', new:'Buy New', used:'Buy Used' }
  const ICONS = { renew:'↻', new:'🚗', used:'🔄' }
  const label = result.type === 'renew'
    ? `Renew ${result.renewYears} years`
    : result.type === 'new' ? 'Buy new' : 'Buy used'

  return (
    <div style={{background:C.surface,border:`2px solid ${isWinner?C.accent:C.border}`,borderRadius:C.rL,overflow:'hidden',boxShadow:isWinner?`0 0 0 3px ${C.accentBg},${C.shadow}`:C.shadow}}>
      <div style={{padding:'12px 16px',background:isWinner?C.accentBg:C.bg,borderBottom:`1px solid ${C.border}`,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div style={{fontWeight:700,fontSize:C.sm,color:isWinner?C.accentText:C.muted}}>{label}</div>
        {isWinner && <span style={{fontSize:C.xs,fontWeight:700,color:C.accent,background:C.surface,border:`1px solid ${C.accent}55`,borderRadius:100,padding:'2px 10px'}}>Cheapest</span>}
      </div>
      <div style={{padding:16}}>
        {/* Annual cost — the headline */}
        <div style={{marginBottom:14,padding:'12px 14px',background:isWinner?C.accentBg:C.bg,borderRadius:C.r}}>
          <div style={{fontSize:C.xs,color:C.muted,marginBottom:2}}>Annual cost</div>
          <div style={{fontFamily:C.fontMono,fontSize:C.xl,fontWeight:700,color:isWinner?C.accent:C.primary}}>{absSGD(result.annual)}<span style={{fontSize:C.xs,fontWeight:400,color:C.faint}}> /year</span></div>
        </div>
        {/* Total cost secondary */}
        <div style={{display:'flex',justifyContent:'space-between',marginBottom:10,paddingBottom:10,borderBottom:`1px solid ${C.border}`}}>
          <span style={{fontSize:C.xs,color:C.muted}}>Total over {yearsText(result)}</span>
          <span style={{fontSize:C.sm,fontFamily:C.fontMono,fontWeight:700,color:C.text}}>{absSGD(result.totalCost)}</span>
        </div>
        {/* Breakdown */}
        <div style={{display:'flex',flexDirection:'column',gap:5}}>
          {result.type === 'renew' && <>
            <Row k={`COE renewal (${result.renewYears===5?'50%':'100%'} of PQP)`} v={absSGD(result.breakdown.renewalCost)} />
            <Row k="Scrap value given up" v={absSGD(result.breakdown.opportunityCost)} />
            <Row k={`Maintenance (${result.renewYears}yr)`} v={absSGD(result.breakdown.maintenance)} />
            <Row k="Recovery at end (PARF)" v={recovered(result)} positive />
          </>}
          {result.type === 'new' && <>
            <Row k="Downpayment" v={absSGD(result.breakdown.downpayment)} />
            <Row k="Loan + interest" v={absSGD(result.breakdown.instalments)} />
            <Row k={`Maintenance (${result.years}yr)`} v={absSGD(result.breakdown.maintenance)} />
            <Row k="Recovery at end (PARF+COE)" v={recovered(result)} positive />
          </>}
          {result.type === 'used' && <>
            <Row k="Purchase price" v={absSGD(result.breakdown.purchasePrice)} />
            <Row k={`Maintenance (${result.usefulYears?.toFixed(0)}yr)`} v={absSGD(result.breakdown.maintenance)} />
            <Row k="Recovery at end (PARF)" v={recovered(result)} positive />
            <div style={{marginTop:6,padding:'7px 10px',background:C.blueBg,borderRadius:C.r,fontSize:C.xs,color:C.blueText}}>
              Cost per remaining COE year: <strong>{absSGD(result.costPerCOEYear)}/yr</strong>
            </div>
          </>}
          {result.type === 'new' && result.monthly > 0 && (
            <div style={{marginTop:6,padding:'7px 10px',background:result.canAfford?C.accentBg:C.amberBg,borderRadius:C.r,fontSize:C.xs,color:result.canAfford?C.accentText:C.amberText}}>
              Monthly: <strong>{absSGD(result.monthly)}</strong>{result.ratio?` · ${(result.ratio*100).toFixed(0)}% of take-home`:''}
            </div>
          )}
        </div>
        {/* Warnings */}
        {result.finalCoe && (
          <div style={{marginTop:10,padding:'8px 10px',background:C.amberBg,borderRadius:C.r,fontSize:C.xs,color:C.amberText,lineHeight:1.5}}>
            ⚠ After 5 years, this car must be deregistered. Budget for a replacement. This cost is not included above.
          </div>
        )}
        {result.batteryRisk && (
          <div style={{marginTop:8,padding:'8px 10px',background:C.amberBg,borderRadius:C.r,fontSize:C.xs,color:C.amberText,lineHeight:1.5}}>
            ⚡ EV battery risk at age {result.endAge}: potential S$15k–30k replacement cost not included.
          </div>
        )}
      </div>
    </div>
  )
}
const recovered = (r: any) => (r.breakdown.recoveryAtEnd > 0 ? `−${absSGD(r.breakdown.recoveryAtEnd)}` : 'S$0')

function Row({ k, v, positive }: { k?: any; v?: any; positive?: any; }) {
  return (
    <div style={{display:'flex',justifyContent:'space-between',fontSize:C.xs}}>
      <span style={{color:C.muted}}>{k}</span>
      <span style={{fontFamily:C.fontMono,fontWeight:600,color:positive?C.accent:C.text}}>{v}</span>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function RenewOrReplacePage() {
  const history = useCoeHistory()

  // Current car
  const [carAge,       setCarAge]       = useState(7)
  const [monthsLeft,   setMonthsLeft]   = useState(36)
  const [brandKey,     setBrandKey]     = useState('toyota')
  const [omvRaw,       setOmvRaw]       = useState('27000')
  const [pqpOverride,  setPqpOverride]  = useState('')
  const [coeType,      setCoeType]      = useState('catA')
  const [isEVCurrent,  setIsEVCurrent]  = useState(false)
  const [maintOverride,setMaintOverride]= useState('')

  // New car
  const [newPrice,     setNewPrice]     = useState('200000')
  const [newOmvRaw,    setNewOmvRaw]    = useState('27000')
  const [newIsEV,      setNewIsEV]      = useState(false)
  const [newBrand,     setNewBrand]     = useState('toyota')
  const [salary,       setSalary]       = useState('')
  const [downpayment,  setDownpayment]  = useState('')
  const [tenure,       setTenure]       = useState(7)

  // Used car
  const [usedPrice,    setUsedPrice]    = useState('80000')
  const [usedAge,      setUsedAge]      = useState(5)
  const [usedMonths,   setUsedMonths]   = useState(60)
  const [usedMileage,  setUsedMileage]  = useState(60000)
  const [usedBrand,    setUsedBrand]    = useState('toyota')
  const [usedOmvRaw,   setUsedOmvRaw]   = useState('27000')

  // Which options to show
  const [showRenew5,   setShowRenew5]   = useState(true)
  const [showRenew10,  setShowRenew10]  = useState(true)
  const [showNew,      setShowNew]      = useState(true)
  const [showUsed,     setShowUsed]     = useState(false)

  const [results, setResults] = useState<any>(null)
  const { ref: resultRef, reveal } = useRevealResult()
  // The renewal price for this month, averaged from the last three months of
  // bids. Without them, the last premium on record, labelled as an estimate.
  const livePqp = useMemo(() => (history ? pqpFor(history, sgMonth(new Date())) : null), [history])
  const bidsTo = livePqp?.months.at(-1)
  const pqpBasis = `average of 3 months of bids to ${bidsTo}`
  const pqp: Record<string, number> = livePqp ? { catA: livePqp.catA, catB: livePqp.catB } : PQP_FALLBACK
  const nothingPicked = !showRenew5 && !showRenew10 && !showNew && !showUsed
  // The loan limit is a rule set by the car's OMV, not a choice.
  const loanCap = omvToLtv(num(newOmvRaw)).loanCap

  // What you typed here last time, with a blank salary filled from setup or
  // another tool.
  const [ready, setReady] = useState(false)
  const [restored, setRestored] = useState(false)
  const [filledFrom, setFilledFrom] = useState<Record<string, string>>({})
  useKeepForm('renew', ready, {
    carAge, monthsLeft, brandKey, omvRaw, pqpOverride, coeType, isEVCurrent, maintOverride,
    newPrice, newOmvRaw, newIsEV, newBrand, salary, downpayment, tenure,
    usedPrice, usedAge, usedMonths, usedMileage, usedBrand, usedOmvRaw,
    showRenew5, showRenew10, showNew, showUsed, filledFrom,
  })
  useEffect(() => {
    const saved = loadToolInputs('renew')
    const known = { salary: knownBasics(loadMyNumbers()).monthlySalary }
    const { form } = fillKnown({ salary: '', ...saved }, known, saved?.filledFrom)
    const texts: Record<string, (v: string) => void> = {
      brandKey: setBrandKey, omvRaw: setOmvRaw, pqpOverride: setPqpOverride, coeType: setCoeType, maintOverride: setMaintOverride,
      newPrice: setNewPrice, newOmvRaw: setNewOmvRaw, newBrand: setNewBrand, salary: setSalary, downpayment: setDownpayment,
      usedPrice: setUsedPrice, usedBrand: setUsedBrand, usedOmvRaw: setUsedOmvRaw,
    }
    const numbers: Record<string, (v: number) => void> = {
      carAge: setCarAge, monthsLeft: setMonthsLeft, tenure: setTenure, usedAge: setUsedAge, usedMonths: setUsedMonths, usedMileage: setUsedMileage,
    }
    const flags: Record<string, (v: boolean) => void> = {
      isEVCurrent: setIsEVCurrent, newIsEV: setNewIsEV, showRenew5: setShowRenew5, showRenew10: setShowRenew10, showNew: setShowNew, showUsed: setShowUsed,
    }
    for (const [k, v] of Object.entries(form as Record<string, unknown>)) {
      if (typeof v === 'string') texts[k]?.(v)
      else if (typeof v === 'number' && Number.isFinite(v)) numbers[k]?.(v)
      else if (typeof v === 'boolean') flags[k]?.(v)
    }
    setFilledFrom(known)
    setRestored(!!saved)
    setReady(true)
  }, [])

  const activePQP = num(pqpOverride) > 0 ? num(pqpOverride) : pqp[coeType]
  // The rebate for unused months is a share of what this car's COE cost, not of today's price.
  const coePaid = history ? coePaidFor(history, { monthsRemaining: monthsLeft, ageYears: carAge }) : null
  const coePaidNow = coePaid ? coePaid[coeType as 'catA' | 'catB'] : activePQP
  const omv = num(omvRaw)
  const arf = calcARF(omv)
  const eeai = isEVCurrent ? calcEEAI(arf, registrationDateForAge(carAge)) : 0
  const netArf = Math.max(0, arf - eeai)
  const parfNow = calcPARF(netArf, carAge, parfRegimeForAge(carAge))
  const coeRebateNow = calcCOERebate(coePaidNow, monthsLeft)
  const customMaint = maintOverride.trim() !== '' ? num(maintOverride) : null

  const missing = [
    ...((showRenew5 || showRenew10) && !(omv > 0) ? [{ id: 'ror-car-omv', label: "your car's OMV" }] : []),
    ...(showNew && !(num(newPrice) > 0) ? [{ id: 'ror-car-price-incl-coe', label: "the new car's price" }] : []),
    ...(showNew && !(num(newOmvRaw) > 0) ? [{ id: 'ror-car-omv-2', label: "the new car's OMV" }] : []),
    ...(showUsed && !(num(usedPrice) > 0) ? [{ id: 'ror-asking-price', label: 'the asking price' }] : []),
    ...(showUsed && !(num(usedOmvRaw) > 0) ? [{ id: 'ror-car-omv-3', label: "the used car's OMV" }] : []),
  ]

  const comparisionYears = 10 // align all options to 10-year horizon where possible

  const calculate = () => {
    const opts = []

    const baseRenewInputs = {
      carAge, monthsRemaining: monthsLeft, pqp: activePQP, coePaid: coePaidNow,
      omv, ves: 0, isEV: isEVCurrent, brandKey, customMaintenance: customMaint,
    }

    if (showRenew5)  opts.push({ ...calcRenewOption({...baseRenewInputs, renewYears:5}),  typeLabel:'Renew 5 years'  })
    if (showRenew10) opts.push({ ...calcRenewOption({...baseRenewInputs, renewYears:10}), typeLabel:'Renew 10 years' })

    if (showNew) {
      const rateTier = newIsEV ? (newBrand==='tesla'?'tesla':'green') : 'ice'
      opts.push({
        ...calcBuyNewOption({
          price: num(newPrice),
          omv: num(newOmvRaw),
          ves: 0, isEV: newIsEV,
          salary: num(salary),
          downpayment: num(downpayment),
          tenure, loanCap, rateTier,
          brandKey: newBrand, years: comparisionYears,
          customMaintenance: customMaint,
        }),
        typeLabel: 'Buy new',
      })
    }

    if (showUsed) {
      opts.push({
        ...calcBuyUsedOption({
          price: num(usedPrice),
          carAge: usedAge, monthsRemaining: usedMonths,
          mileage: usedMileage,
          omv: num(usedOmvRaw),
          brandKey: usedBrand, customMaintenance: customMaint,
        }),
        typeLabel: 'Buy used',
      })
    }

    if (opts.length === 0) return
    const verdict = getVerdict(opts)
    setResults({ opts, verdict })
    reveal()
  }

  return (
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',background:C.bg,fontFamily:C.fontBody}}>

      <ShellHeader
        title="Renew or Replace?"
        backHref="/drive"
        links={[{ href: '/drive/renew-or-replace/the-math', label: 'The Math' }]}
      />

      <div style={{background:C.bg,borderBottom:`1px solid ${C.border}`,padding:'8px 24px',textAlign:'center'}}>
        <p style={{fontSize: 12,color:C.faint,margin:0}}>Educational tool only · Not financial advice · Not affiliated with any dealer or MAS-licensed entity</p>
      </div>

      <div style={{flex:1,maxWidth:960,margin:'0 auto',width:'100%',padding:'32px 16px 80px'}}>

        {/* Hero */}
        <div style={{textAlign:'center',marginBottom:32}}>
          <h1 style={{fontFamily:C.fontDisplay,fontSize:'clamp(26px,5vw,40px)',color:C.primary,margin:'0 0 10px',lineHeight:1.2}}>Renew or Replace?</h1>
          <p style={{fontSize:C.base,color:C.muted,maxWidth:540,margin:'0 auto 12px',lineHeight:1.7}}>Compare every option by annual cost: renewing your COE for 5 or 10 years, buying a new car, or buying used.</p>
          {livePqp ? (
            <div style={{display:'inline-flex',alignItems:'center',gap:8,padding:'5px 14px',background:C.accentBg,borderRadius:100,border:`1px solid ${C.accent}33`,fontSize:C.xs,color:C.accentText}}>
              Renewal price (PQP) · Cat A: <strong>{absSGD(pqp.catA)}</strong> · Cat B: <strong>{absSGD(pqp.catB)}</strong> · {pqpBasis}
            </div>
          ) : (
            <div style={{display:'inline-flex',alignItems:'center',gap:8,padding:'5px 14px',background:C.amberBg,borderRadius:100,border:`1px solid ${C.amber}33`,fontSize:C.xs,color:C.amberText}}>
              Renewal prices are estimates: COE bidding results could not be loaded
            </div>
          )}
        </div>

        {/* What to compare */}
        <FormNote restored={restored} />
        <Card>
          <SectionTitle>What do you want to compare?</SectionTitle>
          <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {[
              ['showRenew5',  showRenew5,  setShowRenew5,  'Renew 5 years (50% PQP)'],
              ['showRenew10', showRenew10, setShowRenew10, 'Renew 10 years (100% PQP)'],
              ['showNew',     showNew,     setShowNew,     'Buy new car'],
              ['showUsed',    showUsed,    setShowUsed,    'Buy used car'],
            ].map(([id, val, set, lbl]: any[]) => (
              <button key={id} type="button" aria-pressed={val} onClick={()=>set(!val)}
                style={{padding:'8px 16px',borderRadius:100,border:`1.5px solid ${val?C.accent:C.border}`,background:val?C.accentBg:C.surface,color:val?C.accentText:C.muted,fontSize:C.sm,fontWeight:val?700:400,cursor:'pointer',fontFamily:C.fontBody,transition:'all 0.15s'}}>
                {val?'✓ ':''}{lbl}
              </button>
            ))}
          </div>
          <div style={{marginTop:12,padding:'8px 12px',background:C.bg,borderRadius:C.r,fontSize:C.xs,color:C.muted,lineHeight:1.6}}>
            <strong style={{color:C.primary}}>LTA rule:</strong> For Cat A/B cars, 5-year renewal can only be done <strong>once</strong>. After it expires, the car must be deregistered. 10-year renewal can be repeated indefinitely.
          </div>
        </Card>

        <div style={{height:20}}/>

        {/* Current car */}
        <Card>
          <SectionTitle>Your current car</SectionTitle>
          <div className="ror-pair">
            <Slider id="ror-car-age" label="Car age" value={carAge} onChange={setCarAge} min={1} max={15} unit=" years" hint="How old is your car now?"/>
            <Slider id="ror-months-remaining-on-coe" label="Months remaining on COE" value={monthsLeft} onChange={setMonthsLeft} min={1} max={120} unit=" months"/>
            <MoneyInput id="ror-car-omv" label="Car OMV" hint="Check via OneMotoring vehicle enquiry" value={omvRaw} onChange={into(setOmvRaw)}/>
            <div>
              <Label>COE Category</Label>
              <div className="ror-options" role="group" aria-label="COE category">
                {[['catA','Cat A','Up to 1,600cc and 97kW; EV up to 110kW'],['catB','Cat B','Anything bigger or more powerful']].map(([v,l,s]) =>(
                  <button key={v} type="button" aria-pressed={coeType===v} onClick={()=>setCoeType(v)} style={{padding:'9px 12px',borderRadius:C.r,border:`1.5px solid ${coeType===v?C.accent:C.border}`,background:coeType===v?C.accentBg:C.surface,cursor:'pointer',textAlign:'left',fontFamily:C.fontBody}}>
                    <div style={{fontSize:C.sm,fontWeight:700,color:coeType===v?C.accent:C.primary}}>{l}</div>
                    <div style={{fontSize:C.xs,color:C.muted}}>{s}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Computed values */}
          <div className="ror-stats" style={{marginTop:16}}>
            {[
              ['PARF if scrapped now', absSGD(parfNow), C.accent],
              ['COE rebate now', absSGD(coeRebateNow), C.accent],
              ['Total scrap value', absSGD(parfNow+coeRebateNow), C.primary],
              ['Est. annual maintenance', absSGD(getAnnualMaintenance(brandKey, carAge))+'/yr', C.muted],
            ].map(([k,v,col]) =>(
              <div key={k} style={{background:C.bg,borderRadius:C.r,padding:'10px 12px',border:`1px solid ${C.border}`}}>
                <div style={{fontSize: '12px',color:C.faint,marginBottom:3}}>{k}</div>
                <div style={{fontSize:C.sm,fontFamily:C.fontMono,fontWeight:700,color:col}}>{v}</div>
              </div>
            ))}
          </div>

          {coePaid && (
            <p style={{margin:'8px 0 0',fontSize:C.xs,color:C.muted,lineHeight:1.5}}>
              The COE rebate is a share of what this COE cost when it started in {coePaid.month}: about {SGD(coePaid.fiveYear ? coePaidNow / 2 : coePaidNow)}{coePaid.fiveYear ? ', as a 5-year renewal. A car on a 5-year renewal can’t renew again, so check its log card before comparing renewals' : coePaid.renewed ? ', as a renewal' : ''}.
            </p>
          )}

          {/* PQP display + override */}
          <div style={{marginTop:14,padding:'10px 14px',background:C.bg,borderRadius:C.r,border:`1px solid ${C.border}`}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
              <div style={{fontSize:C.xs,color:C.muted}}>
                COE renewal price (PQP, {coeType==='catA'?'Cat A':'Cat B'}): <strong style={{color:C.primary}}>{absSGD(activePQP)}</strong>
                {livePqp && !pqpOverride && <span style={{color:C.accent,marginLeft:6,fontSize: '12px'}}>· {pqpBasis}</span>}
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:10}}>
              <div style={{padding:'8px 12px',background:C.accentBg,borderRadius:C.r,border:`1px solid ${C.accent}33`}}>
                <div style={{fontSize: '12px',color:C.accentText,marginBottom:2}}>5-year renewal cost (50% PQP)</div>
                <div style={{fontFamily:C.fontMono,fontWeight:700,color:C.primary,fontSize:C.base}}>{absSGD(activePQP*0.5)}</div>
              </div>
              <div style={{padding:'8px 12px',background:C.blueBg,borderRadius:C.r,border:`1px solid ${C.blue}33`}}>
                <div style={{fontSize: '12px',color:C.blueText,marginBottom:2}}>10-year renewal cost (100% PQP)</div>
                <div style={{fontFamily:C.fontMono,fontWeight:700,color:C.primary,fontSize:C.base}}>{absSGD(activePQP)}</div>
              </div>
            </div>
          </div>
          <MoreDetail
            title="Brand, electric, or your own cost figures"
            fields={[
              { name: 'brand', changed: brandKey !== 'toyota', assume: 'Toyota maintenance costs' },
              { name: 'electric car', changed: isEVCurrent, assume: 'petrol or hybrid' },
              { name: 'renewal price', changed: hasAmount(pqpOverride) },
              { name: 'maintenance figure', changed: hasAmount(maintOverride) },
            ]}
          >
          <div className="ror-pair">
            <BrandSelect id="ror-brand-1" value={brandKey} onChange={setBrandKey}/>
            <div>
              <Label>Electric vehicle?</Label>
              <Hint>Changes the PARF rebate you get back</Hint>
              <div className="ror-options" role="group" aria-label="Is your current car electric?">
                {[['yes','Yes, plug-in'],['no','No, petrol or hybrid']].map(([v,l]) =>(
                  <button key={v} type="button" aria-pressed={isEVCurrent===(v==='yes')} onClick={()=>setIsEVCurrent(v==='yes')} style={{padding:'9px 12px',borderRadius:C.r,border:`1.5px solid ${isEVCurrent===(v==='yes')?C.accent:C.border}`,background:isEVCurrent===(v==='yes')?C.accentBg:C.surface,cursor:'pointer',fontFamily:C.fontBody,fontSize:C.sm,fontWeight:700,color:isEVCurrent===(v==='yes')?C.accent:C.primary}}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
              <div className="ror-pair" style={{marginTop:10}}>
                <MoneyInput id="ror-override-pqp" label="Override PQP" hint="Leave blank to use this month's average" value={pqpOverride} onChange={into(setPqpOverride)}/>
                <MoneyInput id="ror-annual-maintenance-override" label="Annual maintenance override" hint={`Our estimate: ${absSGD(getAnnualMaintenance(brandKey,carAge))}/yr`} value={maintOverride} onChange={into(setMaintOverride)}/>
              </div>
          </MoreDetail>
        </Card>

        {/* New car section */}
        {showNew && (
          <>
            <div style={{height:20}}/>
            <Card>
              <SectionTitle>Replacement: new car</SectionTitle>
              <div className="ror-pair">
                <MoneyInput id="ror-car-price-incl-coe" label="Car price (incl. COE)" hint="Enter the price the dealer quoted you" value={newPrice} onChange={into(setNewPrice)}/>
                <MoneyInput id="ror-car-omv-2" label="Car OMV" hint="From the dealer's price breakdown" value={newOmvRaw} onChange={into(setNewOmvRaw)}/>
              </div>
              <MoreDetail
                title="Loan, brand and affordability"
                fields={[
                  { name: 'brand', changed: newBrand !== 'toyota', assume: 'Toyota maintenance costs' },
                  { name: 'electric car', changed: newIsEV, assume: 'petrol or hybrid' },
                  { name: 'loan tenure', changed: tenure !== 7, assume: 'a 7-year loan' },
                  { name: 'salary', changed: hasAmount(salary) },
                  { name: 'downpayment', changed: hasAmount(downpayment), assume: 'the smallest downpayment allowed' },
                ]}
              >
                <div className="ror-pair">
                <BrandSelect id="ror-brand-2" value={newBrand} onChange={setNewBrand}/>
                <div>
                  <Label>Electric vehicle?</Label>
                  <div className="ror-options" role="group" aria-label="Is the new car electric?" style={{marginTop:4}}>
                    {[['yes','Yes, plug-in'],['no','No, petrol or hybrid']].map(([v,l]) =>(
                      <button key={v} type="button" aria-pressed={newIsEV===(v==='yes')} onClick={()=>setNewIsEV(v==='yes')} style={{padding:'9px 12px',borderRadius:C.r,border:`1.5px solid ${newIsEV===(v==='yes')?C.accent:C.border}`,background:newIsEV===(v==='yes')?C.accentBg:C.surface,cursor:'pointer',fontFamily:C.fontBody,fontSize:C.sm,fontWeight:700,color:newIsEV===(v==='yes')?C.accent:C.primary}}>{l}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>Most you can borrow</Label>
                  <div style={{fontSize:C.lg,fontFamily:C.fontMono,fontWeight:700,color:C.primary}}>{loanCap}%</div>
                  <Hint>{loanCap===70?'The OMV is S$20,000 or less, so':'The OMV is above S$20,000, so'} a loan can cover up to {loanCap}% of the price.</Hint>
                </div>
                <Slider id="ror-loan-tenure" label="Loan tenure" value={tenure} onChange={setTenure} min={1} max={7} unit=" years"/>
                  <MoneyInput id="ror-monthly-gross-salary" label="Monthly gross salary" value={salary} onChange={into(setSalary)}/>
                  <MoneyInput id="ror-downpayment-available" label="Downpayment available" value={downpayment} onChange={into(setDownpayment)}/>
                </div>
              </MoreDetail>
            </Card>
          </>
        )}

        {/* Used car section */}
        {showUsed && (
          <>
            <div style={{height:20}}/>
            <Card>
              <SectionTitle>Replacement: used car</SectionTitle>
              <div className="ror-pair">
                <MoneyInput id="ror-asking-price" label="Asking price" hint="What the seller is asking" value={usedPrice} onChange={into(setUsedPrice)}/>
                <Slider id="ror-age-of-used-car" label="Age of used car" value={usedAge} onChange={setUsedAge} min={1} max={9} unit=" years" hint="How old is the used car?"/>
                <Slider id="ror-remaining-coe-months" label="Remaining COE months" value={usedMonths} onChange={setUsedMonths} min={1} max={119} unit=" months" hint="Check the car's log card or OneMotoring"/>
                <MoneyInput id="ror-car-omv-3" label="Car OMV" hint="For PARF recovery calculation" value={usedOmvRaw} onChange={into(setUsedOmvRaw)}/>
              </div>
              <div style={{marginTop:14,padding:'10px 14px',background:C.bg,borderRadius:C.r,border:`1px solid ${C.border}`,fontSize:C.xs,color:C.muted,lineHeight:1.6}}>
                Useful life: <strong style={{color:C.primary}}>{(usedMonths/12).toFixed(1)} years</strong> of remaining COE ·
                Car will be <strong style={{color:C.primary}}>{(usedAge + usedMonths/12).toFixed(1)} years old</strong> at expiry ·
                {(usedAge + usedMonths/12) <= 10 ? ' PARF rebate available at expiry' : ' No PARF, car will be over 10 years old at expiry'}
              </div>
              <MoreDetail
                title="Mileage and brand"
                fields={[
                  { name: 'mileage', changed: usedMileage !== 60000, assume: '60,000 km on the clock' },
                  { name: 'brand', changed: usedBrand !== 'toyota', assume: 'Toyota maintenance costs' },
                ]}
              >
                <div className="ror-pair">
                <Slider id="ror-mileage" label="Mileage" value={usedMileage} onChange={setUsedMileage} min={10000} max={200000} step={5000} unit=" km" hint="Higher mileage = higher maintenance estimate"/>
                <BrandSelect id="ror-brand-3" value={usedBrand} onChange={setUsedBrand}/>
                </div>
              </MoreDetail>
            </Card>
          </>
        )}

        <div style={{height:24}}/>
        {nothingPicked
          ? <Button type="button" fullWidth disabled>Pick at least one option above</Button>
          : <CalcButton missing={missing} onCalc={calculate}>Compare options</CalcButton>}

        {/* ── RESULTS ── */}
        <div ref={resultRef} className="result-anchor" tabIndex={-1}>
        {results && (
          <div id="ror-results" style={{marginTop:32,animation:'fadeUp 0.3s ease both'}}>

            {/* Verdict */}
            <div style={{background:C.ndtm,borderRadius:C.rXL,padding:28,marginBottom:24}}>
              <div style={{fontSize:C.xs,fontWeight:700,color:'rgba(255,255,255,0.55)',textTransform:'uppercase',letterSpacing:'0.1em',marginBottom:6}}>Our assessment</div>
              <div style={{fontFamily:C.fontDisplay,fontSize:22,color:'#fff',marginBottom:10,lineHeight:1.3}}>{results.verdict.headline}</div>
              <p style={{fontSize:C.sm,color:'rgba(255,255,255,0.7)',margin:'0 0 14px',lineHeight:1.7}}>{results.verdict.rationale}</p>
              {results.verdict.caveats.length > 0 && (
                <div style={{display:'flex',flexDirection:'column',gap:6}}>
                  {results.verdict.caveats.map((c: any,i: any) =>(
                    <div key={i} style={{display:'flex',gap:8,fontSize:C.xs,color:'rgba(255,255,255,0.55)'}}>
                      <span style={{color:C.amberText,flexShrink:0}}>⚠</span><span>{c}</span>
                    </div>
                  ))}
                </div>
              )}
              {results.verdict.pctDearer >= 5 && (
                <div style={{marginTop:14,padding:'10px 14px',background:'rgba(255,255,255,0.07)',borderRadius:C.r,fontSize:C.xs,color:'rgba(255,255,255,0.6)'}}>
                  The next cheapest option costs <strong style={{color:'#fff'}}>{results.verdict.pctDearer.toFixed(0)}% more per year</strong>, equivalent to <strong style={{color:'#fff'}}>{absSGD(results.verdict.diff)}/year</strong> extra.
                </div>
              )}
            </div>

            <SaveResultImage card={{
              tool: 'DriveReady',
              title: 'Renew or replace your car',
              verdict: results.verdict.sorted[0].type === 'renew' ? `Renew ${results.verdict.sorted[0].renewYears} years` : results.verdict.sorted[0].type === 'new' ? 'Buy new' : 'Buy used',
              tone: 'good',
              headline: { label: 'Cheapest option, per year', value: absSGD(results.verdict.sorted[0].annual) },
              sentence: results.verdict.headline,
              rows: results.verdict.sorted.map((o: any) => ({
                label: o.type === 'renew' ? `Renew ${o.renewYears} years` : o.type === 'new' ? 'Buy new' : 'Buy used',
                value: `${absSGD(o.annual)}/yr`,
              })),
            }} />

            {/* Result cards grid */}
            <div className="ror-pair" style={{gap:16,marginBottom:16}}>
              {results.verdict.sorted.map((opt: any,i: any) =>(
                <ResultCard key={opt.typeLabel} result={opt} isWinner={i===0}/>
              ))}
            </div>

            <p style={{fontSize:C.xs,color:C.faint,textAlign:'center',lineHeight:1.6}}>
              Annual cost = (total money paid − total money recovered) ÷ years of use.
              All figures are estimates. <Link href="/drive/renew-or-replace/the-math" style={{color:C.primary}}>See full methodology →</Link>
            </p>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}
