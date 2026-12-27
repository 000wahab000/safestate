import { describe, expect, it } from 'vitest';
import { OLA_MODELS, OLA_S1_BLUEPRINT, OLA_SERVICE_FAULTS } from '../src/scene/olaModels.js';

describe('Ola EV catalog, blueprint, and service faults', () => {
  it('captures official S1 platform blueprint dimensions', () => {
    expect(OLA_S1_BLUEPRINT.lengthMm).toBe(1899);
    expect(OLA_S1_BLUEPRINT.wheelbaseMm).toBe(1359);
    expect(OLA_S1_BLUEPRINT.groundClearanceMm).toBe(160);
    expect(OLA_S1_BLUEPRINT.seatHeightMm).toBe(791);
  });

  it('distinguishes active models from discontinued or shelved models', () => {
    const onSale = OLA_MODELS.filter((m) => m.status === 'On Sale');
    const retired = OLA_MODELS.filter((m) => m.status !== 'On Sale');
    expect(onSale.length).toBeGreaterThanOrEqual(5);
    expect(retired.length).toBeGreaterThanOrEqual(2);
    expect(OLA_MODELS.some((m) => m.id === 's1-pro-gen3')).toBe(true);
    expect(OLA_MODELS.some((m) => m.id === 'gig-series' && m.status.includes('Discontinued'))).toBe(true);
  });

  it('maps each non-overheating fault to a valid 3D object key and SafeState mitigation', () => {
    const validKeys = new Set([
      'switch',
      'charger_connector',
      'battery_connector',
      'lock',
      'known_source',
      'work_point',
    ]);
    expect(OLA_SERVICE_FAULTS.length).toBeGreaterThanOrEqual(5);
    for (const fault of OLA_SERVICE_FAULTS) {
      expect(validKeys.has(fault.componentKey)).toBe(true);
      expect(fault.symptom.length).toBeGreaterThan(10);
      expect(fault.safestateMitigation.length).toBeGreaterThan(10);
    }
  });
});
