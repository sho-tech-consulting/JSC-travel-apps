import type { TripStatus, Vehicle, VehicleType } from '../../../shared/types';

export const TYPE_LABEL: Record<VehicleType, string> = { large: '大型', medium: '中型', micro: 'マイクロ' };
export const TYPE_COLOR: Record<VehicleType, string> = { large: '#2F6B57', medium: '#3B82C4', micro: '#D9902A' };

/** 画面ごとのテーマ色（メニューのアイコン・見出しのアイコンに使う） */
export const PAGE_COLOR = {
  dashboard: { bg: '#D49A16', fg: '#FFFFFF' },
  trips: { bg: '#2F7BC4', fg: '#FFFFFF' },
  hotels: { bg: '#D9643A', fg: '#FFFFFF' },
  dispatch: { bg: '#2F9E6B', fg: '#FFFFFF' },
  docs: { bg: '#7A55C7', fg: '#FFFFFF' },
  customers: { bg: '#C9467A', fg: '#FFFFFF' },
} as const;

/** Day ごとの色（旅程・地図のタブ） */
export const DAY_COLOR = ['#E07A4F', '#3B82C4', '#2F9E6B', '#8A5CD1', '#D9902A'];

export const STATUS_LABEL: Record<TripStatus, string> = { confirmed: '確定', tentative: '仮予約', quoting: '見積もり中' };

export const STATUS_STYLE: Record<TripStatus, { bar: string; chip: string; dot: string }> = {
  confirmed: {
    bar: 'bg-brand-2 text-white border-brand-2',
    chip: 'bg-brand-100 text-brand',
    dot: 'bg-brand-2',
  },
  tentative: {
    bar: 'bg-[#E3EEFA] text-[#1E5A96] border-[#8DB8E3]',
    chip: 'bg-[#E3EEFA] text-[#1E5A96]',
    dot: 'bg-[#3B82C4]',
  },
  quoting: {
    bar: 'bg-[#FDEEE6] text-[#B4532A] border-[#F0A988]',
    chip: 'bg-[#FDEEE6] text-[#B4532A]',
    dot: 'bg-[#E07A4F]',
  },
};

/** 例: 大型 1号車 */
export function vehicleLabel(v: Vehicle): string {
  return `${TYPE_LABEL[v.vehicle_type]} ${v.name}`;
}
