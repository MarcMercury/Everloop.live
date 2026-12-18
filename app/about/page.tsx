import Link from 'next/link'

export default function About() {
  return (
    <article className="max-w-3xl mx-auto py-20 px-6 space-y-6 text-parchment">
      <h1 className="text-5xl font-serif text-gold">Stories from the Fractured World</h1>
      <p>The First Architects became Anchors to hold reality in place. When the Anchors broke, the world began to forget itself. A village can vanish in the time it takes to walk there.</p>
      <p>Start with the <Link href="/guide" className="text-gold">world guide</Link> or read the <Link href="/stories" className="text-gold">canon stories</Link>. The <Link href="/explore" className="text-gold">archive</Link> connects the people and places you encounter.</p>
      <p>In <Link href="/missions" className="text-gold">Missions</Link>, follow eight travelers as the Shards draw them together. For an adventure of your own, use the <Link href="/quests/create" className="text-gold">Quest Maker</Link> to build a setting, cast and encounters. Both modes leave published canon intact.</p>
    </article>
  )
}
