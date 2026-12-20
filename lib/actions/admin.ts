'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { CANON_TAG } from '@/lib/data/canon'
import { after } from 'next/server'
import { sendEmail, storyReviewEmail, type StoryReviewDecision } from '@/lib/email'
import { runLoreAgent } from '@/lib/agents/lore-agent'
import { AI_MODELS } from '@/lib/ai/models'

/**
 * Trigger the Lore Agent after the response is sent so canonization actions
 * stay fast. `after()` keeps the serverless function alive until the run
 * finishes (a bare un-awaited promise can be frozen mid-run on Vercel). The
 * agent writes its own audit row to lore_agent_runs.
 */
function triggerLoreAgent(input: Parameters<typeof runLoreAgent>[0]) {
  after(async () => {
    try {
      await runLoreAgent(input)
    } catch (err) {
      console.error('[lore-agent] background run failed:', err)
    }
  })
}

/** Email the story's author about a review decision, after the response is sent. */
function notifyAuthorOfReview(storyId: string, decision: StoryReviewDecision, feedback?: string | null) {
  after(async () => {
    const admin = createAdminClient()
    if (!admin) return
    const { data: story } = await admin
      .from('stories')
      .select('title, slug, author_id')
      .eq('id', storyId)
      .single()
    if (!story?.author_id) return
    const { data: authorData } = await admin.auth.admin.getUserById(story.author_id)
    const email = authorData?.user?.email
    if (!email) return
    await sendEmail({
      to: email,
      ...storyReviewEmail({ decision, storyTitle: story.title, storySlug: story.slug, feedback }),
    })
  })
}

type SupabaseClient = Awaited<ReturnType<typeof createClient>>
type AdminGate =
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; error: string }

/**
 * Single auth+admin gate for server actions in this file.
 * Uses is_admin_check() RPC (SECURITY DEFINER) to bypass RLS.
 */
async function gateAdmin(): Promise<AdminGate> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const { data: isAdmin, error } = await supabase.rpc('is_admin_check')
  if (error) {
    console.error('[gateAdmin] RPC error:', error.message)
    return { ok: false, error: 'Admin access required' }
  }
  if (isAdmin !== true) {
    return { ok: false, error: 'Admin access required' }
  }
  return { ok: true, supabase, userId: user.id }
}

/**
 * Approve a story for canon. Writes the terminal `canonical` state
 * directly (skipping the intermediate `approved` value) and flips
 * `is_published` so the story is visible to the public Library and
 * passes the RLS "Published stories are viewable by everyone" policy.
 *
 * Note: The `approved` enum value is intentionally not used as a
 * destination. Earlier versions wrote `approved` here, which left
 * stories invisible to the public Library (which filters on
 * `canon_status = 'canonical' AND is_published = true`).
 */
export async function approveStory(storyId: string, reviewNotes?: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase, userId } = gate

  const now = new Date().toISOString()

  // Promote directly to canonical and publish.
  const { error } = await supabase
    .from('stories')
    .update({
      canon_status: 'canonical',
      is_published: true,
      published_at: now,
      updated_at: now,
    })
    .eq('id', storyId)

  if (error) {
    console.error('Approve error:', error)
    return { success: false, error: error.message }
  }

  // Create review record
  await supabase.from('story_reviews').insert({
    story_id: storyId,
    reviewer_id: userId,
    decision: 'approve',
    feedback: reviewNotes || 'Approved by admin',
    is_ai_review: false,
  })

  revalidatePath('/admin')
  revalidatePath('/stories')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  revalidatePath('/dashboard')

  triggerLoreAgent({
    trigger: 'story_canonized',
    triggerRef: storyId,
    triggerStoryId: storyId,
  })
  notifyAuthorOfReview(storyId, 'approve', reviewNotes)

  return { success: true }
}

/**
 * Send a story back to the author for revisions. Sets status to
 * `revision_requested` and records the reviewer's feedback. The public
 * writing studio is retired, so authors can read the feedback but not resubmit.
 */
export async function requestRevisionStory(storyId: string, feedback: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase, userId } = gate

  if (!feedback || !feedback.trim()) {
    return { success: false, error: 'Revision feedback is required.' }
  }

  const { error } = await supabase
    .from('stories')
    .update({
      canon_status: 'revision_requested',
      updated_at: new Date().toISOString(),
    })
    .eq('id', storyId)

  if (error) {
    console.error('Request revision error:', error)
    return { success: false, error: error.message }
  }

  await supabase.from('story_reviews').insert({
    story_id: storyId,
    reviewer_id: userId,
    decision: 'request_revision',
    feedback: feedback.trim(),
    is_ai_review: false,
  })

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  notifyAuthorOfReview(storyId, 'request_revision', feedback.trim())
  return { success: true }
}

