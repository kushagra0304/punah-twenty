import { Injectable, Logger } from '@nestjs/common';

import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

export type PunahResolvedHost =
  | {
      ok: true;
      partnerId: string;
      partnerName: string;
      partnerKind: 'direct' | 'reseller';
      appPortalOrigin: string;
      appsHomeUrl: string;
    }
  | { ok: false; error?: string };

export type PunahSsoSession = {
  typ: 'app';
  appKey: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  partnerId: string;
  partnerName: string;
  appsHomeUrl: string;
  credentialVersion: number;
  iat: number;
  exp: number;
};

export type PunahExchangeResult =
  | {
      ok: true;
      session: PunahSsoSession;
      returnTo: string;
      appsHomeUrl: string;
      partnerName: string;
    }
  | { ok: false; error: string };

export type PunahEntitlementResult =
  | {
      entitled: true;
      userId: string;
      partnerId: string;
      partnerName: string;
      appsHomeUrl: string;
      credentialVersion: number;
    }
  | { entitled: false; reason: string };

type RequestLike = {
  headers?: Record<string, string | string[] | undefined>;
};

@Injectable()
export class PunahPlatformClientService {
  private readonly logger = new Logger(PunahPlatformClientService.name);

  constructor(
    private readonly twentyConfigService: TwentyConfigService,
    @InjectCacheStorage(CacheStorageNamespace.EngineCoreEntity)
    private readonly cacheStorage: CacheStorageService,
  ) {}

  isSharedHostMode(): boolean {
    return this.twentyConfigService.get('PUNAH_SHARED_HOST_MODE') === true;
  }

  private getInternalOrigin(): string {
    return (
      this.twentyConfigService.get('PUNAH_PLATFORM_INTERNAL_ORIGIN') ?? ''
    )
      .trim()
      .replace(/\/+$/, '');
  }

  private getInternalApiKey(): string {
    return (
      this.twentyConfigService.get('PUNAH_INTERNAL_API_KEY') ?? ''
    ).trim();
  }

  private getEntitlementCacheTtlMs(): number {
    const seconds =
      this.twentyConfigService.get('PUNAH_ENTITLEMENT_CACHE_TTL_SECONDS') ?? 45;

    return Math.max(5, Math.min(seconds, 60)) * 1000;
  }

  normalizeHost(rawHost: string | string[] | null | undefined): string {
    if (!rawHost) {
      return '';
    }
    const raw = Array.isArray(rawHost) ? (rawHost[0] ?? '') : rawHost;
    const first = raw.split(',')[0] ?? '';
    const trimmed = first.trim().toLowerCase().replace(/\.+$/, '');
    const colonIdx = trimmed.lastIndexOf(':');

    if (colonIdx > -1 && !trimmed.endsWith(']')) {
      return trimmed.slice(0, colonIdx);
    }

    return trimmed;
  }

  extractRequestHost(req?: RequestLike): string {
    if (!req?.headers) {
      return '';
    }

    return this.normalizeHost(
      req.headers['x-forwarded-host'] ?? req.headers['host'],
    );
  }

  extractHostFromOriginOrRequest(origin?: string, req?: RequestLike): string {
    const headerHost = this.extractRequestHost(req);

    if (headerHost) {
      return headerHost;
    }

    if (!origin) {
      return '';
    }

    try {
      return this.normalizeHost(new URL(origin).host);
    } catch {
      return this.normalizeHost(origin);
    }
  }

