import { defineStore } from 'pinia';

const localStorageKeys = {
  isAuthenticated: "isAuthenticated",
  authToken: "authToken",
  logoutToken: "logoutToken",
  environmentKey: "environmentKey",
  uid: "uid"
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    isAuthenticated: localStorage.getItem(localStorageKeys.isAuthenticated) === 'true', // Load from localStorage
    token: localStorage.getItem(localStorageKeys.authToken) || null,
    logoutToken: localStorage.getItem(localStorageKeys.logoutToken) || null,
    environmentKey: localStorage.getItem(localStorageKeys.environmentKey) || null,
    userId: localStorage.getItem(localStorageKeys.uid) || null
  }),
  
  actions: {
    
    login(userToken: string | null, logoutToken: string | null, environmentKey: string | null, userId: string | null) {
      this.isAuthenticated = true;
      this.token = userToken;
      this.environmentKey = environmentKey;
      
      localStorage.setItem(localStorageKeys.isAuthenticated, 'true');
      localStorage.setItem(localStorageKeys.authToken, userToken || '');
      localStorage.setItem(localStorageKeys.logoutToken, logoutToken || '');
      localStorage.setItem(localStorageKeys.environmentKey, environmentKey || '');
      localStorage.setItem(localStorageKeys.uid, userId || '');
    },

    logout() {
      this.isAuthenticated = false;
      this.token = null;
      this.logoutToken = null;
      this.environmentKey = null;

      localStorage.removeItem(localStorageKeys.isAuthenticated);
      localStorage.removeItem(localStorageKeys.authToken); 
      localStorage.removeItem(localStorageKeys.logoutToken);
      localStorage.removeItem(localStorageKeys.environmentKey);
      localStorage.removeItem(localStorageKeys.uid);
    }
  },
});
