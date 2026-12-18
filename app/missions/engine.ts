import type { RegionId } from '@/lib/data/regions'

// These are campaign encounters, never new entries in the canon archive.
type Chapter = {
  id: RegionId
  hero: string
  job: string
  town: string
  post: string
  ruins: string
  sign: string
  foe: string
  witness: string
  marks: string[]
  answer: number
  trace: string
}

export const chapters: Chapter[] = [
  { id:'bellroot', hero:'Nera', job:'Ferry pilot', town:'Drelmere', post:'Root Watch', ruins:'First Root Chamber',
    sign:'a brass ferry token', foe:'Rootbound Hart',
    witness:'“I buried my brother yesterday. Today he paid my fare. His boots were dry and every tree on the bank rang except one.”',
    marks:['A ringing oak','A silent redwood','A singing willow'], answer:1, trace:'A page ruled in perfect squares glows beneath your feet.' },
  { id:'luminous', hero:'Iven', job:'Surveyor', town:'Symmetry', post:'Grid Station 1', ruins:'Broken Line',
    sign:'a luminous grid', foe:'Crooked Surveyor',
    witness:'“We measure the streets each dawn. Yesterday one line bent to go around a house that burned down years ago.”',
    marks:['A perfect circle','A straight seam','A bent line'], answer:2, trace:'Black stone spits steam where a river crosses a tongue of fire.' },
  { id:'ashen', hero:'Sela', job:'Kiln guard', town:'Cinder Vale', post:'Spine Watch', ruins:'Burnt Gate',
    sign:'a steaming coal', foe:'Cinder Maw',
    witness:'“When the mountain opened, we ran. The last smith stayed to work a vein of ice in the hottest forge.”',
    marks:['Frost on iron','A smoking seam','A molten arch'], answer:0, trace:'A drowned bell rolls under the floor of a sunken city.' },
  { id:'drowned', hero:'Orren', job:'Salvager', town:'New Harbor', post:'Tide Watch', ruins:'Drowned Gate',
    sign:'a barnacled key', foe:'Keel Widow',
    witness:'“My daughter saw the sea climb the stairs. Only the door with the salt still dry kept the water out.”',
    marks:['A wet threshold','Dry salt','A floating lock'], answer:1, trace:'A desert of mirrors returns your face a heartbeat late.' },
  { id:'glass', hero:'Tavi', job:'Lens cutter', town:'Twinmark', post:'Reflection Station', ruins:'Echo Ruins',
    sign:'a mirrored lens', foe:'Second Face',
    witness:'“The copy always blinks before I do. This morning I kept my eyes wide open and watched it sleep.”',
    marks:['An open eye','A blank mirror','A closed eye'], answer:2, trace:'Fog rolls over the coves. Someone lights the low lantern at Kelport.' },
  { id:'virelay', hero:'Lio', job:'Pilot', town:'Kelport', post:'Cliffwatch', ruins:'Old Harbor',
    sign:'a fog lantern', foe:'Fog Drifter',
    witness:'“The beacon led six ships onto the rocks. We found our way home by the light below the waves.”',
    marks:['A submerged lamp','A high beacon','A flare'], answer:0, trace:'Trade roads spread like spilled ink below the Black Stone Tower.' },
  { id:'varnhalt', hero:'Bren', job:'Courier', town:'Varnhalt', post:'North Watch', ruins:'Old Varnhalt',
    sign:'a tower seal', foe:'Tithe Collector',
    witness:'“I paid the toll in every town. My horse remembers a road with no gate. The collectors swear it never existed.”',
    marks:['A tollhouse','An open road','A locked gate'], answer:1, trace:'A herd crosses the endless grass under the Standing Teeth.' },
  { id:'deyune', hero:'Asha', job:'Outrider', town:'Ashfall Crossing', post:'Long Run Watch', ruins:'Old Karak Stones',
    sign:'a grass braid', foe:'Stillwind Bull',
    witness:'“All night the herd walked into the wind. At dawn we found one set of hooves pointed back toward camp.”',
    marks:['The returning tracks','A grazing herd','Windward tracks'], answer:0, trace:'A ferry crosses beneath the redwoods. A bell sounds in Drelmere.' },
]

