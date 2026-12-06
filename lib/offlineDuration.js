// Elapsed offline time always comes from the last message, never a saved duration.
function offlineDurationHours(unit, now = Date.now()) {
    if (unit.noData || String(unit.status).toLowerCase() === 'no data') return null;
    if (unit.isOffline === false || (unit.isOffline == null && String(unit.status).toLowerCase() === 'online')) return 0;
    if (unit.isOffline !== true && String(unit.status).toLowerCase() !== 'offline') return null;
    const value = unit.lastMessageAt ?? unit.lastMessageTime;
    // ISO timestamps carry an explicit timezone and avoid ambiguous day/month display dates.
    const last = typeof value === 'number' ? (value < 10000000000 ? value * 1000 : value)
        : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? Date.parse(value) : NaN;
    if (!Number.isFinite(last) || last > now) return null;
    return (now - last) / 3600000;
}

function formatOfflineDuration(unit, now = Date.now()) {
    const hours = offlineDurationHours(unit, now);
    if (hours == null) return '—';
    if (hours === 0) return '0 hours';
    const minutes = Math.floor(hours * 60);
    if (minutes < 1) return 'Less than a minute';
    return [[Math.floor(minutes / 1440), 'day'], [Math.floor(minutes % 1440 / 60), 'hour'], [minutes % 60, 'minute']]
        .filter(([value]) => value > 0).map(([value, label]) => `${value} ${label}${value === 1 ? '' : 's'}`).join(' ');
}

/** @template T @param {T} unit @param {number} [now] @returns {T & {offlineDurationHours: number | undefined, offlineDays: number | undefined}} */
function withOfflineDuration(unit, now = Date.now()) {
    const hours = offlineDurationHours(unit, now);
    return { ...unit, offlineDurationHours: hours ?? undefined, offlineDays: hours == null ? undefined : Math.floor(hours / 24) };
}

module.exports = { offlineDurationHours, formatOfflineDuration, withOfflineDuration };
