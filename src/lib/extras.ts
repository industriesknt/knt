import { supabase } from './supabase'
import { useData } from './api'

export type ContentItem = {
  id: string
  title: string
  hook: string | null
  caption: string | null
  filming_notes: string | null
  post_on: string | null
  published: boolean
  views: number
  reach: number
  likes: number
  comments: number
  shares: number
  saves: number
  watch_seconds: number
  follower_growth: number
}

export type EventRow = {
  id: string
  name: string
  kind: string
  starts_at: string | null
  location: string | null
  entry_cents: number
  budget_cents: number
  actual_cents: number
  transport_notes: string | null
  notes: string | null
}

export type Doc = { id: string; name: string; folder: string | null; tags: string[] | null; expires_on: string | null; file_path: string | null; notes: string | null }

export type BizIdea = {
  id: string
  title: string
  kind: string
  est_cost_cents: number
  expected_income_cents: number
  expected_return: string | null
  research: string | null
  status: string
  votes: number
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listContent(): Promise<ContentItem[]> {
  return unwrap(await supabase.from('content_items').select('*').order('post_on', { ascending: false, nullsFirst: false })) as ContentItem[]
}

export async function saveContent(c: Partial<ContentItem>): Promise<void> {
  const res = c.id ? await supabase.from('content_items').update(c).eq('id', c.id) : await supabase.from('content_items').insert(c)
  if (res.error) throw new Error(res.error.message)
}

export async function listEvents(): Promise<EventRow[]> {
  return unwrap(await supabase.from('events').select('*').order('starts_at', { ascending: false, nullsFirst: false })) as EventRow[]
}

export async function saveEvent(e: Partial<EventRow>): Promise<void> {
  const res = e.id ? await supabase.from('events').update(e).eq('id', e.id) : await supabase.from('events').insert(e)
  if (res.error) throw new Error(res.error.message)
}

export async function listDocs(): Promise<Doc[]> {
  return unwrap(await supabase.from('documents').select('*').order('created_at', { ascending: false })) as Doc[]
}

export async function saveDoc(d: Partial<Doc>): Promise<void> {
  const res = d.id ? await supabase.from('documents').update(d).eq('id', d.id) : await supabase.from('documents').insert(d)
  if (res.error) throw new Error(res.error.message)
}

export async function uploadDoc(file: File): Promise<string> {
  const path = `documents/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const { error } = await supabase.storage.from('knt').upload(path, file)
  if (error) throw new Error(error.message)
  return path
}

export async function listBizIdeas(): Promise<BizIdea[]> {
  const { data, error } = await supabase.from('business_ideas').select('*, v_business_idea_votes!left(votes)').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  type Row = BizIdea & { v_business_idea_votes: { votes: number }[] | null }
  return (data as unknown as Row[]).map((r) => {
    const votes = Number(r.v_business_idea_votes?.[0]?.votes ?? 0)
    const { v_business_idea_votes: _v, ...rest } = r
    void _v
    return { ...rest, votes }
  })
}

export async function saveBizIdea(i: Partial<BizIdea>): Promise<void> {
  const res = i.id ? await supabase.from('business_ideas').update(i).eq('id', i.id) : await supabase.from('business_ideas').insert(i)
  if (res.error) throw new Error(res.error.message)
}

export async function convertIdea(id: string, target: 'project' | 'goal'): Promise<void> {
  const { error } = await supabase.rpc('business_idea_convert', { p_idea: id, p_target: target })
  if (error) throw new Error(error.message)
}

export { useData }
