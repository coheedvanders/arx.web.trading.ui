<template>
  <aside class="sidebar">
    <div class="text-xs px-sm menu-title mb-sm" >
        <label>Volatile Symbols</label>
    </div>
    <VolatileSymbolScannerComponent />
    
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DropdownComponent from '../shared/form/DropdownComponent.vue';
import { MetadataClient, NavigationMetadata, NavigationSectionItemMetadata } from '@/services/MetadataExpoService';
import httpClient from '@/services/AxiosClient';
import { useNavigationStore } from '@/stores/navigationStore';
import { RouterLink, useRoute } from 'vue-router'
import router from '@/router';
import { CommonHelperUtility } from '@/utility/CommonHelperUtility';
import VolatileSymbolScannerComponent from '../trading/VolatileSymbolScannerComponent.vue';

const route = useRoute()

const navigationStore = useNavigationStore();

const selectedOption = ref(0)
const dropdownOptions = ref<{ label: string, value: number, object: any }[]>([])

const isHome = computed(() => route.path === '/')
const metadataClient = new MetadataClient(import.meta.env.VITE_API_METADATA_EXPO_URI, httpClient)


onMounted(async () => {
  await navigationStore.loadNavigations();
  
  await initializeNavigation();
  
  if(navigationStore.selectedNavitagionId){
    selectedOption.value = navigationStore.selectedNavitagionId!;
    await handleNavigationChange();
  }
})

const isActiveNav = (item: NavigationSectionItemMetadata) => {
  return route.query.source_nav === item.guid;
};

const selectDefaultNavigation = () => {
  
}

const routeLink = (item: NavigationSectionItemMetadata) => {
  if (item.entityName) {
    return {
      path: `/${navigationStore.selectedNavigation?.internalName}/${item.guid}/view/${item.entityName}`
    }
  } else if (item.webfileUrl) {
    // If it's external, fallback to <a>
    return item.webfileUrl
  }else{
    return CommonHelperUtility.generateGuid();
  }
}

const handleSectionItemClick = async (item: NavigationSectionItemMetadata) => {
  navigationStore.availableViews = item.availableViews!;
  navigationStore.availableForms = item.availableForms!;
}

const handleNavigationChange = async () => {
  const selectedObject = dropdownOptions.value.find(opt => opt.value === selectedOption.value)
  if (selectedObject) {
    var navigationMetadataResult = await metadataClient.getNavigationForgedMetadata(selectedObject.value);
    if(navigationMetadataResult?.isSuccess){
      navigationStore.setSelectedNavigation(navigationMetadataResult?.result!)

      navigationMetadataResult?.result?.sections!.forEach(section => {
        section.items!.forEach(item => {
          if(item.isDefault){
            if(route.path == "/"){
              router.replace(routeLink(item)!)
            }
          }
        })
      });
    }
  }
};

const initializeNavigation  = async () => {
  dropdownOptions.value = navigationStore.navigations.filter(n => n.showInCortex)?.map(nav => ({
    label: nav.displayName!,
    value: nav.id!,
    object: nav!
  }))!

  if(route.path == "/"){
    var defaultNav = navigationStore.navigations!.find(n => n.isDefault!);
    if(defaultNav){
      selectedOption.value = defaultNav.id!;
      await handleNavigationChange();
    }
  }

  navigationStore.loadSelectedNavigation();
}

function toggleSection(index: number) {
  navigationStore.selectedNavigation!.sections![index]!.isExpanded = !navigationStore.selectedNavigation!.sections![index]!.isExpanded
}
</script>

<style scoped>
.sidebar {
  width: 250px;
  background-color: #fafafa;
  padding: 1rem;
  border-right: 1px solid #e4e4e7;
  overflow-y: auto;
  flex-shrink: 0;
}

.menu-title{
    color: #a1a09e;
}

.section {
  margin-bottom: 1rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: none;
  border: none;
  width: 100%;
  font-weight: 600;
  color: #111827;
  cursor: pointer;
  text-align: left;
  padding: 7px 8px;
  border-radius: 5px;
}

.title {
  display: flex;
  align-items: center;
  gap: 0.1rem;
}

.section-header:hover {
  background-color: #e3e3e3;
}

.arrow {
  transition: transform 0.2s ease;
  color: #716f6f;
}

.arrow.open {
  transform: rotate(180deg);
}

.section-links a {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0;
  padding-left: 1rem;
  color: #3b3b3b;
  text-decoration: none;
  border-radius: 5px;
}

.section-links a:hover {
  text-decoration: underline;
  color: #3b3b3b !important;
  background-color: #e3e3e3;
}

.icon {
  width: 16px;
  text-align: center;
  margin-right: 0.5rem;
  color: #979797;
}

/* Transition for expand/collapse */
.expand-enter-from,
.expand-leave-to {
  max-height: 0;
  opacity: 0;
  overflow: hidden;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.3s ease;
}

.expand-enter-to,
.expand-leave-from {
  max-height: 500px;
  opacity: 1;
}

.nav-item-link.router-link-active {
  background-color: #e3e3e3;
  font-weight: 600;
  color: #111827 !important;
}

.nav-item-link.router-link-exact-active {
  border-left: 3px solid #242424; /* nice highlight bar */
  padding-left: calc(1rem - 3px);
}

.nav-item-link.active-nav {
  background-color: #e3e3e3;
  font-weight: 600;
  color: #111827 !important;
  border-left: 3px solid #242424;
  padding-left: calc(1rem - 3px);
}
</style>
