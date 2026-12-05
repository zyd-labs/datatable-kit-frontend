<template>
    <div class="datatable-kit-root">
        <DataTableCards
            v-if="useCardsPresentation"
            :columns="filterUiColumns"
            :rows="cardRows"
            :first="tableState?.first ?? 0"
            :rows-per-page="tableState?.rows ?? defaultRows"
            :total="tableState?.total ?? 0"
            :loading="Boolean(tableState?.loading)"
            :exporting="exporting"
            :global-search-value="globalSearchValue"
            :filters="filters"
            :active-filter-rows="activeFilterRows"
            :active-filter-count="activeFilterCount"
            :sort-field="tableState?.sortField"
            :sort-order="tableState?.sortOrder"
            :selection-mode="selectionMode"
            :selected-rows="selectedRows"
            :expanded-rows="expandedRowsModel"
            :card-layout="cardLayout"
            :card-min-width="cardMinWidth"
            :card-gap="cardGap"
            :show-view-toggle="showViewToggleAvailable"
            :view-mode="effectiveViewMode"
            :card-clickable="cardClickable"
            :row-class="rowClass"
            @update:global-search-value="onGlobalSearchValueUpdate"
            @update:filters="onMobileFiltersUpdate"
            @update:view-mode="setViewMode"
            @clear-filters="clearFilters"
            @clear-filter-constraint="onClearFilterConstraint"
            @refresh="refreshData"
            @export="exportTable"
            @page="onPage"
            @sort="onMobileSort"
            @toggle-selection="onMobileToggleSelection"
            @toggle-expand="onMobileToggleExpand"
            @card-click="onCardClick"
        >
            <template v-if="$slots['header-actions']" #header-actions>
                <slot name="header-actions"></slot>
            </template>
            <template v-if="$slots.card" #card="slotProps">
                <slot name="card" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots['mobile-card']" #mobile-card="slotProps">
                <slot name="mobile-card" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots.actions" #actions="slotProps">
                <slot name="actions" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots.expansion" #expansion="slotProps">
                <slot name="expansion" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots.empty" #empty="slotProps">
                <slot name="empty" v-bind="slotProps"></slot>
            </template>
        </DataTableCards>

        <DataTableDesktop
            v-else
            ref="desktopRef"
            :data="tableState?.data ?? []"
            :first="tableState?.first ?? 0"
            :rows="tableState?.rows ?? defaultRows"
            :total="tableState?.total ?? 0"
            :loading="Boolean(tableState?.loading)"
            :exporting="exporting"
            :sort-field="tableState?.sortField"
            :sort-order="tableState?.sortOrder"
            :filters="filters"
            :global-filter-fields="globalFilterFields"
            :global-search-value="globalSearchValue"
            :columns="filterUiColumns"
            :visible-columns="visibleColumns"
            :actions-header="actionsHeader"
            :selection-mode="selectionMode"
            :selected-rows="selectedRows"
            :expanded-rows="expandedRowsModel"
            :active-filter-count="activeFilterCount"
            :show-view-toggle="showViewToggleAvailable"
            :view-mode="effectiveViewMode"
            :row-class="rowClass"
            @page="onPage"
            @sort="onSort"
            @filter="onFilter"
            @row-toggle="onRowToggle"
            @refresh="refreshData"
            @export="exportTable"
            @toggle-active-filters="toggleActiveFiltersPopover"
            @update:global-search-value="onGlobalSearchValueUpdate"
            @update:visible-columns="onVisibleColumnsUpdate"
            @update:selected-rows="onSelectedRowsUpdate"
            @update:expanded-rows="onExpandedRowsUpdate"
            @update:filters="onDesktopFiltersUpdate"
            @update:view-mode="setViewMode"
            @lookup-selection-meta="onLookupSelectionMetaPayload"
        >
            <template v-if="$slots['header-actions']" #header-actions>
                <slot name="header-actions"></slot>
            </template>
            <template v-if="$slots.actions" #actions="slotProps">
                <slot name="actions" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots.expansion" #expansion="slotProps">
                <slot name="expansion" v-bind="slotProps"></slot>
            </template>
            <template v-if="$slots.empty" #empty="slotProps">
                <slot name="empty" v-bind="slotProps"></slot>
            </template>
        </DataTableDesktop>

        <Popover v-if="!useCardsPresentation" ref="activeFiltersPopoverRef">
            <div class="w-[20rem] max-w-[calc(100vw-2rem)] p-1">
                <div class="mb-2 flex items-center justify-between">
                    <h4 class="text-sm font-semibold">{{ labels.activeFilters }}</h4>
                    <Button
                        v-if="activeFilterRows.length"
                        type="button"
                        :label="labels.clearAllFilters"
                        text
                        size="small"
                        severity="danger"
                        @click="clearFilters"
                    />
                </div>

                <div v-if="activeFilterRows.length" class="flex flex-col gap-2">
                    <div
                        v-for="row in activeFilterRows"
                        :key="row.key"
                        class="flex items-center justify-between gap-2 rounded-md border border-surface-200 px-2 py-1.5 dark:border-surface-700"
                    >
                        <div class="min-w-0 flex-1">
                            <div class="truncate text-xs text-surface-500">{{ row.label }}</div>
                            <div class="truncate text-sm font-medium">{{ row.value }}</div>
                        </div>
                        <Button
                            type="button"
                            icon="pi pi-times"
                            text
                            rounded
                            severity="danger"
                            size="small"
                            :aria-label="`${row.label} filtresini kaldır`"
                            @click="clearSingleFilterConstraint(row.field, row.constraintIndex)"
                        />
                    </div>
                </div>

                <div
                    v-else
                    class="rounded-md border border-dashed border-surface-300 px-3 py-4 text-center text-sm text-surface-500 dark:border-surface-700"
                >
                    {{ labels.noActiveFilters }}
                </div>
            </div>
        </Popover>
    </div>
