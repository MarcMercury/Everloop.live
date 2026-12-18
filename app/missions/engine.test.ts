import { expect, test } from 'vitest'
import { chapters, options, restore, start, type Save } from './engine'

function play(save:Save, ...ids:string[]) {
  for (const id of ids) {
    const move = options(save).find(a=>a.id===id)
    if (!move) throw Error('Unavailable action: '+id)
    save = restore(JSON.stringify(move.run()))
  }
  return save
}

test('all regional hunts, wrong turns, trail gates and reunion survive reloads',()=>{
  let s=start()
  for (const [i,c] of chapters.entries()) {
    if (i) s=play(s,'switch'+i)
    expect(options(s).some(a=>a.id==='post')).toBe(false)
    s=play(s,'talk','gather','gather','trade','post','strike','strike','ruins')
    expect(options(s).some(a=>a.id.startsWith('switch'))).toBe(false)
    while (s.travelers[i].enemy) s=play(s,'guard')
    s=play(s,'post','build','fray','mark'+((c.answer+1)%3))
    expect(s.travelers[i].site).toBe('post')
    s=play(s,'fray','mark'+c.answer,'crossing')
    expect(s.travelers[i].shards).toBe(2)
    if (!i) expect(play(s,'seek1').travelers[0].linked).toBe(false)
  }
  for (let i=0;i<chapters.length;i++) {
    s=play(s,'switch'+i,'seek'+((i+1)%chapters.length))
  }
  expect(s.travelers.every(p=>p.linked)).toBe(true)
  expect(options(s)).toHaveLength(0)
})

test('defeat keeps clues and permits recovery',()=>{
  const s=play(start(),'talk','gather','post','pay','ruins','strike','strike')
  s.travelers[0].hp=1
  const lost=play(s,'retreat','post','strike')
  expect(lost.travelers[0].site).toBe('town')
  expect(lost.travelers[0].clue).toBe(true)
  expect(lost.travelers[0].hp).toBe(12)
  expect(()=>restore('{}')).toThrow()
})