  private async postInternal<T>(
    pathname: string,
    payload: Record<string, unknown>,
    timeoutMs = 5000,
  ): Promise<{ ok: boolean; status: number; data: T | null }> {
    const origin = this.getInternalOrigin();
    const apiKey = this.getInternalApiKey();

    if (!origin || !apiKey) {
      this.logger.error(
        'PUNAH_PLATFORM_INTERNAL_ORIGIN or PUNAH_INTERNAL_API_KEY is not configured',
      );

      return { ok: false, status: 500, data: null };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${origin}${pathname}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-punah-internal-key': apiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as T | null;

      return { ok: response.ok, status: response.status, data };
    } catch (error) {
      this.logger.warn(
        `Punah internal request ${pathname} failed: ${error instanceof Error ? error.message : String(error)}`,
      );

      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async resolveHost(requestHost: string): Promise<PunahResolvedHost> {
    const cleanHost = this.normalizeHost(requestHost);

    if (!cleanHost) {
      return { ok: false, error: 'Missing host' };
    }

    const cacheKey = `punah:host:${cleanHost}`;
    const cached = await this.cacheStorage.get<PunahResolvedHost>(cacheKey);

    if (cached) {
      return cached;
    }

    const res = await this.postInternal<PunahResolvedHost>(
      '/api/internal/hosts/resolve',
      {
        host: cleanHost,
        appKey: 'crm',
      },
    );

    if (res.ok && res.data?.ok) {
      await this.cacheStorage.set(cacheKey, res.data, 60_000);

      return res.data;
    }

    const negative: PunahResolvedHost = {
      ok: false,
      error: res.data && 'error' in res.data ? res.data.error : 'Host not found',
    };

    // Only short-cache explicit HTTP 404/403 answers, never transient network errors.
    if (res.status === 404 || res.status === 403) {
      await this.cacheStorage.set(cacheKey, negative, 5_000);
    }

    return negative;
  }

  async exchangeCode(
    code: string,
    requestHost: string,
  ): Promise<PunahExchangeResult> {
    const cleanHost = this.normalizeHost(requestHost);

    if (!code || !cleanHost) {
      return { ok: false, error: 'Missing SSO code or host' };
    }

    const res = await this.postInternal<
      | {
          session: PunahSsoSession;
          returnTo?: string;
          appsHomeUrl: string;
          partnerName: string;
        }
      | { error?: string }
    >('/api/internal/sso/exchange', {
      code,
      appKey: 'crm',
      requestHost: cleanHost,
    });

    if (res.ok && res.data && 'session' in res.data && res.data.session) {
      return {
        ok: true,
        session: res.data.session,
        returnTo: res.data.returnTo ?? '/',
        appsHomeUrl: res.data.appsHomeUrl,
        partnerName: res.data.partnerName,
      };
    }

    const errorMessage =
      res.data && 'error' in res.data && res.data.error
        ? res.data.error
        : 'SSO code exchange failed';

    return { ok: false, error: errorMessage };
  }

  async verifyEntitlement(params: {
    userId: string;
    credentialVersion?: number | null;
    requestHost: string;
    mode: 'user' | 'workspace_owner';
  }): Promise<PunahEntitlementResult> {
    const cleanHost = this.normalizeHost(params.requestHost);

    if (!params.userId || !cleanHost) {
      return { entitled: false, reason: 'invalid_parameters' };
    }

    const versionKey =
      params.mode === 'user' ? String(params.credentialVersion ?? 0) : 'owner';
    const cacheKey = `punah:entitlement:${params.mode}:${params.userId}:${versionKey}:${cleanHost}`;

    const cached =
      await this.cacheStorage.get<PunahEntitlementResult>(cacheKey);

    if (cached) {
      return cached;
    }

    const body: Record<string, unknown> = {
      appKey: 'crm',
      userId: params.userId,
      requestHost: cleanHost,
      mode: params.mode,
    };

    if (params.mode === 'user' && typeof params.credentialVersion === 'number') {
      body.credentialVersion = params.credentialVersion;
    }

    const res = await this.postInternal<PunahEntitlementResult>(
      '/api/internal/entitlements/verify',
      body,
    );

    if (res.ok && res.data) {
      if (res.data.entitled) {
        await this.cacheStorage.set(
          cacheKey,
          res.data,
          this.getEntitlementCacheTtlMs(),
        );
      } else {
        await this.cacheStorage.set(cacheKey, res.data, 5_000);
      }

      return res.data;
    }

    return { entitled: false, reason: 'platform_unreachable' };
  }
}
