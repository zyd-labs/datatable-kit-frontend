import { describe, expect, it } from 'vitest';
import type { DataTableFilter } from '../../types/datatable';
import {
    buildContextInvalidationPatch,
    hasContextFiltersChanged,
    mergeRequestFilters,
    mergeUserFacingFilters,
} from '../controlledFilters';
import { cleanFilters, countActiveFilterConstraints } from '../filterPayload';
import { createRequestTracker } from '../requestTracker';

const equalsFilter = (value: unknown): DataTableFilter => ({
    operator: 'and',
    constraints: [{ matchMode: 'equals', value }],
});

const emptyFilter = (): DataTableFilter => ({
    operator: 'and',
    constraints: [{ matchMode: 'equals', value: null }],
});

describe('mergeRequestFilters precedence', () => {
    it('applies columnFilters → extraFilters → contextFilters (last wins)', () => {
        const columnFilters = {
            status: equalsFilter('column'),
            name: equalsFilter('ali'),
        };
        const extraFilters = {
            status: equalsFilter('extra'),
            archived: equalsFilter(false),
        };
        const contextFilters = {
            status: equalsFilter('context'),
            tenant_id: equalsFilter(42),
        };

        const merged = mergeRequestFilters(columnFilters, extraFilters, contextFilters);

        expect(merged.status).toEqual(contextFilters.status);
        expect(merged.name).toEqual(columnFilters.name);
        expect(merged.archived).toEqual(extraFilters.archived);
        expect(merged.tenant_id).toEqual(contextFilters.tenant_id);
    });

    it('keeps two-argument callers working without contextFilters', () => {
        const columnFilters = { name: equalsFilter('ali') };
        const extraFilters = { tenant_id: equalsFilter(1) };

        expect(mergeRequestFilters(columnFilters, extraFilters)).toEqual({
            name: columnFilters.name,
            tenant_id: extraFilters.tenant_id,
        });
        expect(mergeRequestFilters(columnFilters, extraFilters)).toEqual(
            mergeRequestFilters(columnFilters, extraFilters, {}),
        );
    });
});

describe('list/export request parity', () => {
    it('builds the same cleaned filter payload for list and export paths', () => {
        const columnFilters = {
            name: equalsFilter('ali'),
            empty: emptyFilter(),
        };
        const extraFilters = {
            source: equalsFilter('api'),
        };
        const contextFilters = {
            tenant_id: equalsFilter(7),
            name: equalsFilter('scoped'),
        };

        const listFilters = mergeRequestFilters(
            cleanFilters(columnFilters),
            cleanFilters(extraFilters),
            cleanFilters(contextFilters),
        );
        const exportFilters = mergeRequestFilters(
            cleanFilters(columnFilters),
            cleanFilters(extraFilters),
            cleanFilters(contextFilters),
        );

        expect(listFilters).toEqual(exportFilters);
        expect(listFilters).toEqual({
            name: equalsFilter('scoped'),
            source: equalsFilter('api'),
            tenant_id: equalsFilter(7),
        });
        expect(listFilters).not.toHaveProperty('empty');
    });
});

describe('context exclusion from user filter UI', () => {
    it('omits contextFilters from chips/counts while keeping them in requests', () => {
        const columnFilters = {
            name: equalsFilter('ali'),
        };
        const extraFilters = {
            source: equalsFilter('api'),
        };
        const contextFilters = {
            tenant_id: equalsFilter(99),
            name: equalsFilter('forced'),
        };

        const visible = mergeUserFacingFilters(columnFilters, extraFilters);
        const request = mergeRequestFilters(columnFilters, extraFilters, contextFilters);

        expect(visible).toEqual({
            name: equalsFilter('ali'),
            source: equalsFilter('api'),
        });
        expect(visible).not.toHaveProperty('tenant_id');
        expect(countActiveFilterConstraints(visible)).toBe(2);

        expect(request.tenant_id).toEqual(contextFilters.tenant_id);
        expect(request.name).toEqual(contextFilters.name);
        expect(countActiveFilterConstraints(request)).toBe(3);
    });
});

describe('clear-all and individual constraint removal', () => {
    it('keeps contextFilters after clear-all resets column filters', () => {
        const contextFilters = {
            tenant_id: equalsFilter(5),
        };
        const extraFilters = {
            channel: equalsFilter('web'),
        };

        // clearFilters restores blanks / defaults for columns, then re-syncs props.
        const clearedColumnFilters = {
            status: emptyFilter(),
            name: emptyFilter(),
        };

        const afterClearRequest = mergeRequestFilters(
            cleanFilters(clearedColumnFilters),
            cleanFilters(extraFilters),
            cleanFilters(contextFilters),
        );

        expect(afterClearRequest).toEqual({
            channel: equalsFilter('web'),
            tenant_id: equalsFilter(5),
        });
    });

    it('lets users clear overlapping column filters while context still wins on request', () => {
        const contextFilters = {
            status: equalsFilter('mandatory'),
        };

        // User removes their status chip / constraint → blank column filter.
        const columnFiltersAfterRemoval = {
            status: emptyFilter(),
            name: equalsFilter('ali'),
        };

        const visible = mergeUserFacingFilters(columnFiltersAfterRemoval, {});
        const request = mergeRequestFilters(
            cleanFilters(columnFiltersAfterRemoval),
            {},
            cleanFilters(contextFilters),
        );

        expect(countActiveFilterConstraints(visible)).toBe(1);
        expect(request.status).toEqual(contextFilters.status);
        expect(request.name).toEqual(equalsFilter('ali'));
    });

    it('ignores removal attempts for context-only keys that are not in user filter state', () => {
        const filters: Record<string, DataTableFilter> = {
            name: equalsFilter('ali'),
        };
        const contextFiltersState = {
            tenant_id: equalsFilter(3),
        };
        const field = 'tenant_id';

        const shouldIgnoreRemoval = Boolean(
            contextFiltersState[field]
            && !Object.prototype.hasOwnProperty.call(filters, field),
        );

        expect(shouldIgnoreRemoval).toBe(true);

        const request = mergeRequestFilters(
            cleanFilters(filters),
            {},
            cleanFilters(contextFiltersState),
        );
        expect(request.tenant_id).toEqual(contextFiltersState.tenant_id);
    });
});

