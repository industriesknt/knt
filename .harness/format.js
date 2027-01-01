export const AUD = new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
});
/** Money is stored and calculated in integer cents everywhere. */
export function money(cents) {
    if (cents === null || cents === undefined)
        return '—';
    return AUD.format(cents / 100);
}
export function moneyShort(cents) {
    if (cents === null || cents === undefined)
        return '—';
    const dollars = cents / 100;
    if (Math.abs(dollars) >= 1000) {
        return AUD.format(dollars).replace('.00', '');
    }
    return AUD.format(dollars);
}
const dateFmt = new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Australia/Brisbane',
});
const dayFmt = new Intl.DateTimeFormat('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Australia/Brisbane',
});
export function formatDate(iso) {
    if (!iso)
        return '—';
    const d = typeof iso === 'string' ? new Date(iso) : iso;
    if (Number.isNaN(d.getTime()))
        return '—';
    return dateFmt.format(d);
}
export function formatDay(iso) {
    if (!iso)
        return '—';
    const d = typeof iso === 'string' ? new Date(iso) : iso;
    if (Number.isNaN(d.getTime()))
        return '—';
    return dayFmt.format(d);
}
/**
 * Weeks run Monday to Sunday in Brisbane time.
 * Returns the Monday of the week containing the given date, as a YYYY-MM-DD string.
 */
export function mondayOf(date = new Date()) {
    const bris = new Date(date.toLocaleString('en-US', { timeZone: 'Australia/Brisbane' }));
    const day = bris.getDay(); // 0 = Sunday
    const diff = day === 0 ? -6 : 1 - day;
    bris.setDate(bris.getDate() + diff);
    return isoDate(bris);
}
export function isoDate(d) {
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, '0');
    const day = `${d.getDate()}`.padStart(2, '0');
    return `${y}-${m}-${day}`;
}
export function addDays(isoDay, days) {
    const [y, m, d] = isoDay.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return isoDate(dt);
}
export function weekRangeLabel(mondayIso) {
    const sunday = addDays(mondayIso, 6);
    const a = new Date(`${mondayIso}T00:00:00`);
    const b = new Date(`${sunday}T00:00:00`);
    const sameMonth = a.getMonth() === b.getMonth();
    const aStr = a.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
    const bStr = b.toLocaleDateString('en-AU', sameMonth ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });
    return `${aStr} – ${bStr} ${b.getFullYear()}`;
}
