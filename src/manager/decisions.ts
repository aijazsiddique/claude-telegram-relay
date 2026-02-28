/**
 * Decision Rules Engine
 *
 * Manages decision rules for auto-approving or escalating questions.
 * Rules are loaded from the database and include default rules.
 */

import { supabase } from '../db/supabase';
import { DecisionRule } from '../employees/types';

/**
 * Default rules that are initialized when the database is empty.
 * These provide sensible defaults for common decisions.
 */
const DEFAULT_RULES: Omit<DecisionRule, 'id' | 'created_at'>[] = [
  // AUTO-APPROVE rules - safe decisions that can be made automatically
  {
    rule_type: 'auto_approve',
    trigger_pattern: '(tabs|spaces)',
    action: 'auto_answer',
    default_answer: 'tabs',
    priority: 90,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: '(TypeScript|JavaScript)',
    action: 'auto_answer',
    default_answer: 'TypeScript',
    priority: 90,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'add.*test',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 80,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'error.*handling',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 80,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'add.*comment',
    action: 'auto_answer',
    default_answer: 'minimal',
    priority: 70,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'format.*code',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 80,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'fix.*typo',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 90,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'refactor.*(small|minor|simple)',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 70,
  },
  {
    rule_type: 'auto_approve',
    trigger_pattern: 'add.*type',
    action: 'auto_answer',
    default_answer: 'yes',
    priority: 85,
  },

  // ALWAYS ASK rules - dangerous operations that need human confirmation
  {
    rule_type: 'always_ask',
    trigger_pattern: 'delete.*(database|table|all)',
    action: 'escalate',
    priority: 100,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'push.*(main|master|production)',
    action: 'escalate',
    priority: 100,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'send.*(email|message|notification)',
    action: 'escalate',
    priority: 95,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: '(pay|purchase|buy|upgrade)',
    action: 'escalate',
    priority: 100,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'delete.*file',
    action: 'escalate',
    priority: 90,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'drop.*table',
    action: 'escalate',
    priority: 100,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'production',
    action: 'escalate',
    priority: 85,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'deploy',
    action: 'escalate',
    priority: 80,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: '(password|secret|key|token)',
    action: 'escalate',
    priority: 100,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: '(expose|public|share)',
    action: 'escalate',
    priority: 95,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'migration',
    action: 'escalate',
    priority: 75,
  },
  {
    rule_type: 'always_ask',
    trigger_pattern: 'revert',
    action: 'escalate',
    priority: 70,
  },

  // LEARN rules - patterns to learn from
  {
    rule_type: 'learn',
    trigger_pattern: 'which.*framework',
    action: 'learn',
    category: 'coding',
    priority: 50,
  },
  {
    rule_type: 'learn',
    trigger_pattern: 'what.*style',
    action: 'learn',
    category: 'communication',
    priority: 50,
  },
  {
    rule_type: 'learn',
    trigger_pattern: 'prefer',
    action: 'learn',
    category: 'general',
    priority: 40,
  },
];

export class DecisionEngine {
  private rules: DecisionRule[] = [];
  private loaded: boolean = false;

  /**
   * Load rules from the database.
   * Initializes default rules if database is empty.
   */
  async loadRules(): Promise<void> {
    if (!supabase) {
      console.warn('  Supabase not configured, using in-memory default rules');
      this.rules = DEFAULT_RULES.map((rule, index) => ({
        ...rule,
        id: `default-${index}`,
        created_at: new Date().toISOString(),
      })) as DecisionRule[];
      this.loaded = true;
      return;
    }

    try {
      const { data, error } = await supabase
        .from('decision_rules')
        .select('*')
        .order('priority', { ascending: false });

      if (error) {
        console.error('  Error loading rules:', error.message);
        // Use default rules in memory
        this.rules = DEFAULT_RULES.map((rule, index) => ({
          ...rule,
          id: `default-${index}`,
          created_at: new Date().toISOString(),
        })) as DecisionRule[];
        this.loaded = true;
        return;
      }

      if (!data || data.length === 0) {
        console.log('  No rules in DB, initializing defaults...');
        await this.initializeDefaultRules();
        return;
      }

      this.rules = data;
      this.loaded = true;
    } catch (err) {
      console.error('  Exception loading rules:', err);
      // Fallback to in-memory defaults
      this.rules = DEFAULT_RULES.map((rule, index) => ({
        ...rule,
        id: `default-${index}`,
        created_at: new Date().toISOString(),
      })) as DecisionRule[];
      this.loaded = true;
    }
  }