describe('reactive context changes', () => {
    it('detects context changes independently of other external filters', () => {
        const previous = { tenant_id: equalsFilter(1) };
        const next = { tenant_id: equalsFilter(2) };

        expect(hasContextFiltersChanged(previous, next)).toBe(true);
        expect(hasContextFiltersChanged(previous, previous)).toBe(false);
        expect(hasContextFiltersChanged(undefined, {})).toBe(false);
        expect(hasContextFiltersChanged({}, { tenant_id: equalsFilter(1) })).toBe(true);
    });

    it('resets visible rows when context invalidates', () => {
        expect(buildContextInvalidationPatch()).toEqual({
            data: [],
            total: 0,
        });
    });

    it('changes request identity when context changes so pagination reset can refetch', () => {
        const base = {
            first: 25,
            rows: 25,
            filters: mergeRequestFilters(
                cleanFilters({ name: equalsFilter('ali') }),
                {},
                cleanFilters({ tenant_id: equalsFilter(1) }),
            ),
        };
        const afterContextChange = {
            first: 0,
            rows: 25,
            filters: mergeRequestFilters(
                cleanFilters({ name: equalsFilter('ali') }),
                {},
                cleanFilters({ tenant_id: equalsFilter(2) }),
            ),
        };

        expect(JSON.stringify(base)).not.toEqual(JSON.stringify(afterContextChange));
        expect(afterContextChange.first).toBe(0);
        expect(afterContextChange.filters.tenant_id).toEqual(equalsFilter(2));
    });
});

describe('stale list/export responses on context change', () => {
    it('invalidates in-flight list and export tickets when context request keys change', () => {
        const loadRequests = createRequestTracker();
        const exportRequests = createRequestTracker();

        const previousKey = JSON.stringify({
            filters: mergeRequestFilters({}, {}, { tenant_id: equalsFilter(1) }),
        });
        const nextKey = JSON.stringify({
            filters: mergeRequestFilters({}, {}, { tenant_id: equalsFilter(2) }),
        });

        const staleList = loadRequests.begin(previousKey, { allowed: true });
        const staleExport = exportRequests.begin('export', { allowed: true });
        expect(staleList?.isCurrent()).toBe(true);
        expect(staleExport?.isCurrent()).toBe(true);

        // Context change cancels both tracks before the next fetch/export begins.
        loadRequests.cancel();
        exportRequests.cancel();
        expect(staleList?.isCurrent()).toBe(false);
        expect(staleExport?.isCurrent()).toBe(false);
        expect(staleList?.signal.aborted).toBe(true);
        expect(staleExport?.signal.aborted).toBe(true);

        const nextList = loadRequests.begin(nextKey, { allowed: true });
        expect(nextList?.isCurrent()).toBe(true);
        expect(previousKey).not.toEqual(nextKey);
    });

    it('drops superseded list responses when a newer context request starts', () => {
        const loadRequests = createRequestTracker();
        const first = loadRequests.begin(
            JSON.stringify({ filters: { tenant_id: equalsFilter(1) } }),
            { allowed: true },
        );
        const second = loadRequests.begin(
            JSON.stringify({ filters: { tenant_id: equalsFilter(2) } }),
            { allowed: true },
        );

        expect(first?.isCurrent()).toBe(false);
        expect(second?.isCurrent()).toBe(true);
    });
});

describe('existing consumers without contextFilters', () => {
    it('preserves column + extra merge semantics when context is omitted', () => {
        const columnFilters = {
            status: equalsFilter('open'),
            owner: equalsFilter('me'),
        };
        const extraFilters = {
            status: equalsFilter('backend'),
            workspace: equalsFilter('acme'),
        };

        const merged = mergeRequestFilters(columnFilters, extraFilters);
        expect(merged.status).toEqual(extraFilters.status);
        expect(merged.owner).toEqual(columnFilters.owner);
        expect(merged.workspace).toEqual(extraFilters.workspace);

        const visible = mergeUserFacingFilters(columnFilters, extraFilters);
        expect(visible).toEqual(merged);
        expect(countActiveFilterConstraints(visible)).toBe(3);
    });
});
