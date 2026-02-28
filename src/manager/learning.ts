/**
 * Learning System
 *
 * Tracks past decisions and learns patterns from them.
 * Uses semantic search to find similar questions and their answers.
 */

import { supabase } from '../db/supabase';
import { PendingQuestion } from '../employees/types';
import { generateEmbedding, extractKeywords } from '../memory/semantic';

export interface LearnedPattern {
  answer: string;
  count: number;
  confidence: number;
}

export class LearningSystem {
  /**
   * Record a decision in the history.
   * Also checks if this creates a learnable pattern.
   */
  async recordDecision(
    question: PendingQuestion,
    answer: string,
    source: 'human' | 'auto'
  ): Promise<void> {
    // Generate embedding for the question
    const embedding = await this.getEmbedding(question.question_text);

    // Record in decision history
    const { error } = await supabase.from('decision_history').insert({
      question_text: question.question_text,
      question_embedding: embedding.length > 0 ? embedding : null,
      answer,
      employee_id: question.employee_id,
      source,
    });

    if (error) {
      console.error('Failed to record decision:', error);
      return;
    }

    // Check if this creates a pattern
    await this.checkForPattern(question.question_text, answer);
  }

  /**
   * Find a learned pattern for a question.
   * Returns the most common answer if a pattern exists.
   */
  async findPattern(questionText: string): Promise<LearnedPattern | null> {
    // First try semantic search
    const embedding = await this.getEmbedding(questionText);

    if (embedding.length > 0) {
      const pattern = await this.semanticPatternSearch(embedding);
      if (pattern) return pattern;
    }

    // Fall back to keyword search
    return await this.keywordPatternSearch(questionText);
  }

  /**
   * Search for patterns using semantic similarity.
   */
  private async semanticPatternSearch(
    embedding: number[]
  ): Promise<LearnedPattern | null> {
    try {
      const { data, error } = await supabase.rpc('search_decisions', {
        query_embedding: embedding,
        match_threshold: 0.8,
        match_count: 10,
      });

      if (error || !data || data.length === 0) return null;

      return this.aggregateAnswers(data);
    } catch {
      return null;
    }
  }

  /**
   * Search for patterns using keyword matching.
   */
  private async keywordPatternSearch(
    questionText: string
  ): Promise<LearnedPattern | null> {
    const keywords = extractKeywords(questionText);

    if (keywords.length === 0) return null;

    // Search for similar questions using keywords
    const { data, error } = await supabase
      .from('decision_history')
      .select('answer, question_text')
      .or(keywords.map(k => `question_text.ilike.%${k}%`).join(','))
      .order('created_at', { ascending: false })
      .limit(20);

    if (error || !data || data.length === 0) return null;

    // Filter to only include questions with good keyword overlap
    const filtered = data.filter((item: any) => {
      const itemKeywords = new Set(extractKeywords(item.question_text));
      const queryKeywords = new Set(keywords);
      const intersection = [...itemKeywords].filter(k => queryKeywords.has(k));
      return intersection.length >= Math.min(2, keywords.length);
    });

    return this.aggregateAnswers(filtered);
  }

  /**
   * Aggregate answers and find the most common one.
   */
  private aggregateAnswers(
    decisions: Array<{ answer: string; similarity?: number }>
  ): LearnedPattern | null {
    if (decisions.length === 0) return null;

    // Count occurrences of each answer
    const answerCounts: Record<string, number> = {};
    for (const decision of decisions) {
      answerCounts[decision.answer] =
        (answerCounts[decision.answer] || 0) + 1;
    }

    // Find most common answer
    let maxAnswer = '';
    let maxCount = 0;
    for (const [answer, count] of Object.entries(answerCounts)) {
      if (count > maxCount) {
        maxAnswer = answer;
        maxCount = count;
      }
    }

    // Only return if we have at least 3 matching decisions
    if (maxCount < 3) return null;

    // Calculate confidence based on count and consistency
    const consistency = maxCount / decisions.length;
    const countBonus = Math.min(maxCount * 5, 25);
    const confidence = Math.min(Math.round(70 + countBonus + consistency * 5), 95);

    return {
      answer: maxAnswer,
      count: maxCount,
      confidence,
    };
  }

  /**
   * Check if repeated decisions create a learnable pattern.
   */
  private async checkForPattern(
    questionText: string,
    answer: string
  ): Promise<void> {
    const keywords = extractKeywords(questionText);

    if (keywords.length === 0) return;

    // Look for similar questions with the same answer
    const { data } = await supabase
      .from('decision_history')
      .select('answer, question_text')
      .or(keywords.map(k => `question_text.ilike.%${k}%`).join(','))
      .limit(50);

    if (!data) return;

    const sameAnswer = data.filter(
      (d: any) => d.answer.toLowerCase() === answer.toLowerCase()
    );

    if (sameAnswer.length >= 3) {
      // We have a pattern - log it for now
      console.log(
        `Learned pattern: "${questionText}" -> "${answer}" (${sameAnswer.length} occurrences)`
      );

      // In the future, this could auto-create a preference or rule
      // For now, the pattern will be found via findPattern()
    }
  }

  /**
   * Get embedding for a text, handling errors gracefully.
   */
  private async getEmbedding(text: string): Promise<number[]> {
    try {
      return await generateEmbedding(text);
    } catch {
      return [];
    }
  }

  /**
   * Get recent decisions for display/analysis.
   */
  async getRecentLearnings(limit: number = 20): Promise<any[]> {
    const { data } = await supabase
      .from('decision_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    return data || [];
  }

  /**
   * Get statistics about learned patterns.
   */
  async getStats(): Promise<{
    totalDecisions: number;
    humanDecisions: number;
    autoDecisions: number;
    topPatterns: Array<{ answer: string; count: number }>;
  }> {
    // Get total counts
    const { count: totalDecisions } = await supabase
      .from('decision_history')
      .select('*', { count: 'exact', head: true });

    const { count: humanDecisions } = await supabase
      .from('decision_history')
      .select('*', { count: 'exact', head: true })
      .eq('source', 'human');

    const { count: autoDecisions } = await supabase
      .from('decision_history')
      .select('*', { count: 'exact', head: true })
      .eq('source', 'auto');

    // Get answer distribution
    const { data } = await supabase
      .from('decision_history')
      .select('answer')
      .limit(1000);

    const answerCounts: Record<string, number> = {};
    for (const item of data || []) {
      answerCounts[item.answer] = (answerCounts[item.answer] || 0) + 1;
    }

    const topPatterns = Object.entries(answerCounts)
      .map(([answer, count]) => ({ answer, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalDecisions: totalDecisions || 0,
      humanDecisions: humanDecisions || 0,
      autoDecisions: autoDecisions || 0,
      topPatterns,
    };
  }

  /**
   * Clear old decisions (cleanup).
   */
  async clearOldDecisions(olderThanDays: number = 90): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const { data, error } = await supabase
      .from('decision_history')
      .delete()
      .lt('created_at', cutoff.toISOString())
      .select('id');

    if (error) {
      console.error('Failed to clear old decisions:', error);
      return 0;
    }

    return data?.length || 0;
  }
}
