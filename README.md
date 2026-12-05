# @zyd-labs/datatable-kit

PrimeVue 4 + Tailwind 4 tabanlı projeler için yeniden kullanılabilir DataTable paketi. Backend tarafında `zyd-labs/laravel-datatable-kit` ile aynı sözleşmeyi takip eder ve `{ data, total }` yapısında yanıt bekler.

## Dokümantasyon

- Detaylı kullanım dokümanı: [`docs/KULLANIM.md`](docs/KULLANIM.md)

## Özellikler

- `BaseDataTable` bileşeni: Sunucu tarafı pagination/sort/filter için hazır şablon.
- Tablo ve kart sunumu aynı store state’ini paylaşır (`viewMode="table" | "cards"`).
- Adaptive mobil mod (`responsive-mode="adaptive"`): aynı state modeli ile kart listesi sunumu.
- `useDatatable` composable: Datatable backend sözleşmesine uygun GET & export çağrılarını basitleştirir.
- Pinia `useDatatableStore`: Tablolar arası durum yönetimi (`first`, `rows`, `filters`, `sortField` vb.).
- Http adapter katmanı: Projeye özel axios/fetch wrapper’ınızı kolayca bağlayın.
- TypeScript desteği: `ColumnDef`, `DataTableLoadResult`, `DataViewMode`, `ColumnCardConfig`, `ColumnMobileConfig`, `DataTableState`, `ControlledSort`, `DataTableRowClassResolver` vb. tipler.
- `controlledFilters` / `extraFilters` / `contextFilters` / `controlledSort` / `rowClass`: dışarıdan filtre ve satır özelleştirmesi, tabloyu yeniden kurmadan.
- `loaded` event: Başarılı veri yüklemesinden sonra `{ data, total, meta? }` payload’ı ile tetiklenir.

## Kurulum

Paket `dist` üretmez. `exports` doğrudan `src/index.ts` ve Vue kaynak dosyalarına işaret eder; Vite tüketicileri Git bağımlılığından doğrudan derler.

```bash
npm install git+https://github.com/zyd-labs/datatable-kit-frontend.git#<COMMIT_SHA>
# veya pnpm / yarn eşdeğerleri
```

`package.json` içinde git dependency olarak eklediğinizde Vite alias kullanmanıza gerek kalmadan `@zyd-labs/datatable-kit` üzerinden erişebilirsiniz. Branch HEAD yerine commit SHA sabitleyin.

## Http İstemcisini Kaydetme

Paket dahili olarak http istemcisi barındırmaz; mevcut axios instance’ınızı veya alternatifinizi kaydetmeniz gerekir. Uygulama bootstrap aşamasında bir kere çağırmanız yeterli.

```ts
// resources/js/plugins/datatable.ts
import { registerDatatableHttpClient } from "@zyd-labs/datatable-kit";
import { http } from "@/services/http"; // axios instance

export function installDatatableHttpClient(): void {
  registerDatatableHttpClient({
    get: (url, config) => http.get(url, config),
  });
}
```

```ts
// resources/js/main.ts
import { installDatatableHttpClient } from "./plugins/datatable";

installDatatableHttpClient();
```

Bu sayede interceptor, auth header ve hata yönetimi projenizde tanımlandığı şekilde çalışmaya devam eder.

İsteğe bağlı `getRequestContext(url)` adaptör metodu `{ allowed, signal? }` döndürebilir.
`allowed` false olduğunda tablo yeni istek başlatmaz; `signal` iptal edildiğinde
bekleyen yükleme veya export sonucu uygulanmaz. Adaptör bu metodu sağlamazsa
mevcut davranış korunur. Aynı tablo durumuna ait eşzamanlı yüklemeler tekilleştirilir.

## Kullanım

### BaseDataTable

```vue
<template>
  <BaseDataTable
    table-key="users"
    endpoint="/users"
    :columns="columns"
    :global-filter-fields="['name', 'email']"
    default-sort-field="created_at"
    :default-sort-order="-1"
  />
</template>

<script setup lang="ts">
import { BaseDataTable } from "@zyd-labs/datatable-kit";
import type { ColumnDef } from "@zyd-labs/datatable-kit";

const columns: ColumnDef[] = [
  {
    field: "name",
    header: "Ad Soyad",
    sortable: true,
    filter: true,
    dataType: "text",
  },
  {
    field: "email",
    header: "E-posta",
    sortable: true,
    filter: true,
    dataType: "text",
  },
  {
    field: "created_at",
    header: "Kayıt Tarihi",
    sortable: true,
    filter: true,
    dataType: "date",
  },
];
</script>
```

