import axios from 'axios';
import type { AxiosInstance } from 'axios';
import { RefreshTokenUtility } from '@/utility/RefreshTokenUtility';
import { useAuthStore } from '@/stores/auth';

const createHttp = (baseURL: string): AxiosInstance => {
  const http = axios.create({
    baseURL: baseURL,
    withCredentials: true
  });

  // Add an interceptor to check for token expiry before each request
  http.interceptors.request.use(
    async (config) => {
      const authStore = useAuthStore();

      const hasToken = authStore.token != "undefined" && authStore.token != null;

      if(hasToken){
        if (authStore.token && (RefreshTokenUtility.isTokenNearExpiry(authStore.token) || RefreshTokenUtility.isTokenExpired(authStore.token))) {
          // If the token will expire within 2 minutes, refresh it
          await RefreshTokenUtility.refreshToken();
        }
      }

      // Attach the token to the request headers
      if (hasToken) {
        config.headers['Authorization'] = `Bearer ${authStore.token}`;
      }

      config.headers['x-api-key'] = import.meta.env.VITE_X_API_KEY;

      return config;
    },
    (error) => {
      return Promise.reject(error);
    }
  );

  return http;
};

export default createHttp;