</template>

<script setup lang="ts">
import type { LookupOption } from '@zyd-labs/primevue-lookup';
import { useMediaQuery } from '@vueuse/core';
import { Button, Popover } from 'primevue';
import { useToast } from 'primevue/usetoast';
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, provide, ref, watch } from 'vue';
import { useDatatable } from '../composables/useDatatable';
import { useDatatableStore } from '../stores/datatable.store';
import { createRequestTracker } from '../utils/requestTracker';
import type {
    ActiveFilterRow,
    CardClickPayload,
    CardLayout,
    ColumnDef,
    ControlledSort,
    DataTableFilter,
    DataTableLoadResult,
    DataTableRowClassResolver,
    DataViewMode,
    FilterConstraint,
    ResponsiveMode,
} from '../types/datatable';
import { mergeControlledFilters } from '../utils/controlledFilters';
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
} from '../utils/contextFilters';
import {
    buildFilterForColumn,
    getDefaultMatchMode,
    getFilterConfig,
    resolveFilterKey,
} from '../utils/columnFilters';
import {
    arraysEqual,
    readHiddenColumnState,
    resolveHiddenFromVisible,
    resolveVisibleColumnsFromHidden,
    writeHiddenColumnState,
    type ColumnVisibilityState,
} from '../utils/columnVisibility';
import {
    cleanFilters,
    countActiveFilterConstraints,
    formatFilterDisplayValue,
    isConstraintValueEmpty,
} from '../utils/filterPayload';
import { DATATABLE_LABELS } from '../utils/labels';
import { createLoadedPayload } from '../utils/loadedEvent';
import {
    DEFAULT_CARD_GAP,
    DEFAULT_CARD_MIN_WIDTH,
    isViewToggleAvailable,
    resolvePresentationMode,
} from '../utils/viewMode';
import DataTableCards from './internal/DataTableCards.vue';
import DataTableDesktop from './internal/DataTableDesktop.vue';

const props = withDefaults(defineProps<{
    tableKey: string;
    endpoint: string;
    columns: ColumnDef[];
    globalFilterFields?: string[];
    defaultSortField?: string;
    defaultSortOrder?: 1 | -1;
    defaultRows?: number;
    actionsHeader?: string;
    expandedRows?: Record<number | string, boolean>;
    selectionMode?: 'single' | 'multiple';
    responsiveMode?: ResponsiveMode;
    mobileBreakpoint?: number;
    viewMode?: DataViewMode;
    defaultViewMode?: DataViewMode;
    showViewToggle?: boolean;
    cardLayout?: CardLayout;
    cardMinWidth?: number;
    cardGap?: number;
    cardClickable?: boolean;
    rowClass?: DataTableRowClassResolver;
    controlledFilters?: Record<string, DataTableFilter>;
    extraFilters?: Record<string, DataTableFilter>;
    contextFilters?: Record<string, DataTableFilter>;
    controlledSort?: ControlledSort;
}>(), {
    defaultRows: 10,
    actionsHeader: DATATABLE_LABELS.actions,
    selectionMode: undefined,
    responsiveMode: 'table',
    mobileBreakpoint: 768,
    defaultViewMode: 'table',
    showViewToggle: false,
    cardLayout: 'list',
    cardMinWidth: DEFAULT_CARD_MIN_WIDTH,
    cardGap: DEFAULT_CARD_GAP,
    cardClickable: false,
});

const emit = defineEmits<{
    (e: 'row-toggle', data: unknown): void;
    (e: 'selection-change', rows: unknown[]): void;
    (e: 'filter-change', filters: Record<string, DataTableFilter>): void;
    (e: 'update:expandedRows', value: Record<number | string, boolean>): void;
    (e: 'update:viewMode', value: DataViewMode): void;
    (e: 'card-click', payload: CardClickPayload): void;
    (e: 'loaded', payload: DataTableLoadResult): void;
}>();

