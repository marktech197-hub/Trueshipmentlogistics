import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QuoteStatus, ServiceType } from '../common/enums.js';
import { Quote } from './entities/quote.entity.js';
import { QuotesService } from './quotes.service.js';

describe('QuotesService', () => {
  let service: QuotesService;
  let quotesRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
    findOneBy: ReturnType<typeof vi.fn>;
  };
  let queryBuilder: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    queryBuilder = {
      andWhere: vi.fn(),
      orderBy: vi.fn(),
      addOrderBy: vi.fn(),
      skip: vi.fn(),
      take: vi.fn(),
      getManyAndCount: vi.fn().mockResolvedValue([[{ id: 1 }], 1]),
    };
    for (const method of [
      'andWhere',
      'orderBy',
      'addOrderBy',
      'skip',
      'take',
    ] as const) {
      queryBuilder[method].mockReturnValue(queryBuilder);
    }

    quotesRepository = {
      create: vi.fn((value: object) => value),
      save: vi.fn(async (value: object) => ({ ...value, id: 1 })),
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
      findOneBy: vi.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotesService,
        { provide: getRepositoryToken(Quote), useValue: quotesRepository },
      ],
    }).compile();

    service = module.get(QuotesService);
  });

  it('stores a public request as new and does not return its internal ID', async () => {
    const result = await service.create({
      name: 'Sender',
      email: 'sender@example.com',
      phone: '+12025550100',
      serviceType: ServiceType.ROAD,
      message: 'Please provide a delivery quote.',
    });

    expect(quotesRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: QuoteStatus.NEW }),
    );
    expect(result).toEqual({ message: 'Quote submitted successfully' });
  });

  it('returns paginated quote results and applies the optional status filter', async () => {
    const result = await service.findAll({
      page: 2,
      limit: 10,
      status: QuoteStatus.CONTACTED,
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'quote.status = :status',
      { status: QuoteStatus.CONTACTED },
    );
    expect(queryBuilder.skip).toHaveBeenCalledWith(10);
    expect(queryBuilder.take).toHaveBeenCalledWith(10);
    expect(result).toEqual({
      data: [{ id: 1 }],
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    });
  });

  it('updates status and reports missing quotes', async () => {
    const quote = { id: 3, status: QuoteStatus.NEW };
    quotesRepository.findOneBy.mockResolvedValue(quote);

    await service.updateStatus(3, { status: QuoteStatus.CLOSED });
    expect(quotesRepository.save).toHaveBeenCalledWith({
      id: 3,
      status: QuoteStatus.CLOSED,
    });

    quotesRepository.findOneBy.mockResolvedValue(null);
    await expect(
      service.updateStatus(4, { status: QuoteStatus.CLOSED }),
    ).rejects.toThrow(NotFoundException);
  });
});
