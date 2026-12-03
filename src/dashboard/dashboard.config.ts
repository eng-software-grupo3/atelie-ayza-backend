import { InternalServerErrorException } from '@nestjs/common';

export const DASHBOARD_STOCK_THRESHOLD_ENV = {
  tecidoMetros: 'DASHBOARD_ESTOQUE_BAIXO_TECIDO_M',
  aderecoUnidades: 'DASHBOARD_ESTOQUE_BAIXO_ADERECO_UNIDADES',
} as const;

export type DashboardStockThresholds = {
  tecidoMetros: number;
  aderecoUnidades: number;
};

type ConfigReader = (key: string) => string | undefined;

function readThreshold(
  readConfig: ConfigReader,
  key: string,
  defaultValue: number,
): number {
  const value = readConfig(key);
  if (value === undefined) return defaultValue;

  const threshold = Number(value);
  if (!value.trim() || !Number.isFinite(threshold) || threshold < 0) {
    throw new InternalServerErrorException(`${key} inválido`);
  }
  return threshold;
}

export function dashboardStockThresholds(
  readConfig: ConfigReader,
): DashboardStockThresholds {
  return {
    tecidoMetros: readThreshold(
      readConfig,
      DASHBOARD_STOCK_THRESHOLD_ENV.tecidoMetros,
      3,
    ),
    aderecoUnidades: readThreshold(
      readConfig,
      DASHBOARD_STOCK_THRESHOLD_ENV.aderecoUnidades,
      5,
    ),
  };
}