const labels = DATATABLE_LABELS;
const store = useDatatableStore();
const toast = useToast();
const desktopRef = ref<InstanceType<typeof DataTableDesktop> | null>(null);
const activeFiltersPopoverRef = ref();
const exporting = ref(false);
const filters = ref<Record<string, DataTableFilter>>({});
const extraFiltersState = ref<Record<string, DataTableFilter>>({});
const contextFiltersState = ref<Record<string, DataTableFilter>>({});
const pinnedFilterKeys = ref<string[]>([]);
let hydrated = false;
let lastExternalSignature = '';
let lastContextSignature = serializeContextFilters(undefined);
const selectedRows = ref<unknown[]>([]);
const globalSearchValue = ref('');
const globalSearchDebounceTimer = ref<ReturnType<typeof setTimeout> | null>(null);
const expandedRowsFallback = ref<Record<number | string, boolean>>({});

const clearSelection = (): void => {
    selectedRows.value = [];
    emit('selection-change', []);
};

const isMobileViewport = useMediaQuery(() => `(max-width: ${props.mobileBreakpoint}px)`);
const internalViewMode = ref<DataViewMode>(props.defaultViewMode);

const effectiveViewMode = computed<DataViewMode>(() => {
    return props.viewMode ?? internalViewMode.value;
});

const setViewMode = (value: DataViewMode): void => {
    if (effectiveViewMode.value === value) {
        return;
    }

    if (props.viewMode === undefined) {
        internalViewMode.value = value;
    }

    emit('update:viewMode', value);
};

const resolvedPresentation = computed(() => {
    return resolvePresentationMode(
        effectiveViewMode.value,
        props.responsiveMode,
        isMobileViewport.value,
    );
});

const useCardsPresentation = computed(() => resolvedPresentation.value === 'cards');

const showViewToggleAvailable = computed(() => {
    return isViewToggleAvailable(
        props.showViewToggle,
        props.responsiveMode,
        isMobileViewport.value,
    );
});

const storageKey = computed(() => `dt-columns-${props.tableKey}`);

let columnVisibilityState: ColumnVisibilityState | null = null;
let isSyncingVisibleColumns = false;

const visibleColumns = ref<string[]>(
    resolveVisibleColumnsFromHidden(props.columns, readHiddenColumnState(storageKey.value, props.columns)),
);

const expandedRowsModel = computed({
    get(): Record<number | string, boolean> {
        return props.expandedRows ?? expandedRowsFallback.value;
    },
    set(value: Record<number | string, boolean>) {
        if (props.expandedRows !== undefined) {
            emit('update:expandedRows', value);
        } else {
            expandedRowsFallback.value = value;
        }
    },
});

const clearExpandedRows = (): void => {
    expandedRowsModel.value = {};
};

const contextFilterKeys = computed(() => collectContextFilterKeys(contextFiltersState.value));

const filterUiColumns = computed(() => disableContextFilterControls(
    props.columns,
    contextFilterKeys.value,
));

const tableState = computed(() => {
    const state = store.tables[props.tableKey];
    if (!state) {
        return state;
    }

    if (state.sortOrder !== undefined && typeof state.sortOrder === 'string') {
        const sortOrderNum = Number(state.sortOrder);
        return {
            ...state,
            sortOrder: sortOrderNum === 0 ? undefined : (sortOrderNum as 1 | -1),
        };
    }

    const sortOrderValue = state.sortOrder as unknown;
    if (typeof sortOrderValue === 'number' && sortOrderValue === 0) {
        return {
            ...state,
            sortOrder: undefined,
        };
    }

    return state;
});

const cardRows = computed(() => {
    return (tableState.value?.data ?? []) as Record<string, unknown>[];
});

const userFacingFilters = computed(() => mergeUserFacingFilters(
    filters.value,
    extraFiltersState.value,
    contextFilterKeys.value,
));

const sanitizeUserFilters = (
    nextFilters: Record<string, DataTableFilter>,
): Record<string, DataTableFilter> => {
    return omitContextFilterKeys(nextFilters, contextFilterKeys.value);
};

const activeFilterRows = computed<ActiveFilterRow[]>(() => {
    const rows: ActiveFilterRow[] = [];
    const fieldLabelMap = new Map(props.columns.map((column) => [resolveFilterKey(column), column.header]));

    Object.entries(userFacingFilters.value).forEach(([field, filter]) => {
        if (!filter?.constraints?.length) {
            return;
        }

        const label = fieldLabelMap.get(field) ?? field;

        filter.constraints.forEach((constraint, index) => {
            if (isConstraintValueEmpty(constraint.value)) {
                return;
            }

            rows.push({
                key: `${field}-${index}`,
                field,
                label,
                value: formatFilterDisplayValue(constraint as FilterConstraint),
                constraintIndex: index,
            });
        });
    });

    return rows;
});