export type Site = 'town' | 'post' | 'ruins' | 'fray' | 'crossing'
type Traveler = {
  site: Site
  clue: boolean
  shards: number
  wood: number
  ore: number
  bridge: boolean
  hp: number
  enemy: number
  turn: number
  linked: boolean
}
export type Save = { active: number; travelers: Traveler[]; message: string }
export function start(): Save {
  return { active:0, message:'A ferry arrives in Drelmere with eight fares and no passengers. One ticket bears your name.',
    travelers:chapters.map(() => ({ site:'town', clue:false, shards:0, wood:0, ore:0, bridge:false, hp:12, enemy:0, turn:0, linked:false })) }
}
export function restore(raw: string | null): Save {
  if (!raw) return start()
  const s = JSON.parse(raw)
  if (!Number.isInteger(s?.active) || !chapters[s.active] || typeof s.message !== 'string' ||
      !Array.isArray(s.travelers) || s.travelers.length !== chapters.length ||
      !s.travelers.every((t: Traveler) => t && ['town','post','ruins','fray','crossing'].includes(t.site) &&
        [t.clue,t.bridge,t.linked].every(v => typeof v === 'boolean') &&
        [t.shards,t.hp,t.enemy,t.wood,t.ore,t.turn].every(v => Number.isInteger(v) && v >= 0) &&
        t.hp > 0 && t.hp <= 12 && t.shards <= 2)) throw Error('Invalid campaign')
  return s
}
export function atCamp(t: Traveler) {
  return !t.enemy && (t.site === 'town' || t.site === 'crossing')
}
export function objective(t: Traveler, c: Chapter) {
  if (t.enemy) return 'Survive the encounter'
  if (t.linked) return 'Trail joined · Help the other travelers'
  if (t.shards === 2) return 'Follow the pull to the crossing'
  if (t.shards === 1) return t.bridge ? 'Read the signs in the Fray' : 'Build a crossing at ' + c.post
  return t.clue ? 'Track the first Shard to ' + c.ruins : 'Interview a witness in ' + c.town
}
export function intent(t: Traveler, i: number) {
  return (t.turn + i) % 3 === 2 ? 7 : 2
}
export function options(s: Save) {
  const i = s.active
  const c = chapters[i]
  const t = s.travelers[i]
  const actions: {id:string; label:string; run:()=>Save}[] = []
  function add(id:string, label:string, execute:(p:Traveler, next:Save)=>string) {
    actions.push({id, label, run:() => {
      const next = structuredClone(s)
      const p = next.travelers[i]
      next.message = execute(p,next)
      if (p.hp <= 0) {
        Object.assign(p,{site:'town', hp:12, enemy:0, turn:0, wood:0, ore:0})
        next.message = 'You wake in town. Your supplies are gone. Your clues, bridge and Shards remain.'
      }
      return next
    }})
  }
  if (s.travelers.every(p=>p.linked)) return actions
  function travel(site:Site, label:string, text:string) {
    add(site, label, p=>{
      p.site = site
      if (site==='ruins' && !p.shards) p.enemy = 10 + i
      if (site==='post' && !p.shards) p.enemy = 6
      p.turn = 0
      return text
    })
  }
  if (t.enemy) {
    const guardian = t.site === 'ruins'
    function fight(p:Traveler, guard:boolean, spend:boolean) {
      const hit = intent(p,i)
      if (spend) p.ore--
      const damage = spend ? 8 : guard ? (hit===7 ? 5 : 1) : 4
      p.enemy = Math.max(0,p.enemy-damage)
      p.turn++
      if (!p.enemy) {
        if (guardian) {
          p.shards = 1
          p.ore++
          return 'The beast unravels. A Shard lies in its shadow beside a lump of ore. Take it to the outpost.'
        }
        p.wood++
        p.ore++
        return 'The raiders scatter, leaving timber and ore. The road to the ruins is clear.'
      }
      const loss = guard ? 0 : hit
      p.hp -= loss
      return 'You deal ' + damage + ' damage and take ' + loss + '.'
    }
    add('strike','Strike · 4',p=>fight(p,false,false))
    add('guard','Guard & counter · '+(intent(t,i)===7?5:1),p=>fight(p,true,false))
    if (t.ore) add('heavy','Break armor · 8 for 1 ore',p=>fight(p,false,true))
    if (!guardian && t.wood) add('pay','Pay toll · 1 timber',p=>{p.wood--;p.enemy=0;return 'The raiders lift the chain.'})
    add('retreat','Retreat to town',p=>{p.site='town';p.enemy=0;return 'You escape along the old road.'})
    return actions
  }
  if (t.site==='town') {
    if (!t.clue) add('talk','Speak to the witness',p=>{p.clue=true;return 'The witness gives you a route through '+c.post+' to '+c.ruins+'. Remember their words.'})
    if (t.hp<12) add('rest','Rest at the inn',p=>{p.hp=12;return 'You recover all health.'})
    if (t.wood<3 && !t.bridge) add('gather','Gather timber',p=>{p.wood++;return 'You bind a bundle of timber.'})
    if (t.wood && t.ore<3 && !t.bridge) add('trade','Trade 1 timber for 1 ore',p=>{p.wood--;p.ore++;return 'The smith hands you iron ore.'})
    if (t.clue) travel('post',c.post,'You reach the outpost. A broken span hangs over a road that doubles back on itself.')
  } else {
    travel('town','Return to '+c.town,'The innkeeper recognizes you.')
  }
  if (t.site==='post') {
    if (!t.shards) travel('ruins',c.ruins,'A shape tears itself out of the break in the Pattern.')
    if (t.shards===1 && !t.bridge && t.wood && t.ore) add('build','Repair bridge · 1 timber + 1 ore',p=>{p.wood--;p.ore--;p.bridge=true;return 'The span holds. Beyond it, three roads occupy the same ground.'})
    if (t.shards===1 && t.bridge) travel('fray','Cross into the Fray','Your footprints appear ahead of you. Which sign do you trust?')
  }
  if (t.site==='ruins' || t.site==='fray') travel('post',c.post,'The outpost comes into focus.')
  if (t.site==='fray' && t.shards===1) c.marks.forEach((mark,n)=>add('mark'+n,mark,p=>{
    if (n!==c.answer) {p.hp-=3;p.site='post';return 'The path twists back to the outpost. You lose 3 health.'}
    p.shards=2
    return 'The second Shard comes free. Together the two pull toward another traveler.'
  }))
  if (t.shards===2 && t.site!=='crossing') travel('crossing','Follow the pull','Eight paths cross here. A trace of another life lingers.')
  if (t.site==='crossing' && !t.linked) {
    const target=(i+1)%chapters.length
    chapters.forEach((other,n)=>{
      if (n===i) return
      add('seek'+n,'Seek '+other.hero+' · '+other.town,p=>{
        if (n!==target) return 'The trail fades. Read the trace again.'
        if (s.travelers[n].shards!==2) return other.hero+' answers from '+other.town+'. Finish their hunt, then return to follow this trail.'
        p.linked=true
        return 'You find '+other.hero+' carrying '+other.sign+'. Your roads now hold together.'
      })
    })
  }
  if (atCamp(t)) chapters.forEach((other,n)=>{
    if (n!==i) add('switch'+n,other.hero,(_,next)=>{
      next.active=n
      return 'You take up '+other.hero+'’s trail in '+other.town+'.'
    })
  })
  return actions
}