### Composable / Store

```ts
import { useDatatable } from "@zyd-labs/datatable-kit";

const { fetchData, exportData } = useDatatable("/users");

const result = await fetchData({
  first: 0,
  rows: 25,
  filters: {
    name: {
      operator: "and",
      constraints: [{ matchMode: "contains", value: "Ali" }],
    },
  },
});

console.log(result.data, result.total);
```

## Sütun & Filtre Konfigürasyonu

- `filter` alanı `boolean` ya da detaylı ayar gerektiren durumlarda obje olarak verilebilir.
- `defaultFilter` ile tablo ilk açıldığında uygulanan varsayılan filtreyi belirleyebilirsiniz.
- `controlledFilters` kolon filtrelerini tabloyu yeniden kurmadan günceller. Genel arama korunur.
- `extraFilters` kolon listesinde olmayan backend filtrelerini istekte tutar.
- `contextFilters` zorunlu (mandatory) kapsam filtreleridir:
  - List/export isteklerine uygulanır; çakışan kolon/`extraFilters`/`controlledFilters` anahtarlarını ezer.
  - Context anahtarları (`resolveFilterKey` alias’ları dahil) chip/count, desktop/mobile filter kontrolleri, kullanıcı filter state’i ve `filter-change` payload’ından çıkarılır. Kolon görüntüleme, sort ve card metadata korunur; orijinal `ColumnDef` mutate edilmez.
  - Explicit ama boş/geçersiz context constraint’leri isteği sessizce genişletmek yerine list/export’u bloklar. Prop yoksa veya `{}` ise önceki unscoped davranış korunur.
  - Context değişince list/export iptal edilir; data/total/selection/expanded temizlenir; pagination sıfırlanır; yalnızca geçerli context ile fetch yapılır.
  - Clear-all, tekil kaldırma, sort, search ve pagination boyunca context korunur; persist edilen kullanıcı filter state’ine yazılmaz.
- İstek birleşim önceliği: `columnFilters` → `extraFilters` → `contextFilters` (son yazan kazanır).
- `controlledSort` dışarıdan sıralamayı, filtreyle aynı güncellemede değiştirir.
- `rowClass` satır ve kart görünümüne sınıf verir.
- `render` ile Vue bileşeni veya fonksiyon referansı sağlayarak hücreyi özelleştirebilirsiniz.

```vue
<BaseDataTable
  table-key="tenant-installments"
  endpoint="/installments"
  :columns="columns"
  :controlled-filters="quickFilters"
  :extra-filters="backendOnlyFilters"
  :context-filters="scopeFilters"
  :controlled-sort="sort"
  :row-class="(row) => row.is_overdue ? 'row-overdue' : undefined"
/>
```

```ts
// Örnek: route/tenant kapsamı — kullanıcı UI’de görmez/düzenleyemez, istekte her zaman gider
const scopeFilters = computed(() => ({
  tenant_id: {
    operator: "and",
    constraints: [{ matchMode: "equals", value: route.params.tenantId }],
  },
}));
```

```ts
const columns: ColumnDef[] = [
  {
    field: "status",
    header: "Durum",
    dataType: "boolean",
    filter: {
      filterType: "select",
      filterOptions: [
        { label: "Aktif", value: 1 },
        { label: "Pasif", value: 0 },
      ],
    },
    render: (row) => (row.status ? "Aktif" : "Pasif"),
  },
];
```

### Çoklu Seçim (Multi-Select) Filtresi

```ts
const columns: ColumnDef[] = [
  {
    field: "status",
    header: "Durum",
    dataType: "multi-select",
    filter: {
      filterType: "multi-select",
      filterOptions: [
        { label: "Açık", value: "open" },
        { label: "Kapalı", value: "closed" },
      ],
      operator: "and",
      showOperator: false,
      showMatchModes: false,
      maxSelectedLabels: 3,
      placeholder: "Durum seç",
    },
  },
];
```