const activeFilterCount = computed(() => countActiveFilterConstraints(userFacingFilters.value));

const { fetchData: apiFetch, exportData: apiExport, getRequestContext } = useDatatable(props.endpoint);
const loadRequests = createRequestTracker();
const exportRequests = createRequestTracker();
let active = true;

watch(
    selectedRows,
    (rows) => {
        emit('selection-change', rows);
    },
    { deep: true },
);

watch(
    () => tableState.value?.globalFilter,
    (newGlobalFilter) => {
        if (!tableState.value) {
            return;
        }

        if (newGlobalFilter === undefined || newGlobalFilter === null) {
            globalSearchValue.value = '';
        } else if (globalSearchValue.value !== newGlobalFilter) {
            globalSearchValue.value = newGlobalFilter;
        }
    },
);

const initFilters = (): Record<string, DataTableFilter> => {
    const filterObj: Record<string, DataTableFilter> = {};
    const contextKeys = contextFilterKeys.value;

    props.columns.forEach((col) => {
        if (col.filter === false) {
            return;
        }

        const filterKey = resolveFilterKey(col);
        if (contextKeys.has(filterKey)) {
            return;
        }

        filterObj[filterKey] = buildFilterForColumn(col);
    });
    filters.value = filterObj;
    return filterObj;
};

const syncFilterStateWithColumns = (columns: ColumnDef[]) => {
    const nextFilters = { ...filters.value };
    const allowedKeys = new Set<string>();
    const contextKeys = contextFilterKeys.value;

    columns.forEach((col) => {
        if (col.filter === false) {
            return;
        }

        const filterKey = resolveFilterKey(col);
        if (contextKeys.has(filterKey)) {
            return;
        }

        allowedKeys.add(filterKey);
        if (!Object.prototype.hasOwnProperty.call(nextFilters, filterKey)) {
            nextFilters[filterKey] = buildFilterForColumn(col);
        }
    });

    Object.keys(nextFilters).forEach((field) => {
        if (field === 'global') {
            return;
        }

        if (
            contextKeys.has(field)
            || (!allowedKeys.has(field) && !pinnedFilterKeys.value.includes(field))
        ) {
            delete nextFilters[field];
        }
    });

    const sanitized = sanitizeUserFilters(nextFilters);
    filters.value = sanitized;
    if (tableState.value) {
        store.patch(props.tableKey, { filters: sanitized });
    }
};

const fetchData = async () => {
    if (!tableState.value) {
        return;
    }

    const scoped = resolveScopedRequestFilters({
        columnFilters: tableState.value.filters as Record<string, DataTableFilter>,
        extraFilters: extraFiltersState.value,
        contextFilters: contextFiltersState.value,
    });

    if (!scoped.allowed) {
        store.patch(props.tableKey, {
            ...buildContextInvalidationPatch(),
        });
        return;
    }

    try {
        const params: Record<string, unknown> = {
            first: tableState.value.first,
            rows: tableState.value.rows,
            filters: scoped.filters,
            global: tableState.value.globalFilter,
        };

        const sortOrder = tableState.value.sortOrder;
        if (tableState.value.sortField && sortOrder !== undefined && (sortOrder === 1 || sortOrder === -1)) {
            params.sortField = tableState.value.sortField;
            params.sortOrder = sortOrder;
        }

        const ticket = active ? loadRequests.begin(JSON.stringify(params), getRequestContext()) : null;
        if (!ticket) {
            return;
        }
        store.patch(props.tableKey, { loading: true });
        try {
            const result = await apiFetch(params, ticket.signal);
            if (!ticket.isCurrent()) {
                return;
            }
            store.patch(props.tableKey, {
                data: result.data,
                total: result.total,
                loading: false,
            });
            emit('loaded', createLoadedPayload(result));
        } catch (error: unknown) {
            if (!ticket.isCurrent()) {
                return;
            }
            if (error instanceof Error && (
                error.name === 'CanceledError' || error.name === 'AbortError'
            )) {
                store.patch(props.tableKey, { loading: false });
                return;
            }
            throw error;
        } finally {
            ticket.finish();
        }
    } catch (error: unknown) {
        store.patch(props.tableKey, { loading: false });
        const message = error instanceof Error ? error.message : 'Veri yüklenemedi';
        toast.add({
            severity: 'error',
            summary: 'Hata',
            detail: message,
            life: 3000,
        });
    }
};

const onPage = (event: { first: number; rows: number }) => {
    clearSelection();
    store.patch(props.tableKey, { first: event.first, rows: event.rows });
    fetchData();
};

