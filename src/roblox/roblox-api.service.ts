import logger from '../utils/logger';
import { RobloxUser, RobloxUserSearchResult } from './types';

/**
 * Roblox API Service
 *
 * HTTP client for the official Roblox API.
 * Handles user search, profile lookup, account age calculation,
 * and presence checks.
 *
 * Uses circuit breaker pattern to handle API rate limits gracefully.
 * Roblox API is free with no API key required.
 *
 * Endpoints used:
 * - users.roblox.com/v1/users/{userId}
 * - users.roblox.com/v1/users/search
 * - users.roblox.com/v1/usernames/users
 * - thumbnails.roblox.com/v1/users/avatar-headshot
 */
export class RobloxApiService {
  private readonly USERS_API = 'https://users.roblox.com';
  private readonly THUMBNAILS_API = 'https://thumbnails.roblox.com';

  // Simple rate limiter: max 30 requests per minute
  private requestTimestamps: number[] = [];
  private readonly MAX_REQUESTS_PER_MINUTE = 30;

  // Circuit breaker
  private failureCount = 0;
  private lastFailureTime = 0;
  private circuitOpen = false;
  private readonly FAILURE_THRESHOLD = 5;
  private readonly CIRCUIT_TIMEOUT = 60000;

  // ─── Search User by Username ───────────────────────────────────────────────

  async searchUser(username: string): Promise<RobloxUser | null> {
    // First try exact match via usernames endpoint
    const exactMatch = await this.getUserByUsername(username);
    if (exactMatch) return exactMatch;

    // Fallback to search
    const searchResult = await this.executeWithProtection<RobloxUserSearchResult>(
      `${this.USERS_API}/v1/users/search?keyword=${encodeURIComponent(username)}&limit=10`
    );

    if (!searchResult || !searchResult.data || searchResult.data.length === 0) {
      return null;
    }

    // Find exact or closest match
    const exact = searchResult.data.find(
      (u) => u.name.toLowerCase() === username.toLowerCase()
    );
    const userId = exact ? exact.id : searchResult.data[0].id;

    return this.getUserById(userId);
  }

  // ─── Get User by Username (Exact) ──────────────────────────────────────────

  async getUserByUsername(username: string): Promise<RobloxUser | null> {
    try {
      const response = await this.executeWithProtection<{
        data: Array<{ requestedUsername: string; id: number; name: string; displayName: string }>;
      }>(
        `${this.USERS_API}/v1/usernames/users`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            usernames: [username],
            excludeBannedUsers: false,
          }),
        }
      );

      if (!response || !response.data || response.data.length === 0) {
        return null;
      }

      const match = response.data[0];
      return this.getUserById(match.id);
    } catch (error) {
      logger.debug('getUserByUsername failed, falling back to search', { username, error });
      return null;
    }
  }

  // ─── Get User by ID ────────────────────────────────────────────────────────

  async getUserById(userId: number): Promise<RobloxUser | null> {
    const user = await this.executeWithProtection<RobloxUser>(
      `${this.USERS_API}/v1/users/${userId}`
    );

    if (!user || !user.id) return null;
    return user;
  }

  // ─── Calculate Account Age ─────────────────────────────────────────────────

  calculateAccountAgeDays(createdDate: string): number {
    const created = new Date(createdDate);
    const now = new Date();
    const diffMs = Math.abs(now.getTime() - created.getTime());
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }

  // ─── Get Avatar Thumbnail URL ──────────────────────────────────────────────

  async getAvatarUrl(userId: number, size: string = '150x150'): Promise<string | null> {
    try {
      const response = await this.executeWithProtection<{
        data: Array<{ targetId: number; state: string; imageUrl: string }>;
      }>(
        `${this.THUMBNAILS_API}/v1/users/avatar-headshot?userIds=${userId}&size=${size}&format=Png&isCircular=false`
      );

      if (!response || !response.data || response.data.length === 0) {
        return null;
      }

      const thumbnail = response.data[0];
      return thumbnail.state === 'Completed' ? thumbnail.imageUrl : null;
    } catch {
      return null;
    }
  }

  // ─── Batch Get Users ───────────────────────────────────────────────────────

  async getUsersByIds(userIds: number[]): Promise<RobloxUser[]> {
    if (userIds.length === 0) return [];

    try {
      const response = await this.executeWithProtection<{ data: RobloxUser[] }>(
        `${this.USERS_API}/v1/users`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userIds: userIds.slice(0, 100), // API limit
            excludeBannedUsers: false,
          }),
        }
      );

      return response?.data || [];
    } catch {
      return [];
    }
  }

  // ─── Health Check ──────────────────────────────────────────────────────────

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.USERS_API}/v1/users/1`);
      return response.ok;
    } catch {
      return false;
    }
  }

  isCircuitOpen(): boolean {
    return this.circuitOpen;
  }

  // ─── Rate Limiter ──────────────────────────────────────────────────────────

  private checkRateLimit(): boolean {
    const now = Date.now();
    // Remove timestamps older than 1 minute
    this.requestTimestamps = this.requestTimestamps.filter(
      (ts) => now - ts < 60000
    );

    if (this.requestTimestamps.length >= this.MAX_REQUESTS_PER_MINUTE) {
      return false;
    }

    this.requestTimestamps.push(now);
    return true;
  }

  // ─── Circuit Breaker + Rate Limit Protection ───────────────────────────────

  private async executeWithProtection<T>(
    url: string,
    options?: RequestInit
  ): Promise<T | null> {
    // Check circuit breaker
    if (this.circuitOpen) {
      if (Date.now() - this.lastFailureTime > this.CIRCUIT_TIMEOUT) {
        this.circuitOpen = false;
        this.failureCount = 0;
        logger.info('Roblox API circuit breaker closed (timeout elapsed)');
      } else {
        logger.warn('Roblox API circuit breaker is open');
        throw new Error('API do Roblox temporariamente indisponível. Tente novamente em breve.');
      }
    }

    // Check rate limit
    if (!this.checkRateLimit()) {
      logger.warn('Roblox API rate limit reached');
      throw new Error('Muitas requisições à API do Roblox. Aguarde um momento.');
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          Accept: 'application/json',
          ...options?.headers,
        },
      });

      if (!response.ok) {
        if (response.status === 429) {
          // Rate limited by Roblox
          this.onFailure();
          throw new Error('API do Roblox está limitando requisições. Tente novamente em breve.');
        }

        if (response.status === 404) {
          return null;
        }

        this.onFailure();
        throw new Error(`Roblox API error: ${response.status}`);
      }

      this.onSuccess();
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Roblox API')) {
        throw error;
      }
      this.onFailure();
      logger.error('Roblox API request failed', { url, error });
      throw new Error('Falha ao conectar com a API do Roblox.');
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.FAILURE_THRESHOLD) {
      this.circuitOpen = true;
      logger.error('Roblox API circuit breaker OPEN', { failureCount: this.failureCount });
    }
  }
}
