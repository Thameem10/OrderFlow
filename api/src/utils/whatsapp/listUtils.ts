/**
 * Safely limits the total number of rows across all sections to meet WhatsApp's limit.
 * @param sections The original sections array
 * @param maxTotalRows The maximum allowed rows (usually 10)
 * @returns A new sections array with total rows <= maxTotalRows
 */
export function limitListRows(sections: any[], maxTotalRows: number = 10) {
    let currentTotal = 0;
    const resultSections = [];

    for (const section of sections) {
        if (currentTotal >= maxTotalRows) break;

        const remainingRowsAllowed = maxTotalRows - currentTotal;
        const rowsToTake = section.rows.slice(0, remainingRowsAllowed);

        if (rowsToTake.length > 0) {
            resultSections.push({
                ...section,
                rows: rowsToTake
            });
            currentTotal += rowsToTake.length;
        }
    }

    return resultSections;
}

/**
 * Paginates a flat list of items and adds a "Next" row if necessary.
 * @param items All items to paginate
 * @param offset Current start index
 * @param limit Page size (default 9, leaving 1 for "Next")
 * @param idPrefix Prefix for the item IDs
 * @param nextAction Prefix for the "Next" row ID
 * @returns { rows: any[], hasMore: boolean }
 */
export function paginateRows(
    items: any[],
    offset: number = 0,
    limit: number = 9,
    idPrefix: string,
    nextAction: string
) {
    const pageItems = items.slice(offset, offset + limit);
    const hasMore = items.length > offset + limit;

    const rows = pageItems.map(item => ({
        id: `${idPrefix}${item.id}`,
        title: item.name,
        description: item.description || ''
    }));

    if (hasMore) {
        rows.push({
            id: `${nextAction}_${offset + limit}`,
            title: 'Next Page ➡️',
            description: 'Show more items'
        });
    }

    return { rows, hasMore };
}