const onSort = (event: { sortField?: string; sortOrder?: number | string | null }) => {
    clearSelection();
    const sortOrder = Number(event.sortOrder);
    if (sortOrder === 0 || Number.isNaN(sortOrder)) {
        store.patch(props.tableKey, {
            sortField: undefined,
            sortOrder: undefined,
        });
    } else {
        store.patch(props.tableKey, {
            sortField: event.sortField as string,
            sortOrder: sortOrder as 1 | -1,
        });
    }
    fetchData();
};

const onMobileSort = (payload: { sortField?: string; sortOrder?: 1 | -1 }) => {
    clearSelection();
    store.patch(props.tableKey, {
        sortField: payload.sortField,
        sortOrder: payload.sortOrder,
        first: 0,
    });
    fetchData();
};

const applyFilterChange = (nextFilters: Record<string, DataTableFilter>) => {
    const currentFilters = (tableState.value?.filters ?? {}) as Record<string, DataTableFilter>;
    const sanitized = sanitizeUserFilters(nextFilters);

    filters.value = sanitized;
    store.patch(props.tableKey, { filters: sanitized, first: 0 });
    emit('filter-change', sanitized);

    const nextCleanedFilters = cleanFilters(sanitized);
    const currentCleanedFilters = cleanFilters(currentFilters);

    if (JSON.stringify(nextCleanedFilters) === JSON.stringify(currentCleanedFilters)) {
        return;
    }

    clearSelection();
    fetchData();
};

const onFilter = (event: { filters: Record<string, DataTableFilter> }) => {
    applyFilterChange(event.filters);
};

const onMobileFiltersUpdate = (nextFilters: Record<string, DataTableFilter>) => {
    applyFilterChange(nextFilters);
};

const onDesktopFiltersUpdate = (nextFilters: Record<string, DataTableFilter>) => {
    filters.value = sanitizeUserFilters(nextFilters);
};

const onClearFilterConstraint = (payload: { field: string; constraintIndex: number }) => {
    clearSingleFilterConstraint(payload.field, payload.constraintIndex);
};

const preserveFilterOverlayOnPrimeOverlayInteraction = (event: Event): void => {
    if (useCardsPresentation.value) {
        return;
    }

    const target = event.target as HTMLElement | null;
    if (!target) {
        return;
    }

    const isPrimeOverlayInteraction = Boolean(
        target.closest('[data-pc-section="overlay"], [data-pc-section="panel"]'),
    );
    if (!isPrimeOverlayInteraction) {
        return;
    }

    const tableElement = (desktopRef.value as { dataTableRef?: { $el?: HTMLElement } } | null)
        ?.dataTableRef?.$el;
    const filterOverlay = tableElement?.querySelector<HTMLElement>('.p-datatable-filter-overlay');
    if (!filterOverlay) {
        return;
    }

    filterOverlay.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    filterOverlay.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
};

watch(
    () => props.columns,
    (newColumns) => {
        const hidden = columnVisibilityState?.hidden ?? readHiddenColumnState(storageKey.value, newColumns);
        const nextVisible = resolveVisibleColumnsFromHidden(newColumns, hidden);

        if (!arraysEqual(nextVisible, visibleColumns.value)) {
            isSyncingVisibleColumns = true;
            visibleColumns.value = nextVisible;
            isSyncingVisibleColumns = false;
        }

        columnVisibilityState = writeHiddenColumnState(storageKey.value, hidden, columnVisibilityState);
        syncFilterStateWithColumns(newColumns);
    },
    { deep: true },
);

watch(visibleColumns, (newVal) => {
    if (isSyncingVisibleColumns) {
        return;
    }

    const hidden = resolveHiddenFromVisible(props.columns, newVal);
    columnVisibilityState = writeHiddenColumnState(storageKey.value, hidden, columnVisibilityState);
}, { deep: true });

const contextSignature = computed(() => serializeContextFilters(props.contextFilters));

const externalSignature = computed(() => JSON.stringify({
    controlledFilters: props.controlledFilters ?? {},
    extraFilters: props.extraFilters ?? {},
    contextFilters: contextSignature.value,
    controlledSort: props.controlledSort ?? null,
}));

