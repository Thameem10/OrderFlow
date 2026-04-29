import { UOMType } from '@prisma/client';

const UOM_TYPE_MAP: Record<string, string> = {
    'ONE_X_ONE': '1x1',
    'ONE_X_FIVE': '1x5',
    'ONE_X_TEN': '1x10',
    'ONE_X_TWELVE': '1x12',
    'ONE_X_TWENTY': '1x20',
    'ONE_X_TWENTY_FOUR': '1x24',
    'ONE_X_THIRTY': '1x30',
    'ONE_X_FIFTY': '1x50',
};

export const UOM_MULTIPLIERS: Record<string, number> = {
    '1x1': 1,
    '1x5': 5,
    '1x10': 10,
    '1x12': 12,
    '1x20': 20,
    '1x24': 24,
    '1x30': 30,
    '1x50': 50,
    'ONE_X_ONE': 1,
    'ONE_X_FIVE': 5,
    'ONE_X_TEN': 10,
    'ONE_X_TWELVE': 12,
    'ONE_X_TWENTY': 20,
    'ONE_X_TWENTY_FOUR': 24,
    'ONE_X_THIRTY': 30,
    'ONE_X_FIFTY': 50,
};

const REVERSE_UOM_TYPE_MAP = Object.fromEntries(
    Object.entries(UOM_TYPE_MAP).map(([k, v]) => [v, k])
);

export const formatUOMType = (type: any): string => {
    const key = String(type);
    return UOM_TYPE_MAP[key] || key;
};

export const parseUOMType = (displayValue: string): UOMType => {
    return (REVERSE_UOM_TYPE_MAP[displayValue] as UOMType) || displayValue as UOMType;
};
