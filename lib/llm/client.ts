import Anthropic from '@anthropic-ai/sdk';

/**
 * Claude client. Supports a newapi-compatible gateway via ANTHROPIC_BASE_URL
 * (leave empty for the official Anthropic API).
 */
export const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL || undefined,
});

export const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
