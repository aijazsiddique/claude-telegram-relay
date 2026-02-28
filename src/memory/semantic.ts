/**
 * Semantic Memory Module
 *
 * Handles embedding generation and semantic search for the learning system.
 * Uses Supabase Edge Functions for embedding generation when available,
 * falls back to simple text matching otherwise.
 */

import { supabase } from '../db/supabase';
import { EmployeeMemory } from '../employees/types';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const EMBEDDING_MODEL = 'text-embedding-3-small';

/**
 * Generate an embedding for the given text.
 * Uses Supabase Edge Function if available, otherwise returns empty array.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    // Try to use the embed Edge Function first
    const { data, error } = await supabase.functions.invoke('embed', {
      body: { text },
    });

    if (!error && data?.embedding) {
      return data.embedding;
    }

    // Fallback: Direct OpenAI call if API key is available
    if (OPENAI_API_KEY) {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: EMBEDDING_MODEL,
          input: text.slice(0, 8000) // Truncate to token limit
        })
      });

      const responseData = await response.json();
      if (responseData.data?.[0]?.embedding) {
        return responseData.data[0].embedding;
      }
    }

    // Edge function not available - return empty embedding
    // The system will fall back to keyword matching
    return [];
  } catch {
    // Embedding not available - this is fine, we'll use fallback matching
    return [];
  }
}

/**
 * Search for semantically similar decisions.
 * Uses the search Edge Function for semantic matching.
 */
export async function searchSimilarDecisions(
  query: string,
  options: {
    matchThreshold?: number;
    matchCount?: number;
  } = {}
): Promise<Array<{ answer: string; similarity: number }>> {
  const { matchThreshold = 0.8, matchCount = 10 } = options;

  try {
    // Generate embedding for the query
    const embedding = await generateEmbedding(query);

    if (embedding.length === 0) {
      // Fall back to keyword search
      return await keywordSearch(query, matchCount);
    }

    // Use the search Edge Function
    const { data, error } = await supabase.functions.invoke('search', {
      body: {
        query,
        query_embedding: embedding,
        match_threshold: matchThreshold,
        match_count: matchCount,
        table: 'decision_history',
      },
    });

    if (error || !data) {
      return await keywordSearch(query, matchCount);
    }

    return data.map((item: any) => ({
      answer: item.answer,
      similarity: item.similarity || 0,
    }));
  } catch {
    return await keywordSearch(query, matchCount);
  }
}

/**
 * Fallback keyword search when semantic search is not available.
 */
async function keywordSearch(
  query: string,
  limit: number
): Promise<Array<{ answer: string; similarity: number }>> {
  // Extract keywords from the query
  const keywords = extractKeywords(query);

  if (keywords.length === 0) {
    return [];
  }

  // Search for matching decisions
  const { data, error } = await supabase
    .from('decision_history')
    .select('answer, question_text')
    .or(keywords.map(k => `question_text.ilike.%${k}%`).join(','))
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  // Calculate simple similarity based on keyword overlap
  return data.map((item: any) => {
    const itemKeywords = new Set(extractKeywords(item.question_text));
    const queryKeywords = new Set(keywords);
    const intersection = [...itemKeywords].filter(k => queryKeywords.has(k));
    const union = new Set([...itemKeywords, ...queryKeywords]);
    const similarity = union.size > 0 ? intersection.length / union.size : 0;

    return {
      answer: item.answer,
      similarity,
    };
  });
}

/**
 * Extract meaningful keywords from text.
 */
export function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'which', 'what', 'should', 'do', 'you', 'want', 'would', 'like',
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
    'would', 'could', 'should', 'may', 'might', 'must', 'shall',
    'can', 'need', 'dare', 'ought', 'used', 'to', 'of', 'in',
    'for', 'on', 'with', 'at', 'by', 'from', 'as', 'into',
    'through', 'during', 'before', 'after', 'above', 'below',
    'between', 'under', 'again', 'further', 'then', 'once',
    'here', 'there', 'when', 'where', 'why', 'how', 'all', 'each',
    'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor',
    'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
    'just', 'and', 'but', 'if', 'or', 'because', 'until', 'while',
    'this', 'that', 'these', 'those', 'am', 'it', 'its', 'i', 'me',
    'my', 'we', 'our', 'you', 'your', 'he', 'him', 'his', 'she',
    'her', 'they', 'them', 'their', 'use', 'using', 'used',
  ]);

  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));

  // Return unique keywords
  return [...new Set(words)];
}

/**
 * Search for semantically similar employee memories.
 */
export async function searchSimilar(
  query: string,
  options: { employeeId?: string; limit?: number; threshold?: number }
): Promise<EmployeeMemory[]> {
  const { employeeId, limit = 5, threshold = 0.2 } = options;

  const embedding = await generateEmbedding(query);

  if (embedding.length > 0) {
    // Use RPC function for vector search
    const { data, error } = await supabase.rpc('search_memories', {
      query_embedding: embedding,
      employee_id: employeeId || null,
      match_threshold: 1 - threshold, // cosine similarity
      match_count: limit
    });

    if (!error && data) {
      return data;
    }
  }

  // Fallback: keyword search for memories
  return keywordMemorySearch(query, employeeId, limit);
}

/**
 * Fallback keyword search for employee memories.
 */
async function keywordMemorySearch(
  query: string,
  employeeId?: string,
  limit: number = 5
): Promise<EmployeeMemory[]> {
  const keywords = extractKeywords(query);

  if (keywords.length === 0) {
    return [];
  }

  let queryBuilder = supabase
    .from('employee_memory')
    .select('*')
    .or(keywords.map(k => `content.ilike.%${k}%`).join(','));

  if (employeeId) {
    queryBuilder = queryBuilder.eq('employee_id', employeeId);
  }

  const { data, error } = await queryBuilder
    .order('importance', { ascending: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return data;
}

/**
 * Search across all employees' memories.
 */
export async function searchAcrossEmployees(
  query: string,
  options: { limit?: number; threshold?: number }
): Promise<(EmployeeMemory & { similarity?: number })[]> {
  const { limit = 10, threshold = 0.2 } = options;

  const embedding = await generateEmbedding(query);

  if (embedding.length > 0) {
    const { data, error } = await supabase.rpc('search_all_memories', {
      query_embedding: embedding,
      match_threshold: 1 - threshold,
      match_count: limit
    });

    if (!error && data) {
      return data;
    }
  }

  // Fallback
  const memories = await keywordMemorySearch(query, undefined, limit);
  return memories;
}

/**
 * Find memories related to a specific memory.
 */
export async function findRelatedMemories(
  memoryId: string,
  limit: number = 5
): Promise<EmployeeMemory[]> {
  // Get the embedding for the source memory
  const { data: sourceMemory, error: fetchError } = await supabase
    .from('employee_memory')
    .select('embedding, employee_id')
    .eq('id', memoryId)
    .single();

  if (fetchError || !sourceMemory?.embedding) {
    return [];
  }

  // Find similar memories using the stored embedding
  const { data, error } = await supabase.rpc('search_memories', {
    query_embedding: sourceMemory.embedding,
    employee_id: sourceMemory.employee_id,
    match_threshold: 0.7,
    match_count: limit + 1 // +1 to exclude the source itself
  });

  if (error || !data) {
    return [];
  }

  // Filter out the source memory
  return data.filter((m: EmployeeMemory) => m.id !== memoryId).slice(0, limit);
}
