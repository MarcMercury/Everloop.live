import 'server-only'
import { tool } from 'ai'
import { z } from 'zod'
import { loadRuleCorpus } from './rules'
import { searchRuleCorpus } from '@/lib/dnd-rules/rules-search'
import { searchSpells, spellComponents } from '@/lib/open5e'

const MAX_FULL_TEXT = 1800

/**
 * AI SDK tools that ground model answers in SRD text instead of memory.
 * Pass to generateText/streamText with `stopWhen: isStepCount(n)` so the
 * model can call a tool and then answer.
 */
export const srdTools = {
  lookup_rule: tool({
    description:
      'Look up official D&D 5e SRD rules or conditions (grappling, cover, opportunity attacks, exhaustion, concentration, resting…). Use before giving any ruling that depends on exact rules text.',
    inputSchema: z.object({
      query: z.string().min(2).max(120).describe('Short rules topic, e.g. "grappled condition" or "two-weapon fighting"'),
      edition: z.enum(['srd-2014', 'srd-2024']).optional().describe('Default srd-2014; use srd-2024 only if asked about 2024 rules'),
    }),
    execute: async ({ query, edition }) => {
      const corpus = await loadRuleCorpus()
      const hits = searchRuleCorpus(corpus, query, { limit: 3, source: edition ?? 'srd-2014' })
      if (hits.length === 0) return { found: false, query }
      const top = corpus.find((e) => e.key === hits[0].key && e.source === hits[0].source)
      return {
        found: true,
        best: { name: hits[0].name, kind: hits[0].kind, source: hits[0].source, text: top?.desc.slice(0, MAX_FULL_TEXT) ?? hits[0].excerpt },
        related: hits.slice(1).map((h) => ({ name: h.name, excerpt: h.excerpt })),
      }
    },
  }),

  lookup_spell: tool({
    description: 'Look up the exact SRD text of a D&D 5e spell (level, casting time, range, components, duration, effect, higher levels).',
    inputSchema: z.object({
      name: z.string().min(2).max(60).describe('Spell name, e.g. "Fireball"'),
    }),
    execute: async ({ name }) => {
      const { results } = await searchSpells({ search: name, scope: 'srd', limit: 5 })
      const exact = results.filter((s) => s.name.toLowerCase() === name.toLowerCase())
      const spell = exact.find((s) => s.document.key === 'srd-2014') ?? exact[0] ?? results[0]
      if (!spell) return { found: false, name }
      return {
        found: true,
        name: spell.name,
        source: spell.document.key,
        level: spell.level,
        school: spell.school.name,
        casting_time: spell.casting_time,
        range: spell.range_text,
        components: spellComponents(spell),
        duration: spell.duration,
        concentration: spell.concentration,
        ritual: spell.ritual,
        text: spell.desc.slice(0, MAX_FULL_TEXT),
        higher_level: spell.higher_level ?? null,
      }
    },
  }),
}

export const SRD_TOOLS_PROMPT = `## Rules Grounding
You have tools: \`lookup_rule\` (SRD rules + conditions) and \`lookup_spell\` (SRD spell text). When an answer depends on exact mechanics — conditions, action economy, cover, grappling, concentration, resting, or a spell's precise effect — call the tool first and base your answer on its text. Don't mention the tools to the player.`
