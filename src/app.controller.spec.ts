import { describe, expect, it } from 'vitest';

import { AppController } from './app.controller.js';

describe('AppController', () => {
  it('returns the technical API status payload', () => {
    const controller = new AppController();

    expect(controller.getStatus()).toEqual({
      service: 'ponte-payments-api',
      status: 'ok',
    });
  });
});
