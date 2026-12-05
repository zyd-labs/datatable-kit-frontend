import type { ColumnDef, DataTableFilter } from '../types/datatable';
import { resolveFilterKey } from './columnFilters';
import { mergeRequestFilters } from './controlledFilters';
import { cleanFilters } from './filterPayload';

/** Immutable serialized signature — detects in-place nested constraint mutations. */
export function serializeContextFilters(
    contextFilters: Record<string, DataTableFilter> | null | undefined,
): string {
    return JSON.stringify(contextFilters ?? {});
}

/** Deep snapshot so later prop mutations cannot silently rewrite request state. */
export function snapshotContextFilters(
    contextFilters: Record<string, DataTableFilter> | null | undefined,
): Record<string, DataTableFilter> {
    return JSON.parse(JSON.stringify(contextFilters ?? {})) as Record<string, DataTableFilter>;
}

export function collectContextFilterKeys(
    contextFilters: Record<string, DataTableFilter> | null | undefined,
): Set<string> {
    return new Set(Object.keys(contextFilters ?? {}));
}

export function isColumnBoundByContext(
    column: ColumnDef,
    contextKeys: Set<string>,
): boolean {
    return contextKeys.has(resolveFilterKey(column));
}

/**
 * Disable editable filters for context-bound columns without mutating originals.
 * Display, sort, and card/mobile metadata are preserved.
 */
export function disableContextFilterControls(
    columns: ColumnDef[],
    contextKeys: Set<string>,
): ColumnDef[] {
    if (contextKeys.size === 0) {
        return columns;
    }

    return columns.map((column) => {
        if (column.filter === false || !isColumnBoundByContext(column, contextKeys)) {
            return column;
        }

        return {
            ...column,
            filter: false,
        };
    });
}

export function omitContextFilterKeys(
    filters: Record<string, DataTableFilter>,
    contextKeys: Set<string>,
): Record<string, DataTableFilter> {
    if (contextKeys.size === 0) {
        return { ...filters };
    }

    const next: Record<string, DataTableFilter> = {};
    Object.entries(filters).forEach(([key, value]) => {
        if (!contextKeys.has(key)) {
            next[key] = value;
        }
    });
    return next;
}

/** User-visible filters (chips / counts). All context keys stay out of the UI. */
export function mergeUserFacingFilters(
    columnFilters: Record<string, DataTableFilter>,
    extraFilters: Record<string, DataTableFilter> = {},
    contextKeys: Set<string> = new Set(),
): Record<string, DataTableFilter> {
    return omitContextFilterKeys(
        mergeRequestFilters(columnFilters, extraFilters),
        contextKeys,
    );
}

/**
 * Declared context entries are mandatory. Empty/invalid constraints must not
 * silently drop out of the request (which would broaden scope).
 * Omitted prop or `{}` preserves unscoped behavior.
 */
export function areMandatoryContextFiltersValid(
    contextFilters: Record<string, DataTableFilter> | null | undefined,
): boolean {
    if (contextFilters == null) {
        return true;
    }

    const keys = Object.keys(contextFilters);
    if (keys.length === 0) {
        return true;
    }

    const cleaned = cleanFilters(contextFilters);
    return keys.every((key) => cleaned[key] != null);
}

export type ScopedRequestDecision =
    | { allowed: true; filters: Record<string, DataTableFilter> }
    | { allowed: false; reason: 'invalid-context' };

/** Shared list/export gate used by BaseDataTable request wiring. */
export function resolveScopedRequestFilters(options: {
    columnFilters: Record<string, DataTableFilter>;
    extraFilters?: Record<string, DataTableFilter>;
    contextFilters?: Record<string, DataTableFilter>;
}): ScopedRequestDecision {
    const contextFilters = options.contextFilters ?? {};

    if (!areMandatoryContextFiltersValid(contextFilters)) {
        return { allowed: false, reason: 'invalid-context' };
    }

    return {
        allowed: true,
        filters: mergeRequestFilters(
            cleanFilters(options.columnFilters),
            cleanFilters(options.extraFilters ?? {}),
            cleanFilters(contextFilters),
        ),
    };
}

export function buildContextInvalidationPatch(): {
    data: [];
    total: 0;
    first: 0;
    loading: false;
} {
    return {
        data: [],
        total: 0,
        first: 0,
        loading: false,
    };
}
