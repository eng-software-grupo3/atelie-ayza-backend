import { InternalServerErrorException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  dashboardStockThresholds,
  DASHBOARD_STOCK_THRESHOLD_ENV,
} from './dashboard.config.js';

describe('dashboardStockThresholds', () => {
  it('usa os limites padrão quando as variáveis não estão definidas', () => {
    expect(dashboardStockThresholds(() => undefined)).toEqual({
      tecidoMetros: 3,
      aderecoUnidades: 5,
    });
  });

  it('usa os limites configurados no ambiente', () => {
    const values: Record<string, string> = {
      [DASHBOARD_STOCK_THRESHOLD_ENV.tecidoMetros]: '2.5',
      [DASHBOARD_STOCK_THRESHOLD_ENV.aderecoUnidades]: '8',
    };

    expect(dashboardStockThresholds((key) => values[key])).toEqual({
      tecidoMetros: 2.5,
      aderecoUnidades: 8,
    });
  });

  it.each([
    [DASHBOARD_STOCK_THRESHOLD_ENV.tecidoMetros, 'abc'],
    [DASHBOARD_STOCK_THRESHOLD_ENV.tecidoMetros, '-1'],
    [DASHBOARD_STOCK_THRESHOLD_ENV.aderecoUnidades, 'Infinity'],
    [DASHBOARD_STOCK_THRESHOLD_ENV.aderecoUnidades, ''],
  ])('rejeita valor inválido em %s', (key, value) => {
    expect(() =>
      dashboardStockThresholds((name) => (name === key ? value : undefined)),
    ).toThrow(InternalServerErrorException);
  });
});
