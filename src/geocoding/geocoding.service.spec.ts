import { ConfigService } from '@nestjs/config';
import { GeocodingService } from './geocoding.service.js';

describe('GeocodingService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps successful Nominatim results to public suggestions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            display_name: 'Accra, Ghana',
            lat: '5.5600141',
            lon: '-0.2057437',
            addresstype: 'administrative',
            address: { country: 'Ghana' },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const config = new ConfigService({
      NOMINATIM_USER_AGENT: 'Trueshipmentlogistics',
      NOMINATIM_CONTACT_EMAIL: 'admin@trueshipmentlogistics.com',
    });
    const service = new GeocodingService(config);

    await expect(service.search('Accra')).resolves.toEqual([
      {
        label: 'Accra, Ghana',
        lat: 5.5600141,
        lng: -0.2057437,
        country: 'Ghana',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent':
            'Trueshipmentlogistics/1.0 (admin@trueshipmentlogistics.com)',
        }),
      }),
    );
  });

  it('returns an empty list when Nominatim fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 503 })),
    );
    const service = new GeocodingService(new ConfigService({}));

    await expect(service.search('Unavailable')).resolves.toEqual([]);
  });

  it('caches repeated searches for 24 hours', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            display_name: 'Ghana',
            lat: '7.9897371',
            lon: '-1.020035',
            addresstype: 'country',
            address: { country: 'Ghana' },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const service = new GeocodingService(new ConfigService({}));

    await service.search('Ghana');
    await service.search('ghana');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
