import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { GeocodeSuggestion } from './geocoding.types.js';

interface NominatimResult {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    country?: string;
  };
  type?: string;
  addresstype?: string;
}

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly cache = new Map<
    string,
    { expiresAt: number; suggestions: GeocodeSuggestion[] }
  >();
  private requestQueue: Promise<void> = Promise.resolve();
  private lastRequestAt = 0;

  constructor(private readonly configService: ConfigService) {}

  async search(query: string): Promise<GeocodeSuggestion[]> {
    const normalizedQuery = query.trim();
    const cacheKey = normalizedQuery.toLowerCase();
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.suggestions;
    }
    if (cached) {
      this.cache.delete(cacheKey);
    }

    try {
      const nextRequest = this.requestQueue.then(() =>
        this.fetchSuggestions(normalizedQuery),
      );
      this.requestQueue = nextRequest.then(
        () => undefined,
        () => undefined,
      );
      const suggestions = await nextRequest;
      this.cache.set(cacheKey, {
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        suggestions,
      });
      return suggestions;
    } catch (error) {
      this.logger.error(
        'Nominatim geocoding request failed',
        error instanceof Error ? error.message : 'Unknown error',
      );
      return [];
    }
  }

  private async fetchSuggestions(query: string): Promise<GeocodeSuggestion[]> {
    await this.waitForRateLimit();

    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '5');

    const applicationName =
      this.configService.get<string>('NOMINATIM_USER_AGENT') ??
      'Trueshipmentlogistics';
    const contactEmail =
      this.configService.get<string>('NOMINATIM_CONTACT_EMAIL') ??
      this.configService.get<string>('COMPANY_EMAIL') ??
      this.configService.get<string>('MAIL_FROM');
    const userAgent = contactEmail
      ? `${applicationName}/1.0 (${contactEmail})`
      : `${applicationName}/1.0`;

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent,
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Nominatim returned HTTP ${response.status}`);
    }

    const results: unknown = await response.json();
    if (!Array.isArray(results)) {
      throw new Error('Nominatim returned an invalid response');
    }

    return (results as NominatimResult[])
      .map((result) => {
        const lat = Number(result.lat);
        const lng = Number(result.lon);
        if (
          !result.display_name ||
          !Number.isFinite(lat) ||
          lat < -90 ||
          lat > 90 ||
          !Number.isFinite(lng) ||
          lng < -180 ||
          lng > 180
        ) {
          return null;
        }

        return {
          label: result.display_name,
          lat,
          lng,
          country: result.address?.country ?? '',
        };
      })
      .filter((suggestion): suggestion is GeocodeSuggestion =>
        Boolean(suggestion),
      )
      .slice(0, 5);
  }

  private async waitForRateLimit(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < 1000) {
      await new Promise((resolve) => setTimeout(resolve, 1000 - elapsed));
    }
    this.lastRequestAt = Date.now();
  }
}
