import { describe, expect, it } from 'vitest';
import type { ColumnDef, DataTableFilter } from '../../types/datatable';
import { isFilterableColumn, resolveFilterKey } from '../columnFilters';
import { mergeRequestFilters } from '../controlledFilters';
import {
    areMandatoryContextFiltersValid,
    buildContextInvalidationPatch,
    collectContextFilterKeys,
    disableContextFilterControls,
    mergeUserFacingFilters,
    omitContextFilterKeys,
    resolveScopedRequestFilters,
    serializeContextFilters,
    snapshotContextFilters,
} from '../contextFilters';
import { countActiveFilterConstraints } from '../filterPayload';
import { createRequestTracker } from '../requestTracker';

const equalsFilter = (value: unknown): DataTableFilter => ({
    operator: 'and',
    constraints: [{ matchMode: 'equals', value }],
});

const emptyFilter = (): DataTableFilter => ({
    operator: 'and',
    constraints: [{ matchMode: 'equals', value: null }],
});

describe('immutable context signatures', () => {
    it('detects in-place nested constraint mutations via serialized signatures', () => {
        const context = {
            tenant_id: equalsFilter(1),
        };

        const before = serializeContextFilters(context);
        context.tenant_id.constraints[0].value = 2;
        const after = serializeContextFilters(context);

        expect(before).not.toEqual(after);
        expect(JSON.parse(after).tenant_id.constraints[0].value).toBe(2);
    });

    it('snapshot isolates request state from later nested mutations', () => {
        const context = {
            tenant_id: equalsFilter(1),
        };
        const snap = snapshotContextFilters(context);
        context.tenant_id.constraints[0].value = 99;

        expect(snap.tenant_id.constraints[0].value).toBe(1);
        expect(serializeContextFilters(snap)).not.toEqual(serializeContextFilters(context));
    });
});

