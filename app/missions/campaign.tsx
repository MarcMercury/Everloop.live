'use client'

import { useEffect, useState } from 'react'
import { Compass, Gem, Heart, Swords, Tent, Landmark, Castle, Orbit, Footprints } from 'lucide-react'
import { getRegionById } from '@/lib/data/regions'
import { chapters, intent, objective, options, restore, start, type Save, type Site } from './engine'
import styles from './campaign.module.css'

const pins = [
  ['town', 16, 72, Landmark], ['post', 40, 49, Tent], ['ruins', 24, 18, Castle],
  ['fray', 68, 28, Orbit], ['crossing', 83, 65, Footprints],
] as const

export default function Campaign({saveKey}:{saveKey:string}) {
  const [save,setSave] = useState<Save|null>(null)
  const [warning,setWarning] = useState('')
  useEffect(()=>{
    try { setSave(restore(localStorage.getItem(saveKey))) }
    catch { setWarning('This save could not be opened. Starting over will replace it.') }
  },[saveKey])
  function commit(next:Save) {
    setSave(next)
    try { localStorage.setItem(saveKey,JSON.stringify(next)); setWarning('') }
    catch { setWarning('Storage unavailable. Progress will only last until you leave.') }
  }
  function reset() {
    if (window.confirm('Replace all eight travelers’ progress on this device?')) commit(start())
  }
  if (!save) return <div className="p-10 text-center">{warning || 'Unfolding the map…'} {warning && <button onClick={reset}>Start over</button>}</div>
  const i = save.active
  const c = chapters[i]
  const t = save.travelers[i]
  const region = getRegionById(c.id)!
  const moves = options(save)
  const links = save.travelers.filter(p=>p.linked).length
  const won = links===chapters.length
  const names:Record<Site,string> = { town:c.town, post:c.post, ruins:c.ruins, fray:'The Fray', crossing:'Crossing' }
  const actions = moves.filter(a=>!a.id.startsWith('switch'))
  const count = save.travelers.reduce((sum,p)=>sum+p.shards,0)
  return <div className={styles.shell}>
    <header className={styles.row}>
      <div><small>Solo campaign &nbsp; / &nbsp; The Eight Fares</small>
        <h1>{won?'All roads hold':region.name}</h1></div>
      <div className={styles.row}><Gem size={19}/> {count} / 16 Shards <span>·</span> {links} / 8 trails joined</div>
    </header>
    <div className={styles.layout}>
      <section className={styles.map} aria-label="Travel map" style={{backgroundImage:'linear-gradient(#06121355,#08151855 55%,#071415ed),url("'+region.mapImage+'")'}}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M16 72 Q35 70 40 49 Q24 39 24 18 M40 49 Q52 30 68 28 Q86 36 83 65" fill="none" stroke="#ffe4a2" strokeWidth=".5" strokeDasharray="1 1" />
        </svg>
        {pins.map(([site,x,y,Icon])=>{
          const move=actions.find(a=>a.id===site)
          return <button key={site} style={{left:x+'%',top:y+'%'}} className={styles.pin}
            aria-current={site===t.site?'location':undefined} disabled={!move} onClick={()=>move && commit(move.run())}>
            <Icon size={17}/><span>{names[site]}</span>
          </button>
        })}
        <div className={styles.caption}><small>Regional route &nbsp; · &nbsp; {t.shards} / 2 Shards</small>
          <h2>{c.hero} · {c.job}</h2>
          <div className={styles.row}><Heart size={16}/>{t.hp}/12 <span>{t.wood} timber</span><span>{t.ore} ore</span></div>
        </div>
      </section>
      <section className={styles.panel}>
        <small>{won?'Epilogue':names[t.site]}</small>
        <h2>{won?'The last passenger':objective(t,c)}</h2>
        <p aria-live="polite">{won?'Eight travelers board the ferry at Drelmere. This time, when the bell rings on the far bank, every one of them remembers the crossing. In the empty fare box lies a ninth ticket.':save.message}</p>
        {!won && <>
          {t.enemy>0 && <div className={styles.note}><Swords size={17}/> {t.site==='post'?'Road raiders':c.foe} · {t.enemy} HP
            <p>Incoming hit · {intent(t,i)} damage. Guard blocks the blow.</p></div>}
          {t.shards===1 && !t.bridge && !t.enemy && <p>Repair the span with 1 timber and 1 ore. Gather and trade in town.</p>}
          {t.clue && t.shards<2 && !t.enemy && <blockquote>{c.witness}</blockquote>}
          {t.shards===2 && !t.linked && <blockquote>{c.trace}</blockquote>}
          <div className={styles.moves}>
            {actions.map(a=><button key={a.id} onClick={()=>commit(a.run())}>{a.label}</button>)}
          </div>
        </>}
      </section>
    </div>
    {!won && <section>
      <div className={styles.row}><Compass size={18}/><small>Travelers</small>
        <span>Switch in town or at the crossing. A trail joins when both travelers have their Shards.</span></div>
      <div className={styles.party}>
        {chapters.map((other,n)=>{
          const move=moves.find(a=>a.id==='switch'+n)
          const p=save.travelers[n]
          return <button key={other.id} aria-pressed={i===n} disabled={!move} onClick={()=>move && commit(move.run())}>
            <strong>{other.hero} {p.linked?'✓':p.shards+'/2'}</strong>
            <span>{getRegionById(other.id)?.name}</span><span>{other.town}</span>
          </button>
        })}
      </div>
    </section>}
    <footer className={styles.row}><span role="status">{warning || 'Progress saves automatically in this browser for your account.'}</span>
      <button onClick={reset}>Start over</button></footer>
  </div>
}
