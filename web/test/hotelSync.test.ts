// 宿泊とホテルへの連絡の連携ルールの確認： node --experimental-strip-types --test test/hotelSync.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accommodationsFromOrders, saveNightPatch } from '../src/lib/hotelSync.ts';
import type { AccommodationArrangement, VendorOrder } from '../../shared/types.ts';

const night = (n: number, hotel: string, status: AccommodationArrangement['status'] = 'pending'): AccommodationArrangement => ({
  night: n, hotel_name: hotel, area: '', rooms: '', meals: '朝食付', status,
});
const order = (company: string, status: VendorOrder['status']): VendorOrder => ({ id: company, company, status, note: '', updated_at: '' });

test('新しいホテルを入れると、ホテルへの連絡が未連絡で1件増える', () => {
  const p = saveNightPatch({}, night(1, 'A'));
  assert.equal(p.hotel_orders?.length, 1);
  assert.equal(p.hotel_orders?.[0].company, 'A');
  assert.equal(p.hotel_orders?.[0].status, 'not_contacted');
  assert.equal(p.hotel_orders?.[0].note, '1泊目');
});

test('同じホテルの2泊目なら、連絡は増えない', () => {
  const meta = { accommodations: [night(1, 'A')], hotel_orders: [order('A', 'waiting')] };
  const p = saveNightPatch(meta, night(2, 'A'));
  assert.equal(p.hotel_orders, undefined);
  assert.equal(p.accommodations?.length, 2);
});

test('確定済みのホテルに泊を足すと、その泊も予約済みになる', () => {
  const meta = { accommodations: [night(1, 'A', 'arranged')], hotel_orders: [order('A', 'confirmed')] };
  const p = saveNightPatch(meta, night(2, 'A'));
  assert.equal(p.accommodations?.find((a) => a.night === 2)?.status, 'arranged');
});

test('取消の泊では連絡を作らない', () => {
  const p = saveNightPatch({}, night(1, 'A', 'cancelled'));
  assert.equal(p.hotel_orders, undefined);
});

test('泊は泊順に並ぶ・同じ泊は置き換わる', () => {
  const p = saveNightPatch({ accommodations: [night(2, 'B'), night(1, 'A')], hotel_orders: [order('A', 'waiting'), order('B', 'waiting'), order('C', 'waiting')] }, night(1, 'C'));
  assert.deepEqual(p.accommodations?.map((a) => `${a.night}${a.hotel_name}`), ['1C', '2B']);
});

test('連絡を確定済みにすると、そのホテルの宿泊が予約済みになる', () => {
  const next = accommodationsFromOrders([night(1, 'A'), night(2, 'B')], [order('A', 'confirmed'), order('B', 'waiting')]);
  assert.deepEqual(next?.map((a) => a.status), ['arranged', 'pending']);
});

test('確定を外すと予約中に戻る／取消の泊は変えない／変化なしは null', () => {
  assert.equal(accommodationsFromOrders([night(1, 'A', 'arranged')], [order('A', 'waiting')])?.[0].status, 'pending');
  assert.equal(accommodationsFromOrders([night(1, 'A', 'cancelled')], [order('A', 'confirmed')]), null);
  assert.equal(accommodationsFromOrders([night(1, 'A', 'pending')], [order('A', 'waiting')]), null);
});