`matchMode` otomatik olarak `FilterMatchMode.IN` değerine ayarlanır ve seçilen değerler backend’e dizi olarak gönderilir. Böylece PrimeVue filtre formatını koruyarak çoklu seçim ile filtreleme yapılabilir.

## View Mode (Tablo / Kart)

Sunum (`table` / `cards`) ile veri durumu ayrıdır. Kart görünümü yeni bir fetch/filter/sort sistemi açmaz; `useDatatableStore` içindeki `first`, `rows`, `total`, `filters`, `globalFilter`, `sortField`, `sortOrder`, `loading` aynen kullanılır.

```ts
type DataViewMode = 'table' | 'cards'
```

| Effective view | `responsiveMode` | Sonuç |
| --- | --- | --- |
| `table` (varsayılan) | `table` (varsayılan) | Her viewport’ta tablo |
| `table` | `adaptive` | Desktop tablo, breakpoint altında kart |
| `cards` | herhangi | Her viewport’ta kart |

`viewMode` verilmişse component **controlled** çalışır. Verilmemişse **uncontrolled** çalışır; başlangıç `defaultViewMode` (varsayılan `'table'`) ile belirlenir. `v-model:view-mode` controlled kullanımdır.

```vue
<!-- Controlled -->
<BaseDataTable v-model:view-mode="viewMode" show-view-toggle />

<!-- Uncontrolled -->
<BaseDataTable default-view-mode="cards" show-view-toggle />
```

Static `:view-mode="'cards'"` controlled’dır: toggle `update:viewMode` emit eder, parent değeri değiştirmezse görünüm cards kalır.

`viewMode="cards"` (veya uncontrolled `default-view-mode="cards"` sonucu) sunumda `responsiveMode`’dan önceliklidir. Görünüm tercihi pakette `localStorage`’a yazılmaz.

`showViewToggle`, **adaptive mobil kart zorlaması** sırasında gizlenir: o durumda tablo sunumu yoktur. Desktop’ta ve `responsiveMode="table"` iken tablo ↔ kart geçişi çalışır.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
    BaseDataTable,
    type ColumnDef,
    type DataViewMode,
} from '@zyd-labs/datatable-kit'

const viewMode = ref<DataViewMode>('cards')

const columns: ColumnDef[] = [
    {
        field: 'asset_display',
        header: 'Kayıt',
        sortable: true,
        card: { role: 'title', order: 1 },
    },
    {
        field: 'customer_name',
        header: 'Müşteri',
        card: { role: 'subtitle', order: 2 },
    },
    {
        field: 'status',
        header: 'Durum',
        card: { role: 'badge', order: 3 },
    },
    {
        field: 'active_work',
        header: 'Aktif İş',
        card: { role: 'meta', order: 4 },
    },
]
</script>

<template>
    <BaseDataTable
        v-model:view-mode="viewMode"
        table-key="operations"
        endpoint="/operations"
        :columns="columns"
        show-view-toggle
        card-layout="list"
    >
        <template #card="{ data }">
            <!-- custom operational card -->
        </template>
    </BaseDataTable>
</template>
```

### Kart layout

- `cardLayout`: `'list'` (varsayılan, tek sütun) veya `'grid'` (`auto-fit` + `cardMinWidth`)
- `cardMinWidth`: grid için minimum kart genişliği, varsayılan `320`
- `cardGap`: kartlar arası boşluk (px), varsayılan `12`
- `showViewToggle`: tablo/kart ikon düğmesi (`pi-list` / `pi-th-large`). `responsiveMode="adaptive"` ve mobil viewport’ta gösterilmez.
- `cardClickable`: kart gövdesini tıklanabilir yapar ve erişilebilir “Kaydı aç” düğmesi gösterir. Varsayılan `false`. `@card-click` listener’ı bu davranışı değiştirmez.

Grid, uygulama-özel kolon sayısı hardcode etmez:

```css
grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--card-min-width)), 1fr));
```

### Kart sütun meta

`column.card` yoksa `column.mobile` kullanılır. Explicit `title` yoksa ilk **rolü olmayan** uygun kolon `title`, diğer rolesüz kolonlar `meta` olur. İlk kolon `badge` ise title bir sonraki rolesüz kolona kayar. Tüm uygun kolonların explicit (title olmayan) rolü varsa title uydurulmaz.

```ts
card?: {
  visible?: boolean
  role?: 'title' | 'subtitle' | 'meta' | 'badge'
  order?: number
  label?: string
}
```

Kart görünürlüğü `card.visible` → `mobile.visible` → `column.visible !== false` sırasıyla çözülür. Desktop MultiSelect ile gizlenen sütunlar kart layout’unu bozmaz.

### Slot’lar

- `#card="{ data, index, selected, expanded, columns, toggleSelection, toggleExpand }"` — kanonik özel kart
- `#mobile-card` — uyumluluk alias’ı (`#card` yoksa kullanılır)
- `#header-actions`, `#actions`, `#expansion`, `#empty` — tablo ile aynı sözleşmeler