/**
 * Reject a story - sets status to 'rejected'
 */
export async function rejectStory(storyId: string, reason: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase, userId } = gate

  // Update story status
  const { error } = await supabase
    .from('stories')
    .update({ 
      canon_status: 'rejected',
      updated_at: new Date().toISOString(),
    })
    .eq('id', storyId)
  
  if (error) {
    console.error('Reject error:', error)
    return { success: false, error: error.message }
  }
  
  // Create review record
  await supabase.from('story_reviews').insert({
    story_id: storyId,
    reviewer_id: userId,
    decision: 'reject',
    feedback: reason,
    is_ai_review: false,
  })
  
  revalidatePath('/admin')
  revalidatePath('/stories')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  notifyAuthorOfReview(storyId, 'reject', reason)
  return { success: true }
}

/**
 * Update a canon entity
 */
export async function updateCanonEntity(
  entityId: string,
  data: {
    name?: string
    description?: string
    type?: string
    status?: string
    stability_rating?: number
  }
) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase } = gate

  // Clear embedding if description changed (needs re-hydration)
  const updateData = {
    ...data,
    updated_at: new Date().toISOString(),
    ...(data.description ? { embedding: null } : {}),
  }
  
  const { error } = await supabase
    .from('canon_entities')
    .update(updateData)
    .eq('id', entityId)
  
  if (error) {
    console.error('Update entity error:', error)
    return { success: false, error: error.message }
  }
  
  revalidatePath('/admin/entities')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  return { success: true }
}

/**
 * Delete a canon entity
 */
export async function deleteCanonEntity(entityId: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase } = gate

  const { error } = await supabase
    .from('canon_entities')
    .delete()
    .eq('id', entityId)
  
  if (error) {
    console.error('Delete entity error:', error)
    return { success: false, error: error.message }
  }
  
  revalidatePath('/admin/entities')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  return { success: true }
}

/**
 * Create a new canon entity
 */
export async function createCanonEntity(data: {
  name: string
  slug: string
  type: string
  description: string
  status?: string
  stability_rating?: number
}) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { supabase, userId } = gate

  const { error } = await supabase
    .from('canon_entities')
    .insert({
      ...data,
      status: data.status || 'proposed',
      stability_rating: data.stability_rating || 50,
      created_by: userId,
    })
  
  if (error) {
    console.error('Create entity error:', error)
    return { success: false, error: error.message }
  }
  
  revalidatePath('/admin/entities')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  return { success: true }
}

/**
 * Approve / canonize an entity — promotes any non-canonical entity
 * (status: 'draft' or 'proposed') to 'canonical', stamps the approver,
 * and immediately generates an embedding so the entity is searchable
 * by AI memory and the lore chat. Uses the service-role admin client
 * to bypass RLS so the write is reliable regardless of policy edge
 * cases.
 *
 * Returns { success, hydrated, error? } so the UI can tell the user
 * whether the embedding was also produced (it may fail independently
 * if OPENAI_API_KEY is missing).
 */
