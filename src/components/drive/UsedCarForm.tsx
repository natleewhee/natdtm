'use client'

import { useState, useEffect } from 'react'
import { C, RATE_TIERS } from '@/lib/drive/theme'
import { parseMoneyOrNull } from '@/lib/shared/money'
import { MAINTENANCE_BY_BRAND } from '@/lib/drive/maintenance'
import type { UsedForm } from '@/lib/drive/persist'
import { omvToLtv } from '@/lib/drive/calc'
import { coePaidFor } from '@/lib/drive/coe-history'
import { SGD } from '@/lib/shared/money'
import { useCoeHistory } from './useCoeHistory'
import { Slider } from '@/components/shared/inputs'

const BRAND_OPTIONS = Object.entries(MAINTENANCE_BY_BRAND)
  .sort((a, b) => a[1].label.localeCompare(b[1].label))
  .map(([key, val]) => ({ key, label: val.label }))

// Manual entry form for a used car — there's no database of used-car
// listings to pick from (asking prices are set by individual sellers, not
// LTA), so unlike CarPicker this is pure user input. Calls onChange with a
// car-shaped object (or null while required fields are incomplete) matching
// what src/lib/used-car.js's calcUsed() expects.
//
// The page holds `form`, so what was typed survives a switch to a new car
// and a refresh. onForm fires when a field is edited, onChange whenever the
// car it describes changes (also when the COE history arrives).
export function UsedCarForm({ slot, form, onForm, onChange }: { slot?: any; form: UsedForm; onForm: (f: UsedForm) => void; onChange?: any; }) {
  // priceText/omvText hold the literal typed text — never reformatted
  // mid-typing. Reformatting on every keystroke (the previous approach)
  // corrupted decimals: converting "1." to "1" the instant it's typed
  // means a "2" typed next appends to "1" instead of "1.", turning
  // "1.2m" into "12m". parseMoneyOrNull is applied fresh wherever the actual
  // number is needed; the field only snaps to a clean formatted number
  // on blur, once typing is done.
  const { priceText, omvText, ageNow, monthsRemaining, mileage, brandKey, rateTier, isElectric, coeCat } = form
  const change = <K extends keyof UsedForm>(key: K) => (v: UsedForm[K]) => onForm({ ...form, [key]: v })
  const setPriceText = change('priceText'), setOmvText = change('omvText'), setAgeNow = change('ageNow')
  const setMonthsRemaining = change('monthsRemaining'), setMileage = change('mileage'), setBrandKey = change('brandKey')
  const setRateTier = change('rateTier'), setIsElectric = change('isElectric')

  const history = useCoeHistory()
  const coePaid = history ? coePaidFor(history, { monthsRemaining, ageYears: ageNow }) : null
  const coeKey = (coeCat || omvToLtv(parseMoneyOrNull(omvText)).coe) === 'Cat A' ? 'catA' : 'catB'

  const blurPrice = () => { const p = parseMoneyOrNull(priceText)?.toLocaleString('en-SG'); if (p && p !== priceText) onForm({ ...form, priceText: p }) }
  const blurOmv = () => { const p = parseMoneyOrNull(omvText)?.toLocaleString('en-SG'); if (p && p !== omvText) onForm({ ...form, omvText: p }) }

  useEffect(() => {
    const price = parseMoneyOrNull(priceText)
    const omv = parseMoneyOrNull(omvText)
    if (!price || !omv) { onChange(null); return }
    onChange({
      price, omv, ves: 0, ageNow, monthsRemaining, mileage, brandKey, rateTier,
      type: isElectric ? 'Electric' : '',
      name: `Used car (${BRAND_OPTIONS.find(b => b.key === brandKey)?.label ?? brandKey})`,
      short: 'Used car', coePaid, coe: coeCat || undefined,
    })
    // onChange intentionally omitted — it's a fresh closure each render from
    // the parent and including it would re-fire this effect every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceText, omvText, ageNow, monthsRemaining, mileage, brandKey, rateTier, isElectric, coeCat, history])

  const ageAtExpiry = ageNow + monthsRemaining / 12
  const canGetPARF = ageAtExpiry <= 10
  const slotCol = slot === 'A' ? C.ndtm : C.blue

  return (
    <div>
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12}}>
        <span style={{background:slotCol,color:'#fff',fontSize: 12,fontWeight:700,borderRadius:4,padding:'2px 8px',fontFamily:C.fontMono,letterSpacing:'0.1em'}}>{slot}</span>
        <span style={{fontSize:C.sm,fontWeight:600,color:C.primary}}>Used car details</span>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div>
          <label htmlFor={`used-price-${slot}`} style={{display:'block',fontSize:C.sm,fontWeight:600,color:C.primary,marginBottom:7}}>Asking price</label>
          <div style={{position:'relative'}}>
            <span aria-hidden="true" style={{position:'absolute',left:13,top:'50%',transform:'translateY(-50%)',fontSize:C.sm,fontWeight:600,color:priceText?C.accent:C.faint}}>S$</span>
            <input id={`used-price-${slot}`} type="text" inputMode="numeric" value={priceText}
              onChange={e => setPriceText(e.target.value)} onBlur={blurPrice} placeholder="0"
              style={{width:'100%',background:C.surface,border:`1.5px solid ${priceText?C.accent:C.border}`,borderRadius:C.r,padding:'11px 12px 11px 36px',color:C.primary,fontSize:C.lg,fontFamily:C.fontMono,fontWeight:500,outline:'none'}}/>
          </div>
          <p style={{marginTop:5,fontSize:C.xs,color:C.muted,lineHeight:1.5}}>What the seller is asking</p>
        </div>
        <div>
          <label htmlFor={`used-omv-${slot}`} style={{display:'block',fontSize:C.sm,fontWeight:600,color:C.primary,marginBottom:7}}>Car OMV</label>
          <div style={{position:'relative'}}>
            <span aria-hidden="true" style={{position:'absolute',left:13,top:'50%',transform:'translateY(-50%)',fontSize:C.sm,fontWeight:600,color:omvText?C.accent:C.faint}}>S$</span>
            <input id={`used-omv-${slot}`} type="text" inputMode="numeric" value={omvText}
              onChange={e => setOmvText(e.target.value)} onBlur={blurOmv} placeholder="0"
              style={{width:'100%',background:C.surface,border:`1.5px solid ${omvText?C.accent:C.border}`,borderRadius:C.r,padding:'11px 12px 11px 36px',color:C.primary,fontSize:C.lg,fontFamily:C.fontMono,fontWeight:500,outline:'none'}}/>
          </div>
          <p style={{marginTop:5,fontSize:C.xs,color:C.muted,lineHeight:1.5}}>From the log card or OneMotoring; sets the loan limit and PARF</p>
        </div>
        <Slider id={`used-age-${slot}`} showRange={false} label="Age of car now" value={ageNow} onChange={setAgeNow} min={1} max={10} unit=" years"/>
        <Slider id={`used-coe-months-${slot}`} showRange={false} label="COE months remaining" value={monthsRemaining} onChange={setMonthsRemaining} min={1} max={119} unit=" months" hint={coePaid && omvText ? `Check the log card or OneMotoring. A COE from ${coePaid.month} cost about ${SGD(coePaid.fiveYear ? coePaid[coeKey] / 2 : coePaid[coeKey])}, which sets what you get back` : 'Check the log card or OneMotoring'}/>
        <Slider id={`used-mileage-${slot}`} showRange={false} label="Mileage" value={mileage} onChange={setMileage} min={10000} max={200000} step={5000} unit=" km" hint="Higher mileage raises the maintenance estimate"/>
        <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:12}}>
          <div>
            <label htmlFor={`used-brand-${slot}`} style={{fontSize:C.sm,fontWeight:600,color:C.primary,display:'block',marginBottom:6}}>Brand</label>
            <select id={`used-brand-${slot}`} value={brandKey} onChange={e => setBrandKey(e.target.value)}
              style={{width:'100%',padding:'10px 12px',border:`1.5px solid ${C.border}`,borderRadius:C.r,fontSize:C.sm,color:C.primary,fontFamily:C.fontBody,background:C.surface,outline:'none'}}>
              {BRAND_OPTIONS.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`used-fuel-${slot}`} style={{fontSize:C.sm,fontWeight:600,color:C.primary,display:'block',marginBottom:6}}>Fuel type</label>
            <select id={`used-fuel-${slot}`} value={rateTier} onChange={e => setRateTier(e.target.value)}
              style={{width:'100%',padding:'10px 12px',border:`1.5px solid ${C.border}`,borderRadius:C.r,fontSize:C.sm,color:C.primary,fontFamily:C.fontBody,background:C.surface,outline:'none'}}>
              {RATE_TIERS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`used-coe-cat-${slot}`} style={{fontSize:C.sm,fontWeight:600,color:C.primary,display:'block',marginBottom:6}}>COE category</label>
          <select id={`used-coe-cat-${slot}`} value={coeCat} onChange={e => change('coeCat')(e.target.value as UsedForm['coeCat'])}
            style={{width:'100%',padding:'10px 12px',border:`1.5px solid ${C.border}`,borderRadius:C.r,fontSize:C.sm,color:C.primary,fontFamily:C.fontBody,background:C.surface,outline:'none'}}>
            <option value="">Not sure (guess from OMV)</option>
            <option value="Cat A">Cat A: up to 1,600cc and 97kW, or EV up to 110kW</option>
            <option value="Cat B">Cat B: anything bigger or more powerful</option>
          </select>
        </div>
        {rateTier === 'green' && (
          <label style={{display:'flex',alignItems:'center',gap:8,fontSize:C.xs,color:C.muted,cursor:'pointer'}}>
            <input type="checkbox" checked={isElectric} onChange={e => setIsElectric(e.target.checked)}/>
            Pure electric (not a hybrid): affects EEAI/ARF math
          </label>
        )}
        <div style={{padding:'10px 12px',background:canGetPARF?C.accentBg:C.amberBg,borderRadius:C.r,border:`1px solid ${canGetPARF?C.accent:C.amber}44`}}>
          <p style={{fontSize:C.xs,color:canGetPARF?C.accentText:C.amberText,margin:0,lineHeight:1.6}}>
            Car will be <strong>{ageAtExpiry.toFixed(1)} years old</strong> when this COE expires: {canGetPARF ? 'PARF rebate will be available then.' : 'no PARF rebate (car will be over 10 years old).'}
          </p>
        </div>
      </div>
    </div>
  )
}