`@card-click` payload: `{ data, originalEvent }`. Seçim ile kart tıklama ayrıdır.

```vue
<BaseDataTable
    card-clickable
    @card-click="openRecord"
/>
```

- `cardClickable=false` (varsayılan): kart presentation container’dır; focusable değildir; “Kaydı aç” düğmesi yoktur.
- `cardClickable=true`: non-interactive gövdeye mouse click `card-click` üretir; footer’da gerçek `Kaydı aç` button vardır (klavye native button davranışı).
- `@card-click` listener varlığı component davranışını **değiştirmez**. Event yalnızca `cardClickable` ve kullanıcı etkileşimiyle üretilir.
- Checkbox, aksiyon, expand, link, `summary`, `contenteditable` ve diğer native/ARIA odaklanabilir kontroller gövde `card-click` üretmez. “Kaydı aç” kendi handler’ı ile aynı eventi emit eder.

## Responsive / Mobile Mode

`responsiveMode` varsayılanı `"table"` olduğundan mevcut kurulumlar yükseltme sonrası davranış değiştirmez.

```vue
<BaseDataTable
  table-key="users"
  endpoint="/users"
  :columns="columns"
  responsive-mode="adaptive"
  :mobile-breakpoint="768"
/>
```

Adaptive modda breakpoint üstünde mevcut DataTable, altında mobil kart listesi render edilir. İkisi aynı store state’ini (`first`, `rows`, `filters`, `sortField`, `sortOrder`, `globalFilter`) kullanır.

### Mobil sütun meta

```ts
const columns: ColumnDef[] = [
  {
    field: "name",
    header: "Ad Soyad",
    mobile: { role: "title", order: 1 },
  },
  {
    field: "email",
    header: "E-posta",
    mobile: { role: "subtitle", order: 2 },
  },
  {
    field: "status",
    header: "Durum",
    render: StatusBadge,
    mobile: { role: "badge", order: 3 },
  },
  {
    field: "city",
    header: "Şehir",
    mobile: { role: "meta", label: "Şehir", order: 4 },
  },
];
```

### Özel mobil kart (uyumluluk)

Yeni kod için `#card` kullanın. `#mobile-card` adaptive mobil ve kart sunumunda `#card` yoksa alias olarak çalışmaya devam eder.

```vue
<BaseDataTable
  table-key="vehicles"
  endpoint="/vehicles"
  :columns="columns"
  responsive-mode="adaptive"
>
  <template #mobile-card="{ data }">
    <div>
      <strong>{{ data.plate }}</strong>
      <div>{{ data.brand }} {{ data.model }}</div>
    </div>
  </template>

  <template #actions="{ data }">
    <!-- mevcut actions slot aynı şekilde çalışır -->
  </template>
</BaseDataTable>
```

Detaylar: [`docs/KULLANIM.md`](docs/KULLANIM.md)

## Export Akışı

`BaseDataTable` içindeki “Excel indir” butonu, backend’den `responseType: 'blob'` ile gelen yanıtı otomatik indirir. Backend tarafında `Content-Disposition` başlığına dosya adını ekleyerek istemciye iletebilirsiniz.

## Geliştirme

Monorepo yaklaşımı kullanıyorsanız:

```bash
cd packages/datatable-kit
npm install
npm run build
```

Tiplerin doğru çözümlenebilmesi için proje kök `tsconfig.json` içinde `@zyd-labs/datatable-kit` alias’ının `packages/datatable-kit/src` klasörünü göstermesi yeterlidir.
