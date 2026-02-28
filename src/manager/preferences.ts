/**
 * Preference Manager
 *
 * Manages user preferences for auto-decision making.
 * Preferences are loaded from Supabase and matched against question patterns.
 */

import { supabase } from '../db/supabase';
import { UserPreference } from '../employees/types';

export interface PreferenceMatch {
  value: string;
  confidence: number;
  category: string;
  key: string;
}

/**
 * Category patterns for matching questions to preference categories.
 * Each pattern maps a question topic to a preference category/key.
 */
const CATEGORY_PATTERNS: Array<{
  patterns: RegExp[];
  category: string;
  key: string;
}> = [
  // Coding language preferences
  {
    patterns: [
      /(typescript|javascript)\s*(or|vs)/i,
      /which.*language/i,
      /use.*(ts|js|typescript|javascript)/i,
    ],
    category: 'coding',
    key: 'language',
  },
  // Framework preferences
  {
    patterns: [
      /(react|vue|angular|next|svelte|solid)\s*(or|vs)/i,
      /which.*framework/i,
      /use.*(react|vue|angular)/i,
    ],
    category: 'coding',
    key: 'framework',
  },
  // Styling preferences
  {
    patterns: [
      /(tailwind|css|styled|scss|bootstrap)\s*(or|vs)/i,
      /which.*style/i,
      /styling.*(use|prefer)/i,
    ],
    category: 'coding',
    key: 'styling',
  },
  // Database preferences
  {
    patterns: [
      /(postgres|postgresql|mysql|mongo|mongodb|sqlite)\s*(or|vs)/i,
      /which.*database/i,
      /database.*(use|prefer)/i,
    ],
    category: 'database',
    key: 'default',
  },
  // Deployment platform preferences
  {
    patterns: [
      /(vercel|netlify|aws|docker|kubernetes)\s*(or|vs)/i,
      /where.*deploy/i,
      /deployment.*(platform|method)/i,
    ],
    category: 'deployment',
    key: 'platform',
  },
  // Authentication provider preferences
  {
    patterns: [
      /(github|google|email|oauth|auth0)\s*(auth|login|signin)/i,
      /which.*auth/i,
      /authentication.*(provider|method)/i,
    ],
    category: 'auth',
    key: 'provider',
  },
  // Testing preferences
  {
    patterns: [
      /(write|add|need).*test/i,
      /should.*test/i,
      /testing.*(framework|library)/i,
    ],
    category: 'testing',
    key: 'enabled',
  },
  // Comment preferences
  {
    patterns: [
      /(add|write).*comment/i,
      /comment.*code/i,
      /document.*code/i,
    ],
    category: 'coding',
    key: 'comments',
  },
];

export class PreferenceManager {
  private preferences: Map<string, UserPreference> = new Map();
  private loaded: boolean = false;

  /**
   * Load all preferences from the database.
   */
  async load(): Promise<void> {
    if (!supabase) {
      console.warn('Supabase not configured, skipping preferences load');
      this.loaded = true;
      return;
    }

    const { data, error } = await supabase
      .from('user_preferences')
      .select('*');

    if (error) {
      console.error('Failed to load preferences:', error);
      return;
    }

    this.preferences.clear();
    for (const pref of data || []) {
      this.preferences.set(`${pref.category}:${pref.key}`, pref);
    }
    this.loaded = true;
  }

  /**
   * Get a specific preference by category and key.
   */
  get(category: string, key: string): UserPreference | undefined {
    return this.preferences.get(`${category}:${key}`);
  }

  /**
   * Set or update a preference.
   */
  async set(
    category: string,
    key: string,
    value: string,
    source: 'explicit' | 'learned' = 'explicit'
  ): Promise<void> {
    const confidence = source === 'explicit' ? 100 : 80;

    const { error } = await supabase
      .from('user_preferences')
      .upsert(
        {
          category,
          key,
          value,
          confidence,
          source,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'category,key' }
      );

    if (error) throw error;

    // Reload preferences to update local cache
    await this.load();
  }

  /**
   * Match a question against preference patterns.
   * Returns the matching preference if found.
   */
  match(questionText: string): PreferenceMatch | null {
    for (const { patterns, category, key } of CATEGORY_PATTERNS) {
      for (const pattern of patterns) {
        const match = questionText.match(pattern);
        if (match) {
          const pref = this.get(category, key);
          if (pref) {
            return {
              value: pref.value,
              confidence: pref.confidence,
              category,
              key,
            };
          }
        }
      }
    }
    return null;
  }

  /**
   * Get all preferences as an array.
   */
  getAll(): UserPreference[] {
    return Array.from(this.preferences.values());
  }

  /**
   * Check if preferences have been loaded.
   */
  isLoaded(): boolean {
    return this.loaded;
  }

  /**
   * Delete a preference.
   */
  async delete(category: string, key: string): Promise<void> {
    const { error } = await supabase
      .from('user_preferences')
      .delete()
      .eq('category', category)
      .eq('key', key);

    if (error) throw error;
    await this.load();
  }

  /**
   * Get preferences by category.
   */
  getByCategory(category: string): UserPreference[] {
    return this.getAll().filter(pref => pref.category === category);
  }
}
