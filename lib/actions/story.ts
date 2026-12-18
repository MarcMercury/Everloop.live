'use server'

import { createClient } from '@/lib/supabase/server'
import { type Json, type StoryScope } from '@/types/database'

export interface SubmitStoryResult {
  success: boolean
  error?: string
  storyId?: string
}

export async function submitStory(
  title: string,
  content: Json
): Promise<SubmitStoryResult> {
  return { success: false, error: 'The writing studio has been retired.' }
}

export async function saveDraft(
  title: string,
  content: Json,
  storyId?: string
): Promise<SubmitStoryResult> {
  return { success: false, error: 'The writing studio has been retired.' }
}

// =============================================================================
// SUBMIT EXISTING STORY BY ID
// Submits an existing draft story for review
// =============================================================================

export async function submitStoryById(storyId: string): Promise<SubmitStoryResult> {
  return { success: false, error: 'The writing studio has been retired.' }
}

/**
 * Delete a story (only drafts or rejected stories owned by the user)
 */
export async function deleteStory(storyId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  
  if (authError || !user) {
    return { success: false, error: 'You must be logged in.' }
  }
  
  // First verify the story belongs to this user and is deletable
  const { data: story, error: fetchError } = await supabase
    .from('stories')
    .select('id, author_id, canon_status')
    .eq('id', storyId)
    .single() as { data: { id: string; author_id: string; canon_status: string } | null; error: Error | null }
  
  if (fetchError || !story) {
    return { success: false, error: 'Story not found.' }
  }
  
  if (story.author_id !== user.id) {
    return { success: false, error: 'You can only delete your own stories.' }
  }
  
  // Only allow deletion of drafts, revision-requested, and rejected stories
  if (!['draft', 'revision_requested', 'rejected'].includes(story.canon_status)) {
    return { success: false, error: 'You can only delete drafts, stories awaiting revision, or rejected stories.' }
  }
  
  // Delete associated records first (order matters for foreign key constraints)
  // These tables may not exist yet or have no data, so we ignore errors
  await Promise.all([
    supabase.from('story_reviews').delete().eq('story_id', storyId),
    supabase.from('story_comments').delete().eq('story_id', storyId),
    supabase.from('story_chapters').delete().eq('story_id', storyId),
    supabase.from('story_revisions').delete().eq('story_id', storyId),
    supabase.from('story_collaborators').delete().eq('story_id', storyId),
    supabase.from('writing_sessions').delete().eq('story_id', storyId),
  ])
  
  // Delete the story
  const { error: deleteError } = await supabase
    .from('stories')
    .delete()
    .eq('id', storyId)
  
  if (deleteError) {
    console.error('Delete error:', deleteError)
    return { success: false, error: 'Failed to delete story.' }
  }
  
  return { success: true }
}

// =============================================================================
// CREATE DRAFT STORY
// Creates a new empty draft story with the specified scope
// =============================================================================

export interface CreateDraftResult {
  success: boolean
  error?: string
  storyId?: string
}

export async function createDraftStory(
  scope: StoryScope,
  templateTitle?: string,
  templateContent?: Json
): Promise<CreateDraftResult> {
  return { success: false, error: 'The writing studio has been retired.' }
}
