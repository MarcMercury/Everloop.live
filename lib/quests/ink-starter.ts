// Kept separate from ink-runtime so client bundles don't pull in the ink compiler.

/** Starter script shown to DMs who haven't written one yet. */
export const INK_STARTER = `// Everloop Story Thread — written in ink (inklestudios.com/ink)
// Lines are read aloud to the table. * choices are offered once; + choices can repeat.
// Tag a line with # mood:tense to shift the scene mood. Moods: tense, mysterious, peaceful,
// chaotic, dark, triumphant, neutral, horror, wonder, melancholy.

VAR trust = 0

The bell beneath the drowned tower tolls once — though no one has rung it in a hundred years. # mood:mysterious

* [Follow the sound downward]
    The stair spirals into water that does not wet your boots.
    ~ trust += 1
    -> the_keeper
* [Ask the ferryman what he knows]
    "Bells don't ring for the living," he mutters, and will say no more.
    -> the_keeper

== the_keeper ==
A figure waits beside the bell, its outline flickering like a badly remembered face. # mood:tense
{trust > 0: It tilts its head, as if it recognises you.}
+ [Speak to it]
    "The Shard sleeps below," it whispers. "Wake it, and the city remembers drowning."
    -> END
+ [Draw steel]
    The figure comes apart into echoes — and the echoes come for you. # mood:chaotic
    -> END
`
