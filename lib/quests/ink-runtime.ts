/**
 * Ink runtime helpers for authored quest branches (https://www.inklestudios.com/ink/).
 *
 * Pure (no DB, no React): compile ink source → JSON, and step a story from a
 * saved state. Server actions in lib/actions/quest-ink.ts handle persistence.
 */
import { Compiler, CompilerOptions, Story } from 'inkjs/full'

/** Hard cap on Continue() calls per step so a looping script can't hang a request. */
const MAX_CONTINUES = 200
/** Source size cap (~100 KB) — quests are short; this bounds compile cost. */
export const MAX_INK_SOURCE = 100_000

export interface InkCompileResult {
  ok: boolean
  /** Compiled story JSON (only when ok). */
  json?: string
  errors: string[]
  warnings: string[]
  /** TODO notes left by the author (`TODO:` lines). */
  todos: string[]
}

export function compileInk(source: string): InkCompileResult {
  if (source.length > MAX_INK_SOURCE) {
    return { ok: false, errors: [`Script is too long (max ${MAX_INK_SOURCE.toLocaleString()} characters).`], warnings: [], todos: [] }
  }
  const errors: string[] = []
  const warnings: string[] = []
  const todos: string[] = []
  const options = new CompilerOptions(null, [], false, (message, type) => {
    // ErrorType: 0 = Author (TODO), 1 = Warning, 2 = Error
    if (type === 2) errors.push(message)
    else if (type === 1) warnings.push(message)
    else todos.push(message)
  })
  try {
    const story = new Compiler(source, options).Compile()
    if (errors.length || !story) return { ok: false, errors: errors.length ? errors : ['Compilation failed.'], warnings, todos }
    return { ok: true, json: story.ToJson() ?? undefined, errors, warnings, todos }
  } catch (err) {
    if (errors.length === 0) errors.push(err instanceof Error ? err.message : 'Compilation failed.')
    return { ok: false, errors, warnings, todos }
  }
}

export interface InkLine {
  text: string
  tags: string[]
}

export interface InkChoice {
  index: number
  text: string
}

export interface InkView {
  lines: InkLine[]
  choices: InkChoice[]
  ended: boolean
}

export interface InkStepResult extends InkView {
  /** Serialized story state to persist for the next step. */
  state: string
}

/**
 * Advance a story. With no `state`, starts from the top. With `choiceIndex`,
 * picks that choice first. Runs until the next choice point or the end.
 */
export function stepInk(json: string, opts: { state?: string | null; choiceIndex?: number } = {}): InkStepResult {
  const story = new Story(json)
  if (opts.state) story.state.LoadJson(opts.state)

  if (opts.choiceIndex !== undefined) {
    const available = story.currentChoices.length
    if (!Number.isInteger(opts.choiceIndex) || opts.choiceIndex < 0 || opts.choiceIndex >= available) {
      throw new RangeError(`Choice ${opts.choiceIndex} is not available (${available} choices).`)
    }
    story.ChooseChoiceIndex(opts.choiceIndex)
  }

  const lines: InkLine[] = []
  let guard = 0
  while (story.canContinue && guard++ < MAX_CONTINUES) {
    const text = (story.Continue() ?? '').trim()
    const tags = story.currentTags ?? []
    if (text || tags.length) lines.push({ text, tags })
  }
  if (story.canContinue) {
    throw new Error(`Story produced more than ${MAX_CONTINUES} lines without a choice — check for an infinite loop.`)
  }

  const choices = story.currentChoices.map((c) => ({ index: c.index, text: c.text }))
  return { lines, choices, ended: choices.length === 0, state: story.state.ToJson() }
}

/** `# mood:tense` → "tense". Last mood tag in the step wins. */
export function moodFromTags(lines: InkLine[]): string | null {
  let mood: string | null = null
  for (const line of lines) {
    for (const tag of line.tags) {
      const m = /^mood\s*:\s*([a-z_-]+)$/i.exec(tag.trim())
      if (m) mood = m[1].toLowerCase()
    }
  }
  return mood
}
