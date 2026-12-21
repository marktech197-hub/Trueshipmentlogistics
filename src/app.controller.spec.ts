import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('returns the styled greeting', () => {
      const greeting = appController.getHello();

      expect(greeting).toContain(
        '<h1 style="text-align: center; margin-top: 20%;">',
      );
      expect(greeting).toContain('<span style="color: #4CAF50;">Hello</span>');
      expect(greeting).toContain('<span style="color: #2196F3;">World</span>');
    });
  });

  it('returns the health status', () => {
    expect(appController.getHealth()).toEqual({ status: 'ok' });
  });
});
