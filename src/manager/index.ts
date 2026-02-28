/**
 * Main AI Manager
 *
 * Central decision-making system that auto-answers questions based on:
 * 1. Always-ask rules (highest priority - always escalate)
 * 2. Auto-approve rules (automatic answers)
 * 3. User preferences (explicit and learned)
 * 4. Learned patterns (from past decisions)
 *
 * Falls back to human escalation when no confident answer is found.
 */

import { Employee, Decision, PendingQuestion } from '../employees/types';
import { PreferenceManager } from './preferences';
import { DecisionEngine } from './decisions';
import { LearningSystem } from './learning';
import { supabase } from '../db/supabase';

export class MainAIManager {
  private preferences: PreferenceManager;
  private decisions: DecisionEngine;
  private learning: LearningSystem;
  private initialized: boolean = false;

  constructor() {
    this.preferences = new PreferenceManager();
    this.decisions = new DecisionEngine();
    this.learning = new LearningSystem();
  }

  /**
   * Initialize the manager by loading preferences and rules.
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    console.log('  Loading preferences...');
    try {
      await this.preferences.load();
      console.log('  Preferences loaded');
    } catch (error) {
      console.error('  Failed to load preferences:', error);
    }

    console.log('  Loading decision rules...');
    try {
      await this.decisions.loadRules();
      console.log('  Decision rules loaded');
    } catch (error) {
      console.error('  Failed to load rules:', error);
    }

    this.initialized = true;
    console.log('Main AI Manager initialized');
  }

  /**
   * Process a pending question and return a decision.
   * Decision flow:
   * 1. Check always_ask rules -> escalate
   * 2. Check auto_approve rules -> auto-answer
   * 3. Check user preferences -> auto-answer
   * 4. Check learned patterns -> auto-answer
   * 5. No match -> escalate to human
   */
  async processQuestion(question: PendingQuestion): Promise<Decision> {
    // Ensure we're initialized
    if (!this.initialized) {
      await this.initialize();
    }

    const questionText = question.question_text.toLowerCase();

    // Step 1: Check always_ask rules (highest priority)
    const escalateRule = this.decisions.checkAlwaysAsk(question.question_text);
    if (escalateRule) {
      return {
        action: 'escalate',
        reason: `Rule: always_ask (${escalateRule.trigger_pattern})`,
      };
    }

    // Step 2: Check auto_approve rules
    const autoRule = this.decisions.checkAutoApprove(question.question_text);
    if (autoRule && autoRule.default_answer) {
      return {
        action: 'auto_answer',
        answer: autoRule.default_answer,
        confidence: 95,
        reason: 'Rule: auto_approve',
      };
    }

    // Step 3: Check preferences
    const preference = this.preferences.match(question.question_text);
    if (preference) {
      return {
        action: 'auto_answer',
        answer: preference.value,
        confidence: preference.confidence,
        reason: `From preference (${preference.category}:${preference.key})`,
      };
    }

    // Step 4: Check learned patterns
    const learned = await this.learning.findPattern(question.question_text);
    if (learned && learned.count >= 3) {
      return {
        action: 'auto_answer',
        answer: learned.answer,
        confidence: learned.confidence,
        reason: `Learned from past decisions (${learned.count} occurrences)`,
      };
    }

    // Step 5: No confident match - escalate to human
    return {
      action: 'escalate',
      reason: 'No matching preference or rule',
    };
  }

  /**
   * Record a decision for learning purposes.
   */
  async recordDecision(
    question: PendingQuestion,
    answer: string,
    source: 'human' | 'auto'
  ): Promise<void> {
    await this.learning.recordDecision(question, answer, source);
  }

  /**
   * Update or create a user preference.
   */
  async updatePreference(
    category: string,
    key: string,
    value: string,
    source: 'explicit' | 'learned' = 'explicit'
  ): Promise<void> {
    await this.preferences.set(category, key, value, source);
  }

  /**
   * Get recent decision history.
   */
  async getDecisionLog(limit: number = 50): Promise<any[]> {
    const { data } = await supabase
      .from('decision_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    return data || [];
  }

  /**
   * Get all user preferences.
   */
  getPreferences() {
    return this.preferences.getAll();
  }

  /**
   * Get all decision rules.
   */
  getRules() {
    return this.decisions.getRules();
  }

  /**
   * Add a new decision rule.
   */
  async addRule(rule: {
    rule_type: 'auto_approve' | 'always_ask' | 'learn';
    trigger_pattern: string;
    action: string;
    default_answer?: string;
    category?: string;
    priority: number;
  }): Promise<void> {
    await this.decisions.addRule(rule);
  }

  /**
   * Remove a decision rule.
   */
  async removeRule(ruleId: string): Promise<void> {
    await this.decisions.removeRule(ruleId);
  }

  /**
   * Get learning statistics.
   */
  async getLearningStats() {
    return await this.learning.getStats();
  }

  /**
   * Process a batch of pending questions.
   * Returns decisions for all questions.
   */
  async processBatch(
    questions: PendingQuestion[]
  ): Promise<Map<string, Decision>> {
    const results = new Map<string, Decision>();

    for (const question of questions) {
      const decision = await this.processQuestion(question);
      results.set(question.id, decision);
    }

    return results;
  }

  /**
   * Get questions that can be auto-answered vs need escalation.
   */
  async categorizeQuestions(questions: PendingQuestion[]): Promise<{
    autoAnswerable: Array<{ question: PendingQuestion; decision: Decision }>;
    needsEscalation: Array<{ question: PendingQuestion; decision: Decision }>;
  }> {
    const autoAnswerable: Array<{ question: PendingQuestion; decision: Decision }> = [];
    const needsEscalation: Array<{ question: PendingQuestion; decision: Decision }> = [];

    for (const question of questions) {
      const decision = await this.processQuestion(question);

      if (decision.action === 'auto_answer') {
        autoAnswerable.push({ question, decision });
      } else {
        needsEscalation.push({ question, decision });
      }
    }

    return { autoAnswerable, needsEscalation };
  }

  /**
   * Check if the manager is ready to process questions.
   */
  isReady(): boolean {
    return this.initialized;
  }

  /**
   * Reload all data from the database.
   */
  async reload(): Promise<void> {
    this.initialized = false;
    await this.initialize();
  }
}

// Singleton instance
export const mainAI = new MainAIManager();