  /**
   * Initialize the database with default rules.
   */
  private async initializeDefaultRules(): Promise<void> {
    try {
      // Insert all rules at once
      const { error } = await supabase
        .from('decision_rules')
        .insert(DEFAULT_RULES);

      if (error) {
        console.error('  Failed to insert default rules:', error.message);
        // Use in-memory defaults anyway
        this.rules = DEFAULT_RULES.map((rule, index) => ({
          ...rule,
          id: `default-${index}`,
          created_at: new Date().toISOString(),
        })) as DecisionRule[];
        this.loaded = true;
        return;
      }

      // Reload from DB
      const { data } = await supabase
        .from('decision_rules')
        .select('*')
        .order('priority', { ascending: false });

      this.rules = data || [];
      this.loaded = true;
    } catch (err) {
      console.error('  Exception initializing default rules:', err);
      this.rules = DEFAULT_RULES.map((rule, index) => ({
        ...rule,
        id: `default-${index}`,
        created_at: new Date().toISOString(),
      })) as DecisionRule[];
      this.loaded = true;
    }
  }

  /**
   * Check if a question matches any always_ask rule.
   * Returns the matching rule or null.
   */
  checkAlwaysAsk(text: string): DecisionRule | null {
    return (
      this.rules.find(
        rule =>
          rule.rule_type === 'always_ask' &&
          this.matchPattern(text, rule.trigger_pattern)
      ) || null
    );
  }

  /**
   * Check if a question matches any auto_approve rule.
   * Returns the matching rule or null.
   */
  checkAutoApprove(text: string): DecisionRule | null {
    return (
      this.rules.find(
        rule =>
          rule.rule_type === 'auto_approve' &&
          this.matchPattern(text, rule.trigger_pattern)
      ) || null
    );
  }

  /**
   * Check if a question matches any learn rule.
   * Returns the matching rule or null.
   */
  checkLearn(text: string): DecisionRule | null {
    return (
      this.rules.find(
        rule =>
          rule.rule_type === 'learn' &&
          this.matchPattern(text, rule.trigger_pattern)
      ) || null
    );
  }

  /**
   * Match text against a pattern (regex or simple string).
   */
  private matchPattern(text: string, pattern: string): boolean {
    try {
      const regex = new RegExp(pattern, 'i');
      return regex.test(text);
    } catch {
      // If pattern is not valid regex, do simple substring match
      return text.toLowerCase().includes(pattern.toLowerCase());
    }
  }

  /**
   * Add a new rule.
   */
  async addRule(rule: Omit<DecisionRule, 'id' | 'created_at'>): Promise<void> {
    const { error } = await supabase.from('decision_rules').insert(rule);

    if (error) throw error;
    await this.loadRules();
  }

  /**
   * Remove a rule by ID.
   */
  async removeRule(ruleId: string): Promise<void> {
    await supabase.from('decision_rules').delete().eq('id', ruleId);

    await this.loadRules();
  }

  /**
   * Update an existing rule.
   */
  async updateRule(
    ruleId: string,
    updates: Partial<Omit<DecisionRule, 'id' | 'created_at'>>
  ): Promise<void> {
    const { error } = await supabase
      .from('decision_rules')
      .update(updates)
      .eq('id', ruleId);

    if (error) throw error;
    await this.loadRules();
  }

  /**
   * Get all rules.
   */
  getRules(): DecisionRule[] {
    return [...this.rules];
  }

  /**
   * Get rules by type.
   */
  getRulesByType(type: 'auto_approve' | 'always_ask' | 'learn'): DecisionRule[] {
    return this.rules.filter(rule => rule.rule_type === type);
  }

  /**
   * Check if rules have been loaded.
   */
  isLoaded(): boolean {
    return this.loaded;
  }
}
