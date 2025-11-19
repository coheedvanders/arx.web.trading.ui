import router from "@/router";
import httpClient from "@/services/AxiosClient";
import { MetadataClient, NavigationAvailableForm, NavigationAvailableView, NavigationMetadata, NavigationSectionItemMetadata, NavigationSectionMetadata } from "@/services/MetadataExpoService";
import { defineStore } from "pinia";
import { ref } from "vue";
import type { RouteLocationNormalizedLoaded } from "vue-router";

const metadataClient = new MetadataClient(import.meta.env.VITE_API_METADATA_EXPO_URI, httpClient)

export const useNavigationStore = defineStore('navigation-store', () => {
  // --- State ---
  const navigations = ref<NavigationMetadata[]>([]);
  const selectedNavigation = ref<NavigationMetadata | null>(null);
  const selectedNavigationSectionItem = ref<NavigationSectionItemMetadata | null>(null);
  const selectedNavitagionId = ref(0);

  // --- Actions ---
  const availableViews = ref<NavigationAvailableView[]>([]);
  const availableForms = ref<NavigationAvailableForm[]>([]);

  function setSelectedNavigation(navigation: NavigationMetadata) {
    selectedNavigation.value = navigation;
    localStorage.setItem('selectedNavigation', JSON.stringify(navigation));
  }

  function setSelectedNavigationItem(item: NavigationSectionItemMetadata) {
    debugger;
    selectedNavigationSectionItem.value = item;
    localStorage.setItem('selectedNavigationSectionItem', JSON.stringify(item));

    availableViews.value = item.availableViews!;
    availableForms.value = item.availableForms!;
  }

  async function loadNavigations() {
    const navigationsRaw = localStorage.getItem('navigations');

    if(navigationsRaw){
      var _navigations = JSON.parse(navigationsRaw) as NavigationMetadata[];
      navigations.value = _navigations;
    }

    const navigationResponse = await metadataClient.getNavigationList();
    if(navigationResponse?.isSuccess){
      navigations.value = navigationResponse.result!;
    }

    localStorage.setItem('navigations',JSON.stringify(navigations.value));
  }

  function loadSelectedNavigation() {
    
    const navRaw = localStorage.getItem('selectedNavigation');
    if (navRaw) {
      try {

        var navigation = JSON.parse(navRaw) as NavigationMetadata;
        selectedNavitagionId.value = navigation.id!;
        
      } catch (e) {
        console.error('Failed to parse selectedNavigation:', e);
        selectedNavigation.value = null;
      }
    }
  }

  function loadSelectedNavigationItem() {
    const itemRaw = localStorage.getItem('selectedNavigationSectionItem');
    if (itemRaw) {
      try {
        //selectedNavigationSectionItem.value = JSON.parse(itemRaw) as NavigationSectionItemMetadata;
        var navigationSectionItem = JSON.parse(itemRaw) as NavigationSectionItemMetadata;
        selectedNavitagionId.value = navigationSectionItem.id!;

        availableViews.value = navigationSectionItem.availableViews!;
        availableForms.value = navigationSectionItem.availableForms!;
      } catch (e) {
        console.error('Failed to parse selectedNavigationSectionItem:', e);
        selectedNavigationSectionItem.value = null;
      }
    }
  }

  async function getNavigationItem(navigationName: string,navigationItemGuid: string): Promise<NavigationSectionItemMetadata | null> {
    const navigation = navigations.value.find(n => n.internalName === navigationName);
    if (!navigation) return null;

    const navMetadataResult = await metadataClient.getNavigationForgedMetadata(navigation.id);

    if (navMetadataResult.isSuccess) {
      for (const section of navMetadataResult.result!.sections ?? []) {
        for (const item of section.items ?? []) {
          if (item.guid === navigationItemGuid) {
            return item;
          }
        }
      }
    }

    return null;
  }

  function goTo(path: string) {
    const current = router.currentRoute.value as RouteLocationNormalizedLoaded;

    const params = { ...current.params } as Record<string, string>;
    let newPath = path;

    // Prepend navigation if needed
    if (params.navigation && !newPath.startsWith('/' + params.navigation)) {
      newPath = `/${params.navigation}/${params.action_id}/${newPath.replace(/^\/+/, '')}`;
    }

    // Preserve ALL existing queries
    const newQuery: Record<string, any> = { ...current.query };

    // Parse any query parameters from the new path
    const [pathPart, queryString] = newPath.split('?');
    if (queryString) {
      const urlParams = new URLSearchParams(queryString);
      for (const [key, value] of urlParams.entries()) {
        newQuery[key] = value;
      }
      newPath = pathPart; // Remove query string from path
    }

    router.replace({
      path: newPath,
      query: newQuery
    });
  } 

  return {
    // State
    navigations,
    selectedNavigation,
    selectedNavigationSectionItem,
    selectedNavitagionId,
    availableViews,
    availableForms,


    // Actions
    setSelectedNavigation,
    setSelectedNavigationItem,
    loadNavigations,
    loadSelectedNavigation,
    loadSelectedNavigationItem,
    getNavigationItem,
    goTo
  };
});