describe('mergeRequestFilters precedence with overlapping keys', () => {
    it('applies column → extra → context and lets context win on conflicts', () => {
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

    it('keeps controlled-style user keys while context overrides the same key on request', () => {
        const userState = omitContextFilterKeys(
            {
                status: equalsFilter('controlled'),
                owner: equalsFilter('me'),
            },
            collectContextFilterKeys({ status: equalsFilter('mandatory') }),
        );

        expect(userState).not.toHaveProperty('status');
        expect(userState.owner).toEqual(equalsFilter('me'));

        const request = resolveScopedRequestFilters({
            columnFilters: {
                ...userState,
                status: equalsFilter('stale-user'),
            },
            extraFilters: { status: equalsFilter('extra') },
            contextFilters: { status: equalsFilter('mandatory') },
        });

        expect(request.allowed).toBe(true);
        if (request.allowed) {
            expect(request.filters.status).toEqual(equalsFilter('mandatory'));
        }
    });
});

describe('filterField aliases', () => {
    it('binds context keys through resolveFilterKey aliases', () => {
        const columns: ColumnDef[] = [
            {
                field: 'tenant',
                filterField: 'tenant_id',
                header: 'Tenant',
                filter: true,
                sortable: true,
                card: { role: 'title', order: 1 },
            },
            {
                field: 'name',
                header: 'Name',
                filter: true,
            },
        ];
        const contextKeys = collectContextFilterKeys({
            tenant_id: equalsFilter(7),
        });

        expect(resolveFilterKey(columns[0])).toBe('tenant_id');
        expect(contextKeys.has(resolveFilterKey(columns[0]))).toBe(true);

        const uiColumns = disableContextFilterControls(columns, contextKeys);
        expect(isFilterableColumn(uiColumns[0])).toBe(false);
        expect(isFilterableColumn(uiColumns[1])).toBe(true);
        expect(uiColumns[0].field).toBe('tenant');
        expect(uiColumns[0].sortable).toBe(true);
        expect(uiColumns[0].card).toEqual({ role: 'title', order: 1 });
        // Original ColumnDef objects stay untouched.
        expect(columns[0].filter).toBe(true);
        expect(columns[0]).not.toBe(uiColumns[0]);
    });
});

describe('desktop/mobile filter exclusion', () => {
    it('excludes context-bound columns from editable filter controls while keeping display metadata', () => {
        const columns: ColumnDef[] = [
            {
                field: 'status',
                header: 'Status',
                filter: {
                    filterType: 'select',
                    filterOptions: [{ label: 'Open', value: 'open' }],
                },
                sortable: true,
                mobile: { role: 'badge', order: 2 },
            },
            {
                field: 'name',
                header: 'Name',
                filter: true,
            },
        ];
        const contextKeys = collectContextFilterKeys({
            status: equalsFilter('open'),
        });

        const uiColumns = disableContextFilterControls(columns, contextKeys);
        const filterable = uiColumns.filter((column) => isFilterableColumn(column));

        expect(filterable.map((column) => column.field)).toEqual(['name']);
        expect(uiColumns[0].header).toBe('Status');
        expect(uiColumns[0].sortable).toBe(true);
        expect(uiColumns[0].mobile).toEqual({ role: 'badge', order: 2 });
        expect(columns[0].filter).toEqual({
            filterType: 'select',
            filterOptions: [{ label: 'Open', value: 'open' }],
        });
    });

    it('omits all context keys from chips, counts, and user-facing merge', () => {
        const columnFilters = {
            name: equalsFilter('ali'),
            status: equalsFilter('user'),
        };
        const extraFilters = {
            source: equalsFilter('api'),
            status: equalsFilter('extra'),
        };
        const contextFilters = {
            status: equalsFilter('context'),
            tenant_id: equalsFilter(99),
        };
        const contextKeys = collectContextFilterKeys(contextFilters);

        const visible = mergeUserFacingFilters(columnFilters, extraFilters, contextKeys);
        expect(visible).toEqual({
            name: equalsFilter('ali'),
            source: equalsFilter('api'),
        });
        expect(visible).not.toHaveProperty('status');
        expect(visible).not.toHaveProperty('tenant_id');
        expect(countActiveFilterConstraints(visible)).toBe(2);

        const userState = omitContextFilterKeys(
            { ...columnFilters, tenant_id: equalsFilter(1) },
            contextKeys,
        );
        expect(userState).toEqual({ name: equalsFilter('ali') });
    });
});

describe('invalid context blocks HTTP-bound requests', () => {
    it('blocks list/export filter resolution when declared context constraints are empty', () => {
        const decision = resolveScopedRequestFilters({
            columnFilters: { name: equalsFilter('ali') },
            extraFilters: { source: equalsFilter('api') },
            contextFilters: {
                tenant_id: emptyFilter(),
            },
        });

        expect(areMandatoryContextFiltersValid({ tenant_id: emptyFilter() })).toBe(false);
        expect(decision).toEqual({ allowed: false, reason: 'invalid-context' });
    });

    it('allows unscoped requests when contextFilters is omitted or an empty map', () => {
        expect(areMandatoryContextFiltersValid(undefined)).toBe(true);
        expect(areMandatoryContextFiltersValid({})).toBe(true);

        const omitted = resolveScopedRequestFilters({
            columnFilters: { name: equalsFilter('ali') },
        });
        const emptyMap = resolveScopedRequestFilters({
            columnFilters: { name: equalsFilter('ali') },
            contextFilters: {},
        });

        expect(omitted.allowed).toBe(true);
        expect(emptyMap.allowed).toBe(true);
        if (omitted.allowed && emptyMap.allowed) {
            expect(omitted.filters).toEqual({ name: equalsFilter('ali') });
            expect(emptyMap.filters).toEqual({ name: equalsFilter('ali') });
        }
    });

    it('builds identical allowed payloads for list and export wiring', () => {
        const options = {
            columnFilters: {
                name: equalsFilter('ali'),
                empty: emptyFilter(),
            },
            extraFilters: {
                source: equalsFilter('api'),
            },
            contextFilters: {
                tenant_id: equalsFilter(7),
                name: equalsFilter('scoped'),
            },
        };

        const list = resolveScopedRequestFilters(options);
        const exported = resolveScopedRequestFilters(options);

        expect(list).toEqual(exported);
        expect(list.allowed).toBe(true);
        if (list.allowed) {
            expect(list.filters).toEqual({
                name: equalsFilter('scoped'),
                source: equalsFilter('api'),
                tenant_id: equalsFilter(7),
            });
        }
    });
});

describe('context switch invalidation', () => {
    it('clears data, total, pagination and loading for context switches', () => {
        expect(buildContextInvalidationPatch()).toEqual({
            data: [],
            total: 0,
            first: 0,
            loading: false,
        });
    });

    it('wires BaseDataTable context-change cleanup through shared helpers', async () => {
        const { readFileSync } = await import('node:fs');
        const { resolve, dirname } = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const source = readFileSync(
            resolve(dirname(fileURLToPath(import.meta.url)), '../../components/BaseDataTable.vue'),
            'utf8',
        );

        expect(source).toContain('invalidateForContextChange');
        expect(source).toContain('clearSelection()');
        expect(source).toContain('clearExpandedRows()');
        expect(source).toContain('resolveScopedRequestFilters');
        expect(source).toContain('disableContextFilterControls');
        expect(source).toContain('serializeContextFilters');
        expect(source).toContain('snapshotContextFilters');
    });

    it('invalidates stale list/export tickets when context request keys change', () => {
        const loadRequests = createRequestTracker();
        const exportRequests = createRequestTracker();

        const previous = resolveScopedRequestFilters({
            columnFilters: {},
            contextFilters: { tenant_id: equalsFilter(1) },
        });
        const next = resolveScopedRequestFilters({
            columnFilters: {},
            contextFilters: { tenant_id: equalsFilter(2) },
        });
        expect(previous.allowed && next.allowed).toBe(true);
        if (!previous.allowed || !next.allowed) {
            return;
        }

        const previousKey = JSON.stringify({ filters: previous.filters });
        const nextKey = JSON.stringify({ filters: next.filters });

        const staleList = loadRequests.begin(previousKey, { allowed: true });
        const staleExport = exportRequests.begin('export', { allowed: true });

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

        const decision = resolveScopedRequestFilters({
            columnFilters,
            extraFilters,
        });
        expect(decision.allowed).toBe(true);
        if (decision.allowed) {
            expect(decision.filters.status).toEqual(extraFilters.status);
            expect(decision.filters.workspace).toEqual(extraFilters.workspace);
        }
    });
});
