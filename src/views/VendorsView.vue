<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="font-display text-2xl font-bold text-ink dark:text-cream">{{ t('vendors.title') }}</h1>
        <p class="mt-1 text-sm text-stone-600 dark:text-stone-400">
          {{ t('vendors.subtitle') }}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <!-- Export All Ledgers Dropdown -->
        <div class="relative export-all-dropdown hidden md:block">
          <button
            @click="showExportDropdown = !showExportDropdown"
            :disabled="exporting || vendors.length === 0"
            :class="[
              vendors.length > 0 && !exporting ? 'btn-outline' : 'btn-disabled',
              'flex items-center'
            ]"
            :title="t('vendors.exportAllLedgers')"
          >
            <Loader2 v-if="exporting" class="mr-2 h-4 w-4 animate-spin" />
            <Download v-else class="mr-2 h-4 w-4" />
            <span v-if="exporting && exportTotal > 0">
              {{ exportProgress }}/{{ exportTotal }}
            </span>
            <span v-else>{{ t('vendors.exportAllLedgers') }}</span>
            <ChevronDown class="ml-2 h-4 w-4" />
          </button>

          <!-- Export Dropdown Menu -->
          <div v-if="showExportDropdown && !exporting" class="absolute right-0 mt-2 w-48 bg-white dark:bg-ink-3 rounded-md shadow-modal z-10 border border-stone-200 dark:border-ink-4">
            <div class="py-1">
              <button @click="exportAllLedgersCSV(); showExportDropdown = false" class="flex items-center w-full px-4 py-2 text-sm text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-ink-4">
                <FileSpreadsheet class="mr-3 h-4 w-4 text-forest-600 dark:text-forest-400" />
                {{ t('vendors.exportCsv') }}
              </button>
              <button @click="exportAllLedgersPDF(); showExportDropdown = false" class="flex items-center w-full px-4 py-2 text-sm text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-ink-4">
                <FileText class="mr-3 h-4 w-4 text-clay-600 dark:text-clay-400" />
                {{ t('vendors.exportPdf') }}
              </button>
              <button @click="exportAllLedgersTally(); showExportDropdown = false" class="relative flex items-center w-full px-4 py-2 text-sm text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-ink-4">
                <FileText class="mr-3 h-4 w-4 text-amber-600 dark:text-amber-400" />
                {{ t('vendors.exportTallyXml') }}
                <StatusBadge type="beta" position="absolute" />
              </button>
            </div>
          </div>
        </div>
        <button @click="handleAddVendor" :disabled="!canCreateVendor" :class="[
          canCreateVendor ? 'btn-primary' : 'btn-disabled',
          'hidden md:flex items-center'
        ]"
          :title="!canCreateVendor ? t('subscription.banner.freeTierLimitReached') : t('common.keyboardShortcut', { keys: 'Shift+Alt+N' })"
          data-keyboard-shortcut="n">
          <Plus class="mr-2 h-4 w-4" />
          {{ t('vendors.addVendor') }}
        </button>
      </div>
    </div>

    <!-- Search Box -->
    <div class="w-full md:w-96 mb-6" data-tour="search-bar">
      <SearchBox v-model="searchQuery" :placeholder="t('search.vendors')" :search-loading="searchLoading" />
    </div>

    <!-- Loading State: skeleton card grid -->
    <div v-if="vendorsLoading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6" aria-hidden="true">
      <div v-for="i in 6" :key="'skel-' + i" class="card-interactive flex flex-col">
        <!-- Card header: title + meta line -->
        <div class="flex items-start justify-between">
          <div class="flex-1 min-w-0 space-y-2">
            <Skeleton height="1.25rem" width="55%" />
            <Skeleton height="0.875rem" width="40%" />
          </div>
        </div>
        <!-- Stat strip -->
        <div class="mt-auto pt-4 border-t border-stone-200 dark:border-ink-4 flex items-end justify-between gap-4">
          <div class="space-y-1.5">
            <Skeleton height="0.625rem" width="4rem" />
            <Skeleton height="1.5rem" width="4.5rem" />
          </div>
          <div class="space-y-1.5 flex flex-col items-end">
            <Skeleton height="0.625rem" width="3rem" />
            <Skeleton height="1.5rem" width="3.5rem" />
          </div>
        </div>
      </div>
    </div>

    <!-- Vendors Grid -->
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
      <div v-for="vendor in vendors" :key="vendor.id"
        class="card-interactive group flex flex-col"
        @click="viewVendorDetail(vendor.id!)">

        <!-- Card header: title + actions -->
        <div class="flex items-start justify-between">
          <div class="flex-1 min-w-0">
            <h3 class="font-display text-lg font-semibold text-ink dark:text-cream truncate">{{ vendor.contact_person || vendor.name || t('vendors.unnamedVendor') }}</h3>
            <!-- Secondary meta: company name / phone -->
            <div class="mt-1 flex items-center gap-1.5 text-sm text-stone-500 dark:text-stone-400 min-w-0">
              <span v-if="vendor.name && vendor.contact_person" class="truncate">{{ vendor.name }}</span>
              <span v-else-if="vendor.phone" class="flex items-center gap-1 truncate">
                <Phone class="h-3.5 w-3.5 shrink-0" />{{ vendor.phone }}
              </span>
              <span v-else-if="vendor.email" class="truncate">{{ vendor.email }}</span>
            </div>
          </div>

          <!-- Desktop Action Buttons — hover-reveal ghost cluster -->
          <div class="hidden lg:flex items-center gap-0.5 ml-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150" @click.stop>
            <button @click="editVendor(vendor)" :disabled="!canEditDelete" :class="[
              canEditDelete
                ? 'text-stone-400 hover:text-ink dark:text-stone-500 dark:hover:text-cream hover:bg-stone-100 dark:hover:bg-ink-4'
                : 'text-stone-300 dark:text-stone-600 cursor-not-allowed',
              'h-8 w-8 inline-flex items-center justify-center rounded-md transition-colors duration-150'
            ]" :title="t('common.edit')">
              <Edit2 class="h-4 w-4" />
            </button>
            <button @click="deleteVendor(vendor.id!)" :disabled="!canEditDelete" :class="[
              canEditDelete
                ? 'text-stone-400 hover:text-clay-600 dark:text-stone-500 dark:hover:text-clay-400 hover:bg-stone-100 dark:hover:bg-ink-4'
                : 'text-stone-300 dark:text-stone-600 cursor-not-allowed',
              'h-8 w-8 inline-flex items-center justify-center rounded-md transition-colors duration-150'
            ]" :title="t('common.deleteAction')">
              <Trash2 class="h-4 w-4" />
            </button>
          </div>

          <!-- Mobile Dropdown Menu -->
          <div class="lg:hidden">
            <CardDropdownMenu :actions="getVendorActions(vendor)" @action="handleVendorAction(vendor, $event)" />
          </div>
        </div>

        <!-- Tags -->
        <div v-if="vendorTags.get(vendor.id!)?.length" class="mt-3">
          <div class="flex flex-wrap gap-1.5">
            <span v-for="tag in vendorTags.get(vendor.id!)" :key="tag.id"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-stone-100 dark:bg-ink-4 text-stone-700 dark:text-stone-300">
              <span class="h-2 w-2 rounded-[2px] shrink-0" :style="{ backgroundColor: tag.color }"></span>
              {{ tag.name }}
            </span>
          </div>
        </div>

        <!-- Stat strip — bottom-pinned, separated by 1px border -->
        <div class="mt-auto pt-4 border-t border-stone-200 dark:border-ink-4">
          <div class="flex items-end justify-between gap-4">
            <!-- HERO: outstanding (clay when >0, ink when settled) -->
            <div class="flex flex-col gap-0.5">
              <span class="sw-eyebrow text-stone-400 dark:text-stone-500">{{ t('vendors.outstanding') }}</span>
              <span :class="[
                'sw-stat font-mono tabular-nums leading-none',
                getVendorOutstanding(vendor.id!) > 0
                  ? 'text-clay-600 dark:text-clay-400'
                  : 'text-ink dark:text-cream'
              ]">₹{{ getVendorOutstanding(vendor.id!).toLocaleString('en-IN') }}</span>
            </div>
            <!-- SECONDARY: total paid (forest) -->
            <div class="flex flex-col gap-0.5 text-right">
              <span class="sw-eyebrow text-stone-400 dark:text-stone-500">{{ t('vendors.totalPaid') }}</span>
              <span class="font-mono tabular-nums text-base font-semibold text-forest-700 dark:text-forest-400 leading-none">
                ₹{{ getVendorPaid(vendor.id!).toLocaleString('en-IN') }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="vendors.length === 0" class="col-span-full">
        <div class="text-center py-16">
          <Users class="mx-auto h-12 w-12 text-stone-400" />
          <h3 class="font-display mt-4 text-base font-semibold text-ink dark:text-cream">{{ t('vendors.noVendors') }}</h3>
          <p class="mt-1 text-sm text-stone-500 dark:text-stone-400">{{ t('vendors.getStarted') }}</p>
        </div>
      </div>
    </div>

    <!-- Add/Edit Modal -->
    <div v-if="showAddModal || editingVendor"
      class="fixed inset-0 z-60 flex items-end sm:items-center justify-center bg-ink/60"
      @click="closeModal"
      @keydown.esc="closeModal"
      tabindex="-1">
      <div
        class="w-full sm:max-w-lg bg-white dark:bg-ink-3 shadow-modal border border-stone-200 dark:border-ink-4 rounded-t-2xl sm:rounded-xl max-h-[92vh] sm:max-h-[88vh] flex flex-col overflow-hidden"
        @click.stop>
        <!-- Grab handle (mobile only) -->
        <div class="mx-auto mt-3 h-1 w-10 rounded-full bg-stone-300 dark:bg-ink-4 sm:hidden"></div>

        <!-- Sticky header -->
        <div class="sticky top-0 z-10 bg-white dark:bg-ink-3 border-b border-stone-200 dark:border-ink-4 px-5 sm:px-6 py-4 flex items-center gap-3">
          <span class="flex h-9 w-9 flex-none items-center justify-center rounded-md bg-amber-500/15">
            <Users class="h-5 w-5 text-amber-700 dark:text-amber-400" />
          </span>
          <div>
            <p class="sw-eyebrow text-stone-500 dark:text-stone-400">{{ editingVendor ? t('common.edit') : t('common.create') }}</p>
            <h3 class="font-display text-lg font-semibold text-ink dark:text-cream leading-tight">{{ editingVendor ? t('vendors.editVendor') : t('vendors.addVendor') }}</h3>
          </div>
          <button type="button" @click="closeModal" class="ml-auto h-9 w-9 flex items-center justify-center rounded-md text-stone-400 hover:text-ink dark:hover:text-cream hover:bg-stone-100 dark:hover:bg-ink-4 transition-colors" aria-label="Close">
            <X class="h-5 w-5" />
          </button>
        </div>

        <!-- Form wrapping scrollable body + sticky footer -->
        <form @submit.prevent="saveVendor" class="flex flex-col flex-1 overflow-hidden">
          <!-- Scrollable body -->
          <div class="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5">
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('vendors.contactPerson') }}</label>
                <input ref="firstInputRef" v-model="form.contact_person" type="text" class="input mt-1"
                  :placeholder="t('forms.enterContactPerson')" autofocus autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
              </div>

              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('vendors.companyName') }}</label>
                <input v-model="form.name" type="text" class="input mt-1" :placeholder="t('forms.enterCompanyName')" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
              </div>

              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('vendors.paymentDetails') }}</label>
                <textarea v-model="form.payment_details" class="input mt-1" rows="2"
                  :placeholder="t('forms.enterPaymentDetails')" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
              </div>

              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('common.email') }}</label>
                <input v-model="form.email" type="email" class="input mt-1" :placeholder="t('forms.enterEmail')" />
              </div>

              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('common.phone') }}</label>
                <input v-model="form.phone" type="tel" class="input mt-1" :placeholder="t('forms.enterPhone')" />
              </div>

              <div>
                <label class="block text-sm font-medium text-stone-700 dark:text-stone-300">{{ t('common.address') }}</label>
                <textarea v-model="form.address" class="input mt-1" rows="2"
                  :placeholder="t('forms.enterAddress')" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
              </div>

              <!-- Tags -->
              <TagSelector v-model="form.tags" :label="t('tags.vendorTags')" tag-type="specialty"
                :placeholder="t('tags.searchVendorTags')" />
            </div>
          </div>

          <!-- Sticky footer -->
          <div class="sticky bottom-0 bg-white dark:bg-ink-3 border-t border-stone-200 dark:border-ink-4 px-5 sm:px-6 py-4 pb-safe flex gap-3">
            <button type="submit" :disabled="loading" class="flex-1 btn-primary">
              <Loader2 v-if="loading" class="mr-2 h-4 w-4 animate-spin" />
              {{ loading ? (editingVendor ? t('common.updating') : t('common.creating')) : (editingVendor ? t('common.update') : t('common.create')) }}
            </button>
            <button type="button" @click="closeModal" class="flex-1 btn-outline">
              {{ t('common.cancel') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed, nextTick } from 'vue';
import { useEventListener } from '@vueuse/core';
import { useKeyboardShortcutSingle } from '../composables/useKeyboardShortcut';
import { useRouter } from 'vue-router';
import { Users, Plus, Edit2, Trash2, Loader2, Phone, Download, ChevronDown, FileSpreadsheet, FileText, X } from 'lucide-vue-next';
import { useI18n } from '../composables/useI18n';
import { useSubscription } from '../composables/useSubscription';
import { useToast } from '../composables/useToast';
import { useSiteData } from '../composables/useSiteData';
import { useQuickActionModal } from '../composables/useQuickActionModal';
import Skeleton from '../components/Skeleton.vue';
import TagSelector from '../components/TagSelector.vue';
import SearchBox from '../components/SearchBox.vue';
import CardDropdownMenu from '../components/CardDropdownMenu.vue';
import { useVendorSearch } from '../composables/useSearch';
import {
  vendorService,
  deliveryService,
  serviceBookingService,
  paymentService,
  tagService,
  vendorReturnService,
  vendorCreditNoteService,
  paymentAllocationService,
  VendorService,
  type Vendor,
  type Delivery,
  type Payment,
  type VendorReturn,
  type VendorCreditNote,
  type PaymentAllocation,
  type Tag as TagType
} from '../services/pocketbase';
import { DeliveryPaymentCalculator, type DeliveryWithPaymentStatus } from '../services/deliveryUtils';
import { usePermissions } from '../composables/usePermissions';
import StatusBadge from '../components/StatusBadge.vue';
import JSZip from 'jszip';
import {
  generateLedgerPDF,
  getLedgerExportTranslations,
  generateLedgerCSV,
  getLedgerCSVTranslations,
  type LedgerEntry
} from '../services/ledgerExportUtils';
import { TallyXmlExporter } from '../utils/tallyXmlExport';

const { t } = useI18n();
const { checkCreateLimit, isReadOnly } = useSubscription();
const { success, error } = useToast();
const { canDelete } = usePermissions();

const router = useRouter();

// Search functionality
const { searchQuery, loading: searchLoading, results: searchResults } = useVendorSearch();

// Use site data management
const { data: vendorsData, loading: vendorsLoading, reload: reloadVendors } = useSiteData(
  async () => await vendorService.getAll()
);

const { data: deliveriesData } = useSiteData(
  async () => await deliveryService.getAll()
);

const { data: serviceBookingsData } = useSiteData(
  async () => await serviceBookingService.getAll()
);

const { data: paymentsData } = useSiteData(
  async () => await paymentService.getAll()
);

const { data: allTagsData } = useSiteData(
  async () => await tagService.getAll()
);

// Computed properties from useSiteData
const vendors = computed(() => searchQuery.value.trim() ? searchResults.value : (vendorsData.value || []));
const deliveries = computed(() => deliveriesData.value || []);
const serviceBookings = computed(() => serviceBookingsData.value || []);
const payments = computed(() => paymentsData.value || []);
const vendorTags = ref<Map<string, TagType[]>>(new Map());
const showAddModal = ref(false);
const editingVendor = ref<Vendor | null>(null);
const loading = ref(false);
const exporting = ref(false);
const showExportDropdown = ref(false);
const exportProgress = ref(0);
const exportTotal = ref(0);

const firstInputRef = ref<HTMLInputElement>();

const canCreateVendor = computed(() => {
  return !isReadOnly.value && checkCreateLimit('vendors');
});

const canEditDelete = computed(() => {
  return !isReadOnly.value && canDelete.value;
});

const form = reactive({
  contact_person: '',
  name: '',
  payment_details: '',
  email: '',
  phone: '',
  address: '',
  tags: [] as string[]
});

// Computed once per data change; each vendor card reads its balance more than once per render.
const outstandingByVendor = computed(() => new Map(
  vendors.value.map(vendor => [
    vendor.id!,
    VendorService.calculateOutstandingFromData(
      vendor.id!,
      deliveries.value,
      serviceBookings.value,
      payments.value
    )
  ])
));

const getVendorOutstanding = (vendorId: string) => outstandingByVendor.value.get(vendorId) ?? 0;

const getVendorPaid = (vendorId: string) => {
  return VendorService.calculateTotalPaidFromData(vendorId, payments.value || []);
};

const viewVendorDetail = (vendorId: string) => {
  try {
    router.push(`/vendors/${vendorId}`);
  } catch (error) {
    console.error('Navigation error:', error);
  }
};

// Watch for changes in vendors and tags to update tag mapping
const updateVendorTags = () => {
  if (vendors.value && allTagsData.value) {
    const tagMap = new Map<string, TagType[]>();
    for (const vendor of vendors.value) {
      if (vendor.tags && vendor.tags.length > 0) {
        const vendorTagObjects = allTagsData.value.filter(tag => vendor.tags!.includes(tag.id!));
        tagMap.set(vendor.id!, vendorTagObjects);
      }
    }
    vendorTags.value = tagMap;
  }
};

// Watch for data changes to update tags
const watchForTagUpdates = () => {
  if (vendors.value && allTagsData.value) {
    updateVendorTags();
  }
};

const reloadAllData = async () => {
  await reloadVendors();
  // Other data will be reloaded automatically by useSiteData
};

const getVendorActions = (_vendor: Vendor) => {
  return [
    {
      key: 'edit',
      label: t('common.edit'),
      icon: Edit2,
      variant: 'default' as const,
      disabled: !canEditDelete
    },
    {
      key: 'delete',
      label: t('common.deleteAction'),
      icon: Trash2,
      variant: 'danger' as const,
      disabled: !canEditDelete
    }
  ];
};

const handleVendorAction = (vendor: Vendor, action: string) => {
  switch (action) {
    case 'edit':
      editVendor(vendor);
      break;
    case 'delete':
      deleteVendor(vendor.id!);
      break;
  }
};

const handleAddVendor = async () => {
  if (!canCreateVendor) {
    error(t('subscription.banner.freeTierLimitReached'));
    return;
  }
  showAddModal.value = true;
  await nextTick();
  firstInputRef.value?.focus();
};

const saveVendor = async () => {
  // Validation: require either contact_person or name
  if (!form.contact_person.trim() && !form.name.trim()) {
    error('Please provide either a contact person or company name');
    return;
  }

  loading.value = true;
  try {
    if (editingVendor.value) {
      await vendorService.update(editingVendor.value.id!, form);
      success(t('messages.updateSuccess', { item: t('common.vendor') }));
    } else {
      if (!checkCreateLimit('vendors')) {
        error(t('subscription.banner.freeTierLimitReached'));
        return;
      }
      await vendorService.create(form);
      success(t('messages.createSuccess', { item: t('common.vendor') }));
      // Usage is automatically incremented by PocketBase hooks
    }
    await reloadAllData();
    closeModal();
  } catch (err) {
    console.error('Error saving vendor:', err);
    error(t('messages.error'));
  } finally {
    loading.value = false;
  }
};

const editVendor = async (vendor: Vendor) => {
  editingVendor.value = vendor;
  Object.assign(form, {
    contact_person: vendor.contact_person || '',
    name: vendor.name || '',
    payment_details: vendor.payment_details || '',
    email: vendor.email || '',
    phone: vendor.phone || '',
    address: vendor.address || '',
    tags: vendor.tags ? [...vendor.tags] : []
  });
  await nextTick();
  if (typeof firstInputRef.value?.focus === 'function') firstInputRef.value.focus();
};

const deleteVendor = async (id: string) => {
  if (!canEditDelete) {
    error(t('subscription.banner.freeTierLimitReached'));
    return;
  }
  if (confirm(t('messages.confirmDelete', { item: t('common.vendor') }))) {
    try {
      await vendorService.delete(id);
      success(t('messages.deleteSuccess', { item: t('common.vendor') }));
      await reloadAllData();
      // Usage is automatically decremented by PocketBase hooks
    } catch (err) {
      console.error('Error deleting vendor:', err);
      error(t('messages.error'));
    }
  }
};


const closeModal = () => {
  showAddModal.value = false;
  editingVendor.value = null;
  Object.assign(form, {
    contact_person: '',
    name: '',
    payment_details: '',
    email: '',
    phone: '',
    address: '',
    tags: []
  });
};

// Helper function to build ledger entries for a single vendor
const buildVendorLedgerEntries = (
  _vendorId: string,
  vendorDeliveries: Delivery[],
  vendorPayments: Payment[],
  vendorReturns: VendorReturn[],
  vendorCreditNotes: VendorCreditNote[],
  allPaymentAllocations: PaymentAllocation[]
): LedgerEntry[] => {
  // Enhance deliveries with payment status
  const enhancedDeliveries = DeliveryPaymentCalculator.enhanceDeliveriesWithPaymentStatus(
    vendorDeliveries,
    allPaymentAllocations.filter((pa: PaymentAllocation) =>
      vendorDeliveries.some((d: Delivery) => d.id === pa.delivery)
    )
  );

  const entries: LedgerEntry[] = [];

  // Add delivery entries (debits)
  enhancedDeliveries.forEach((delivery: DeliveryWithPaymentStatus) => {
    let particulars = `${t('vendors.delivery')} #${delivery.id?.slice(-6) || t('vendors.unknown')}`;
    if (delivery.delivery_reference) {
      particulars = `Invoice: ${delivery.delivery_reference}`;
    }

    entries.push({
      date: delivery.delivery_date,
      particulars,
      reference: delivery.delivery_reference || '',
      debit: delivery.total_amount,
      credit: 0,
      runningBalance: 0
    });
  });

  // Add return entries (credit note or refund)
  vendorReturns.forEach((returnItem: VendorReturn) => {
    if (returnItem.status === 'completed' || returnItem.status === 'refunded') {
      if (returnItem.processing_option === 'credit_note') {
        entries.push({
          date: returnItem.completion_date || returnItem.return_date,
          particulars: `Credit Note for Return #${returnItem.id?.slice(-6)}`,
          reference: `RET-${returnItem.id?.slice(-6)}`,
          debit: 0,
          credit: returnItem.total_return_amount,
          runningBalance: 0
        });
      } else if (returnItem.processing_option === 'refund') {
        entries.push({
          date: returnItem.completion_date || returnItem.return_date,
          particulars: `Goods Returned #${returnItem.id?.slice(-6)}`,
          reference: `RET-${returnItem.id?.slice(-6)}`,
          debit: 0,
          credit: returnItem.total_return_amount,
          runningBalance: 0
        });
      }
    }
  });

  // Add standalone credit notes (not related to returns)
  vendorCreditNotes.forEach((creditNote: VendorCreditNote) => {
    const isReturnRelated = vendorReturns.some((returnItem: VendorReturn) =>
      returnItem.processing_option === 'credit_note' &&
      returnItem.reason === creditNote.reason &&
      returnItem.total_return_amount === creditNote.credit_amount
    );

    if (creditNote.credit_amount > 0 && !isReturnRelated) {
      entries.push({
        date: creditNote.issue_date,
        particulars: `${t('vendors.creditNoteIssued')} - ${creditNote.reason || ''}`,
        reference: creditNote.reference || `CN-${creditNote.id?.slice(-6)}`,
        debit: 0,
        credit: creditNote.credit_amount,
        runningBalance: 0
      });
    }
  });

  // Add payment entries (credits)
  vendorPayments.forEach((payment: Payment) => {
    entries.push({
      date: payment.payment_date,
      particulars: `${t('vendors.paymentMade')} - ${payment.reference || t('common.payment')}`,
      reference: payment.reference || '',
      debit: 0,
      credit: payment.amount,
      runningBalance: 0
    });
  });

  // Sort entries by date
  entries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Calculate running balance (Debit increases balance, Credit decreases balance)
  let runningBalance = 0;
  entries.forEach(entry => {
    runningBalance += entry.debit - entry.credit;
    entry.runningBalance = runningBalance;
  });

  return entries;
};

// Helper to sanitize filename
const sanitizeFilename = (name: string): string => {
  return name.replace(/[^a-zA-Z0-9_\-\s]/g, '').replace(/\s+/g, '_').substring(0, 50);
};

// Export all vendor ledgers as CSV files in a ZIP
const exportAllLedgersCSV = async () => {
  if (vendors.value.length === 0) return;

  exporting.value = true;
  exportProgress.value = 0;
  exportTotal.value = vendors.value.length;

  try {
    const zip = new JSZip();

    // Load all data needed for ledger entries
    const [allPaymentAllocations, allReturns, allCreditNotes] = await Promise.all([
      paymentAllocationService.getAll(),
      vendorReturnService.getAll(),
      vendorCreditNoteService.getAll()
    ]);

    let filesCreated = 0;

    // Process each vendor
    for (const vendor of vendors.value) {
      const vendorId = vendor.id!;
      const vendorName = vendor.contact_person || vendor.name || t('common.unnamedVendor');

      // Filter data for this vendor
      const vendorDeliveries = deliveries.value.filter((d: Delivery) => d.vendor === vendorId);
      const vendorPayments = payments.value.filter((p: Payment) => p.vendor === vendorId);
      const vendorReturns = allReturns.filter((r: VendorReturn) => r.vendor === vendorId);
      const vendorCreditNotes = allCreditNotes.filter((cn: VendorCreditNote) => cn.vendor === vendorId);

      const entries = buildVendorLedgerEntries(
        vendorId,
        vendorDeliveries,
        vendorPayments,
        vendorReturns,
        vendorCreditNotes,
        allPaymentAllocations
      );

      if (entries.length > 0) {
        // Use shared CSV generation utility
        const csvContent = generateLedgerCSV({
          vendorName,
          entries,
          openingBalance: 0,
          hasOpeningBalance: false,
          translations: getLedgerCSVTranslations(t)
        });
        const filename = `${sanitizeFilename(vendorName)}_Ledger.csv`;
        zip.file(filename, csvContent);
        filesCreated++;
      }

      exportProgress.value++;
    }

    if (filesCreated === 0) {
      error(t('vendors.noLedgerEntries'));
      return;
    }

    // Generate and download ZIP
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(zipBlob);
    link.setAttribute('href', url);
    link.setAttribute('download', `All_Vendor_Ledgers_CSV_${new Date().toISOString().split('T')[0]}.zip`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    success(t('vendors.exportAllLedgersSuccess'));
  } catch (err) {
    console.error('Error exporting all ledgers:', err);
    error(t('messages.error'));
  } finally {
    exporting.value = false;
    exportProgress.value = 0;
    exportTotal.value = 0;
  }
};

// Export all vendor ledgers as PDF files in a ZIP
const exportAllLedgersPDF = async () => {
  if (vendors.value.length === 0) return;

  exporting.value = true;
  exportProgress.value = 0;
  exportTotal.value = vendors.value.length;

  try {
    const zip = new JSZip();

    // Load all data needed for ledger entries
    const [allPaymentAllocations, allReturns, allCreditNotes] = await Promise.all([
      paymentAllocationService.getAll(),
      vendorReturnService.getAll(),
      vendorCreditNoteService.getAll()
    ]);

    let filesCreated = 0;

    // Process each vendor
    for (const vendor of vendors.value) {
      const vendorId = vendor.id!;
      const vendorName = vendor.contact_person || vendor.name || t('common.unnamedVendor');

      // Filter data for this vendor
      const vendorDeliveries = deliveries.value.filter((d: Delivery) => d.vendor === vendorId);
      const vendorPayments = payments.value.filter((p: Payment) => p.vendor === vendorId);
      const vendorReturns = allReturns.filter((r: VendorReturn) => r.vendor === vendorId);
      const vendorCreditNotes = allCreditNotes.filter((cn: VendorCreditNote) => cn.vendor === vendorId);

      const entries = buildVendorLedgerEntries(
        vendorId,
        vendorDeliveries,
        vendorPayments,
        vendorReturns,
        vendorCreditNotes,
        allPaymentAllocations
      );

      if (entries.length > 0) {
        // Use shared PDF generation utility
        const doc = await generateLedgerPDF({
          vendorName,
          contactPerson: vendor.contact_person,
          entries,
          openingBalance: 0,
          hasOpeningBalance: false,
          translations: getLedgerExportTranslations(t)
        });

        const pdfBlob = doc.output('blob');
        const filename = `${sanitizeFilename(vendorName)}_Ledger.pdf`;
        zip.file(filename, pdfBlob);
        filesCreated++;
      }

      exportProgress.value++;
    }

    if (filesCreated === 0) {
      error(t('vendors.noLedgerEntries'));
      return;
    }

    // Generate and download ZIP
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(zipBlob);
    link.setAttribute('href', url);
    link.setAttribute('download', `All_Vendor_Ledgers_PDF_${new Date().toISOString().split('T')[0]}.zip`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    success(t('vendors.exportAllLedgersSuccess'));
  } catch (err) {
    console.error('Error exporting all ledgers as PDF:', err);
    error(t('messages.error'));
  } finally {
    exporting.value = false;
    exportProgress.value = 0;
    exportTotal.value = 0;
  }
};

// Export all vendor ledgers as Tally XML files in a ZIP
const exportAllLedgersTally = async () => {
  if (vendors.value.length === 0) return;

  exporting.value = true;
  exportProgress.value = 0;
  exportTotal.value = vendors.value.length;

  try {
    const zip = new JSZip();

    // Load all data needed for ledger entries
    const [allPaymentAllocations, allReturns, allCreditNotes] = await Promise.all([
      paymentAllocationService.getAll(),
      vendorReturnService.getAll(),
      vendorCreditNoteService.getAll()
    ]);

    let filesCreated = 0;

    // Process each vendor
    for (const vendor of vendors.value) {
      const vendorId = vendor.id!;
      const vendorName = vendor.contact_person || vendor.name || t('common.unnamedVendor');

      // Filter data for this vendor
      const vendorDeliveries = deliveries.value.filter((d: Delivery) => d.vendor === vendorId);
      const vendorPayments = payments.value.filter((p: Payment) => p.vendor === vendorId);
      const vendorReturns = allReturns.filter((r: VendorReturn) => r.vendor === vendorId);
      const vendorCreditNotes = allCreditNotes.filter((cn: VendorCreditNote) => cn.vendor === vendorId);

      const entries = buildVendorLedgerEntries(
        vendorId,
        vendorDeliveries,
        vendorPayments,
        vendorReturns,
        vendorCreditNotes,
        allPaymentAllocations
      );

      if (entries.length > 0) {
        // Use shared TallyXmlExporter utility
        const ledgerData = TallyXmlExporter.prepareLedgerData(
          vendor,
          vendorDeliveries,
          vendorPayments,
          vendorCreditNotes,
          [], // No credit note usages needed for bulk export
          vendorReturns
        );
        const xmlContent = TallyXmlExporter.generateVendorLedgerXml(ledgerData, {
          companyName: 'SiteWise Construction',
          periodFrom: '01-04-2024',
          periodTo: '31-03-2025',
          includeNarration: true,
          includeVoucherNumber: true
        });
        const filename = `${sanitizeFilename(vendorName)}_Ledger.xml`;
        zip.file(filename, xmlContent);
        filesCreated++;
      }

      exportProgress.value++;
    }

    if (filesCreated === 0) {
      error(t('vendors.noLedgerEntries'));
      return;
    }

    // Generate and download ZIP
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(zipBlob);
    link.setAttribute('href', url);
    link.setAttribute('download', `All_Vendor_Ledgers_Tally_${new Date().toISOString().split('T')[0]}.zip`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    success(t('vendors.exportAllLedgersSuccess'));
  } catch (err) {
    console.error('Error exporting all ledgers as Tally XML:', err);
    error(t('messages.error'));
  } finally {
    exporting.value = false;
    exportProgress.value = 0;
    exportTotal.value = 0;
  }
};

const handleQuickAction = async () => {
  showAddModal.value = true;
  await nextTick();
  firstInputRef.value?.focus();
};

// Site change is handled automatically by useSiteData

// Keyboard shortcut for adding new vendor (Shift+Alt+N)
useKeyboardShortcutSingle('n', handleAddVendor, { shiftKey: true, altKey: true });

// Event listeners using @vueuse/core
useQuickActionModal(handleQuickAction);

// Handle click outside to close export dropdown
const handleClickOutside = (event: MouseEvent) => {
  const target = event.target as HTMLElement;
  if (showExportDropdown.value && !target.closest('.export-all-dropdown')) {
    showExportDropdown.value = false;
  }
};
useEventListener(document, 'click', handleClickOutside);

onMounted(() => {
  // Data loading is handled automatically by useSiteData
  // Set up watchers for tag updates
  setTimeout(watchForTagUpdates, 100);
});

// Watch for changes in vendors and tags to update mapping
computed(() => {
  watchForTagUpdates();
  return null;
});
</script>