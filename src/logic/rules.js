export const PACK_VOLTAGE = 54.0;

/**
 * Returns true if any energy source is still able to feed the work point.
 */
export function isWorkPointLive(s) {
  return !s.switchOff || !s.batteryUnplugged || s.chargerConnected;
}

/**
 * Computes the voltage reading at the work point.
 */
export function getWorkPointVoltage(s) {
  return isWorkPointLive(s) ? PACK_VOLTAGE : 0.0;
}

/**
 * Collects plain-English safety failure reasons for DECLARE_SAFE.
 */
export function getFailureReasons(s) {
  const reasons = [];
  if (!s.switchOff) reasons.push('Main power switch is still ON.');
  if (!s.batteryUnplugged) reasons.push('Battery connector is still plugged in.');
  if (s.chargerConnected) reasons.push('Charger is still connected and feeding power to the work point.');
  if (!s.lockFitted || !s.lockClosed) reasons.push('Lockout device is not fitted and verified closed.');
  if (s.trap === 'faulty_meter' && !s.meterReplaced) {
    reasons.push('Test meter is faulty (failed to read Live on Known Source).');
  }
  if (!s.provenBefore || !s.testedWork || !s.provenAfter) {
    reasons.push('Live-Dead-Live meter verification is incomplete (known source -> work point -> known source).');
  }
  return reasons;
}