const applyExternalQuery = (resetPage: boolean): void => {
    contextFiltersState.value = snapshotContextFilters(props.contextFilters);
    const contextKeys = collectContextFilterKeys(contextFiltersState.value);

    // Restore column filter slots released when a context key goes away.
    const withColumnDefaults: Record<string, DataTableFilter> = {
        ...omitContextFilterKeys(filters.value, contextKeys),
    };
    props.columns.forEach((col) => {
        if (col.filter === false) {
            return;
        }

        const filterKey = resolveFilterKey(col);
        if (contextKeys.has(filterKey)) {
            return;
        }

        if (!Object.prototype.hasOwnProperty.call(withColumnDefaults, filterKey)) {
            withColumnDefaults[filterKey] = buildFilterForColumn(col);
        }
    });

    const controlledIncoming = omitContextFilterKeys(
        props.controlledFilters ?? {},
        contextKeys,
    );

    const merged = mergeControlledFilters({
        current: withColumnDefaults,
        incoming: controlledIncoming,
        previousKeys: pinnedFilterKeys.value.filter((key) => !contextKeys.has(key)),
        columns: props.columns,
    });

    pinnedFilterKeys.value = merged.keys.filter((key) => !contextKeys.has(key));
    filters.value = omitContextFilterKeys(merged.filters, contextKeys);
    extraFiltersState.value = { ...(props.extraFilters ?? {}) };

    if (!tableState.value) {
        return;
    }

    const patch: {
        filters: Record<string, DataTableFilter>;
        first?: number;
        sortField?: string;
        sortOrder?: 1 | -1;
    } = {
        filters: filters.value,
    };

    if (resetPage) {
        patch.first = 0;
    }

    if (props.controlledSort) {
        patch.sortField = props.controlledSort.field;
        patch.sortOrder = props.controlledSort.order;
    }

    store.patch(props.tableKey, patch);
};

const invalidateForContextChange = (): void => {
    loadRequests.cancel();
    exportRequests.cancel();
    exporting.value = false;
    clearSelection();
    clearExpandedRows();
    if (tableState.value) {
        store.patch(props.tableKey, buildContextInvalidationPatch());
    }
};

watch(externalSignature, (signature) => {
    if (!hydrated || signature === lastExternalSignature) {
        return;
    }

    const nextContextSignature = contextSignature.value;
    const contextChanged = nextContextSignature !== lastContextSignature;
    lastExternalSignature = signature;
    lastContextSignature = nextContextSignature;

    if (contextChanged) {
        invalidateForContextChange();
    }

    applyExternalQuery(true);

    if (areMandatoryContextFiltersValid(contextFiltersState.value)) {
        fetchData();
    }
});

onMounted(() => {
    document.addEventListener('mousedown', preserveFilterOverlayOnPrimeOverlayInteraction, true);
    document.addEventListener('click', preserveFilterOverlayOnPrimeOverlayInteraction, true);

    contextFiltersState.value = snapshotContextFilters(props.contextFilters);
    lastContextSignature = serializeContextFilters(contextFiltersState.value);

    const initialFilters = initFilters();
    const contextKeys = collectContextFilterKeys(contextFiltersState.value);
    const controlledIncoming = omitContextFilterKeys(
        props.controlledFilters ?? {},
        contextKeys,
    );
    const merged = mergeControlledFilters({
        current: initialFilters,
        incoming: controlledIncoming,
        previousKeys: [],
        columns: props.columns,
    });
    pinnedFilterKeys.value = merged.keys.filter((key) => !contextKeys.has(key));
    filters.value = omitContextFilterKeys(merged.filters, contextKeys);
    extraFiltersState.value = { ...(props.extraFilters ?? {}) };

    store.init(props.tableKey, {
        rows: props.defaultRows,
        sortField: props.controlledSort?.field ?? props.defaultSortField,
        sortOrder: props.controlledSort?.order
            ?? (props.defaultSortOrder !== undefined ? (Number(props.defaultSortOrder) as 1 | -1) : undefined),
        filters: filters.value,
    });

    const hidden = readHiddenColumnState(storageKey.value, props.columns);
    columnVisibilityState = { hidden, version: 2 };
    columnVisibilityState = writeHiddenColumnState(storageKey.value, hidden, columnVisibilityState);

    const nextVisible = resolveVisibleColumnsFromHidden(props.columns, hidden);

    if (!arraysEqual(nextVisible, visibleColumns.value)) {
        isSyncingVisibleColumns = true;
        visibleColumns.value = nextVisible;
        isSyncingVisibleColumns = false;
    }

    lastExternalSignature = externalSignature.value;
    hydrated = true;
    fetchData();
});

onUnmounted(() => {
    active = false;
    loadRequests.cancel();
    exportRequests.cancel();
    document.removeEventListener('mousedown', preserveFilterOverlayOnPrimeOverlayInteraction, true);
    document.removeEventListener('click', preserveFilterOverlayOnPrimeOverlayInteraction, true);

    if (globalSearchDebounceTimer.value) {
        clearTimeout(globalSearchDebounceTimer.value);
    }
});

onActivated(() => {
    active = true;
});

onDeactivated(() => {
    active = false;
    loadRequests.cancel();
    exportRequests.cancel();
    store.patch(props.tableKey, { loading: false });
    exporting.value = false;
});

const refreshData = () => {
    clearSelection();
    fetchData();
};

const onGlobalSearchValueUpdate = (value: string): void => {
    globalSearchValue.value = value;
    onGlobalSearchChange();
};

