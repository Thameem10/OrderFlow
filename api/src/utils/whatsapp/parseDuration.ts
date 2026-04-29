
export function parseDuration(duration: string | undefined, defaultMs: number): number {
    if (!duration) return defaultMs;
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) {
        const parsed = parseInt(duration, 10);
        return isNaN(parsed) ? defaultMs : parsed;
    }
    const value = parseInt(match[1], 10);
    const unit = match[2];
    switch (unit) {
        case 's': return value * 1000;
        case 'm': return value * 60 * 1000;
        case 'h': return value * 60 * 60 * 1000;
        case 'd': return value * 24 * 60 * 60 * 1000;
        default: return value;
    }
}