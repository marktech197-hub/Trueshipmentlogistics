import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return `
      <h1 style="text-align: center; margin-top: 20%;">
        <span style="color: #4CAF50;">Hello</span>
        <span style="color: #2196F3;">World</span>
      </h1>
    `;
  }
}