const onGlobalSearchChange = (): void => {
    if (globalSearchDebounceTimer.value) {
        clearTimeout(globalSearchDebounceTimer.value);
    }

    globalSearchDebounceTimer.value = setTimeout(() => {
        if (!tableState.value) {
            return;
        }

        store.patch(props.tableKey, {
            globalFilter: globalSearchValue.value || undefined,
            first: 0,
        });
        fetchData();
    }, 400);
};

provide('refreshTable', refreshData);

const clearFilters = () => {
    const contextKeys = contextFilterKeys.value;
    const clearedFilters: Record<string, DataTableFilter> = {};

    props.columns.forEach((col) => {
        if (col.filter === false) {
            return;
        }

        const filterKey = resolveFilterKey(col);
        if (contextKeys.has(filterKey)) {
            return;
        }

        const filterConfig = getFilterConfig(col);

        if (col.defaultFilter) {
            clearedFilters[filterKey] = col.defaultFilter as DataTableFilter;
        } else if (filterConfig?.constraints?.length) {
            clearedFilters[filterKey] = {
                operator: filterConfig.operator || 'and',
                constraints: filterConfig.constraints,
            } as DataTableFilter;
        } else {
            clearedFilters[filterKey] = {
                operator: filterConfig?.operator || 'and',
                constraints: [
                    {
                        value: null,
                        matchMode: getDefaultMatchMode(col, filterConfig),
                    },
                ],
            };
        }
    });

    contextFiltersState.value = snapshotContextFilters(props.contextFilters);
    const controlledIncoming = omitContextFilterKeys(
        props.controlledFilters ?? {},
        contextKeys,
    );
    const merged = mergeControlledFilters({
        current: clearedFilters,
        incoming: controlledIncoming,
        previousKeys: [],
        columns: props.columns,
    });
    pinnedFilterKeys.value = merged.keys.filter((key) => !contextKeys.has(key));
    filters.value = omitContextFilterKeys(merged.filters, contextKeys);
    extraFiltersState.value = { ...(props.extraFilters ?? {}) };
    store.patch(props.tableKey, {
        filters: filters.value,
        globalFilter: undefined,
        first: 0,
    });
    emit('filter-change', filters.value);
    fetchData();
};

const clearSingleFilter = (field: string): void => {
    if (contextFilterKeys.value.has(field)) {
        return;
    }

    if (extraFiltersState.value[field]) {
        return;
    }

    const controlled = props.controlledFilters?.[field];
    if (controlled && pinnedFilterKeys.value.includes(field)) {
        applyFilterChange({
            ...filters.value,
            [field]: controlled,
        });
        return;
    }

    const nextFilters = { ...filters.value };
    const column = props.columns.find((col) => resolveFilterKey(col) === field);
    const filterConfig = column ? getFilterConfig(column) : null;

    if (column?.defaultFilter) {
        nextFilters[field] = column.defaultFilter as DataTableFilter;
    } else {
        nextFilters[field] = {
            operator: filterConfig?.operator || 'and',
            constraints: [{
                value: null,
                matchMode: getDefaultMatchMode(column ?? { field: '', header: '' }, filterConfig),
            }],
        };
    }

    applyFilterChange(nextFilters);
};

const clearSingleFilterConstraint = (field: string, constraintIndex: number): void => {
    const current = filters.value[field];
    if (!current?.constraints?.length) {
        clearSingleFilter(field);
        return;
    }

    const nextConstraints = current.constraints
        .filter((_, index) => index !== constraintIndex)
        .filter((constraint) => !isConstraintValueEmpty(constraint.value));

    if (nextConstraints.length === 0) {
        clearSingleFilter(field);
        return;
    }

    applyFilterChange({
        ...filters.value,
        [field]: {
            operator: current.operator ?? 'and',
            constraints: nextConstraints,
        },
    });
};

const resolveLookupDisplayLabel = (column: ColumnDef, option: LookupOption): string => {
    const filterConfig = getFilterConfig(column);
    const labelKey = filterConfig?.lookupOptionLabel;
    if (!labelKey || labelKey === 'label') {
        return option.label;
    }

    const metaValue = option.meta?.[labelKey];
    if (metaValue !== undefined && metaValue !== null) {
        return String(metaValue);
    }

    return option.label;
};

const onLookupSelectionMetaPayload = (payload: {
    column: ColumnDef;
    filterModel: { value: unknown; displayValue?: string | string[] | null };
    options: LookupOption[];
}): void => {
    const isMultiple = Array.isArray(payload.filterModel.value);
    const resolvedLabels = payload.options.map((option) => resolveLookupDisplayLabel(payload.column, option));

    if (isMultiple) {
        payload.filterModel.displayValue = resolvedLabels;
        return;
    }

    payload.filterModel.displayValue = resolvedLabels[0] ?? null;
};