export async function canonizeEntity(entityId: string): Promise<{
  success: boolean
  hydrated?: boolean
  error?: string
}> {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }
  const { userId } = gate

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: 'Admin client not available (service role key missing)' }
  }

  // Update entity status to canonical, return embedding column so we
  // can decide whether to hydrate. .select() also verifies that a row
  // was actually updated (otherwise the call would silently no-op).
  const { data: updated, error } = await adminClient
    .from('canon_entities')
    .update({
      status: 'canonical',
      approved_by: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', entityId)
    .select('id, embedding')
    .maybeSingle() as {
      data: { id: string; embedding: number[] | null } | null
      error: Error | null
    }

  if (error) {
    console.error('Canonize entity error:', error)
    return { success: false, error: error.message }
  }
  if (!updated) {
    return { success: false, error: 'Entity not found' }
  }

  // Auto-hydrate if not already embedded.
  let hydrated = updated.embedding !== null
  if (!hydrated) {
    const result = await hydrateEntity(entityId)
    hydrated = !!result.success
    if (!result.success) {
      console.warn('[canonizeEntity] Auto-hydrate failed:', result.error)
    }
  }

  revalidatePath('/admin/entities')
  revalidatePath('/admin')
  revalidatePath('/explore')
  revalidateTag(CANON_TAG, { expire: 0 })
  revalidatePath('/roster')

  triggerLoreAgent({
    trigger: 'entity_canonized',
    triggerRef: entityId,
  })

  return { success: true, hydrated }
}

/**
 * Hydrate a single entity with an embedding
 */
export async function hydrateEntity(entityId: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: 'Admin client not available' }
  }

  // Fetch the entity using admin client
  const { data: entity, error: fetchError } = await adminClient
    .from('canon_entities')
    .select('id, name, description, type, extended_lore')
    .eq('id', entityId)
    .single() as { 
      data: { 
        id: string
        name: string
        description: string | null
        type: string
        extended_lore: Record<string, unknown> | null 
      } | null
      error: Error | null 
    }
  
  if (fetchError || !entity) {
    console.error('[hydrateEntity] Fetch error:', fetchError)
    return { success: false, error: 'Entity not found' }
  }
  
  // Build text for embedding
  const textForEmbedding = [
    `Name: ${entity.name}`,
    `Type: ${entity.type}`,
    entity.description ? `Description: ${entity.description}` : '',
    entity.extended_lore?.tagline ? `Tagline: ${entity.extended_lore.tagline}` : '',
  ].filter(Boolean).join('\n')
  
  if (!textForEmbedding.trim()) {
    return { success: false, error: 'Entity has no content to embed' }
  }
  
  // Check for OpenAI key
  if (!process.env.OPENAI_API_KEY) {
    return { success: false, error: 'OpenAI API key not configured' }
  }
  
  // Generate embedding
  const { openaiClient } = await import('@/lib/usage/openai')
  const openai = openaiClient('entity-embedding')
  
  try {
    const embeddingResponse = await openai.embeddings.create({
      model: AI_MODELS.embedding,
      input: textForEmbedding,
    })
    
    const embedding = embeddingResponse.data[0].embedding

    // Save embedding to database using admin client. .select() forces
    // the call to return the affected rows so we can detect a silent
    // no-op (which would otherwise look like a successful save).
    const { data: updatedRows, error: updateError } = await adminClient
      .from('canon_entities')
      .update({
        embedding: embedding,
        updated_at: new Date().toISOString(),
      })
      .eq('id', entityId)
      .select('id') as { data: Array<{ id: string }> | null; error: Error | null }

    if (updateError) {
      console.error('[hydrateEntity] Update error:', updateError)
      return { success: false, error: 'Failed to save embedding' }
    }
    if (!updatedRows || updatedRows.length === 0) {
      console.error('[hydrateEntity] Update affected 0 rows for entity', entityId)
      return { success: false, error: 'Embedding write affected no rows' }
    }

    revalidatePath('/admin/entities')
    return { success: true }
  } catch (err) {
    console.error('[hydrateEntity] OpenAI error:', err)
    return { success: false, error: 'Failed to generate embedding' }
  }
}

// ── User Management Actions ──────────────────────────────────

/**
 * Freeze (ban) a user account. Sets a far-future ban duration.
 */
export async function freezeUser(userId: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  if (userId === gate.userId) return { success: false, error: 'Cannot freeze your own account' }

  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, error: 'Admin client not available' }

  const { error } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: '876600h', // ~100 years
  })

  if (error) {
    console.error('[freezeUser] Error:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/admin/users')
  return { success: true }
}

/**
 * Unfreeze (unban) a user account.
 */
export async function unfreezeUser(userId: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, error: 'Admin client not available' }

  const { error } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: 'none',
  })

  if (error) {
    console.error('[unfreezeUser] Error:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/admin/users')
  return { success: true }
}

/**
 * Delete a user account entirely (auth + profile).
 */
export async function deleteUser(userId: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  if (userId === gate.userId) return { success: false, error: 'Cannot delete your own account' }

  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, error: 'Admin client not available' }

  // Delete auth user (Supabase cascades to profile via FK or trigger)
  const { error } = await adminClient.auth.admin.deleteUser(userId)

  if (error) {
    console.error('[deleteUser] Error:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/admin/users')
  return { success: true }
}

/**
 * Generate a password reset link for a user.
 */
export async function resetUserPassword(userId: string, email: string) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, error: 'Admin client not available' }

  const { data, error } = await adminClient.auth.admin.generateLink({
    type: 'recovery',
    email,
  })

  if (error) {
    console.error('[resetUserPassword] Error:', error)
    return { success: false, error: error.message }
  }

  return {
    success: true,
    resetLink: data.properties?.action_link || null,
  }
}

/**
 * Toggle admin status for a user.
 */
export async function toggleUserAdmin(userId: string, makeAdmin: boolean) {
  const gate = await gateAdmin()
  if (!gate.ok) return { success: false, error: gate.error }

  if (userId === gate.userId) return { success: false, error: 'Cannot change your own admin status' }

  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, error: 'Admin client not available' }

  const { error } = await adminClient
    .from('profiles')
    .update({ is_admin: makeAdmin, updated_at: new Date().toISOString() })
    .eq('id', userId)

  if (error) {
    console.error('[toggleUserAdmin] Error:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/admin/users')
  return { success: true }
}