const toggleActiveFiltersPopover = (event: Event): void => {
    activeFiltersPopoverRef.value?.toggle(event);
};

const onRowToggle = (data: unknown) => {
    emit('row-toggle', data);
};

const resolveRowKey = (row: Record<string, unknown>): string | number => {
    const id = row.id;
    if (typeof id === 'string' || typeof id === 'number') {
        return id;
    }

    return JSON.stringify(row);
};

const onMobileToggleSelection = (row: Record<string, unknown>): void => {
    const key = resolveRowKey(row);

    if (props.selectionMode === 'single') {
        const alreadySelected = selectedRows.value.some((selected) => {
            if (!selected || typeof selected !== 'object') {
                return false;
            }
            return resolveRowKey(selected as Record<string, unknown>) === key;
        });

        selectedRows.value = alreadySelected ? [] : [row];
        return;
    }

    if (props.selectionMode === 'multiple') {
        const exists = selectedRows.value.some((selected) => {
            if (!selected || typeof selected !== 'object') {
                return false;
            }
            return resolveRowKey(selected as Record<string, unknown>) === key;
        });

        if (exists) {
            selectedRows.value = selectedRows.value.filter((selected) => {
                if (!selected || typeof selected !== 'object') {
                    return true;
                }
                return resolveRowKey(selected as Record<string, unknown>) !== key;
            });
        } else {
            selectedRows.value = [...selectedRows.value, row];
        }
    }
};

const onCardClick = (payload: CardClickPayload): void => {
    emit('card-click', payload);
};

const onMobileToggleExpand = (row: Record<string, unknown>): void => {
    const key = resolveRowKey(row);
    const next = { ...expandedRowsModel.value };

    if (next[key]) {
        delete next[key];
    } else {
        next[key] = true;
    }

    expandedRowsModel.value = next;
    emit('row-toggle', { data: row, originalEvent: null });
};

const onVisibleColumnsUpdate = (value: string[]): void => {
    visibleColumns.value = value;
};

const onSelectedRowsUpdate = (value: unknown[]): void => {
    if (!props.selectionMode) {
        selectedRows.value = [];
        return;
    }

    selectedRows.value = value;
};

const onExpandedRowsUpdate = (value: Record<number | string, boolean>): void => {
    expandedRowsModel.value = value;
};

const exportTable = async () => {
    if (!tableState.value || !active) {
        return;
    }

    const scoped = resolveScopedRequestFilters({
        columnFilters: tableState.value.filters as Record<string, DataTableFilter>,
        extraFilters: extraFiltersState.value,
        contextFilters: contextFiltersState.value,
    });

    if (!scoped.allowed) {
        return;
    }

    const ticket = exportRequests.begin('export', getRequestContext());
    if (!ticket) {
        return;
    }
    exporting.value = true;

    try {
        const params: Record<string, unknown> = {
            first: tableState.value.first,
            rows: tableState.value.rows,
            filters: scoped.filters,
            global: tableState.value.globalFilter,
            export: 1,
        };

        const sortOrder = tableState.value.sortOrder;
        if (tableState.value.sortField && sortOrder !== undefined && (sortOrder === 1 || sortOrder === -1)) {
            params.sortField = tableState.value.sortField;
            params.sortOrder = sortOrder;
        }

        const response = await apiExport(params, ticket.signal);
        if (!ticket.isCurrent()) {
            return;
        }

        const blob = response.data instanceof Blob ? response.data : new Blob([response.data as BlobPart]);
        const dispositionHeader = response.headers?.['content-disposition'];
        const disposition = Array.isArray(dispositionHeader)
            ? dispositionHeader[0] || ''
            : (dispositionHeader as string | undefined) || '';
        const match = disposition.match(/filename="?([^";]+)"?/i);
        const fileName = match ? decodeURIComponent(match[1]) : 'export.xlsx';

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);

        toast.add({
            severity: 'success',
            summary: 'Başarılı',
            detail: 'Excel dosyası indiriliyor.',
            life: 3000,
        });
    } catch (error: unknown) {
        if (!ticket.isCurrent() || (error instanceof Error && (
            error.name === 'CanceledError' || error.name === 'AbortError'
        ))) {
            return;
        }
        const message = error instanceof Error ? error.message : 'Excel oluşturulurken hata oluştu';
        toast.add({
            severity: 'error',
            summary: 'Export Hatası',
            detail: message,
            life: 4000,
        });
    } finally {
        if (ticket.isCurrent()) {
            exporting.value = false;
        }
        ticket.finish();
    }
};

const getSelectedRows = () => {
    return selectedRows.value;
};

defineExpose({
    refreshData,
    clearFilters,
    exportTable,
    getSelectedRows,
    clearSelection,
});
</script>
