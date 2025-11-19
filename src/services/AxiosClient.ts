import axios from 'axios';
import { RefreshTokenUtility } from '../utility/RefreshTokenUtility';
import { useAuthStore } from '@/stores/auth';

// Create an Axios instance
const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_METADATA_ADAPTIVE_CORTEX_SERVICE_URI, // Your API base URL
});

// Add an interceptor to check for token expiry before each request
httpClient.interceptors.request.use(
    async (config) => {
        const authStore = useAuthStore();
        
        const hasToken = authStore.token != "undefined" && authStore.token != null;

        if(hasToken){
            if (authStore.token && (RefreshTokenUtility.isTokenNearExpiry(authStore.token) || RefreshTokenUtility.isTokenExpired(authStore.token))) {
                // If the token will expire within 2 minutes, refresh it
                //console.log("interceptor - refreshing token")
                await RefreshTokenUtility.refreshToken();
                //console.log("interceptor - token refreshed")
            }
        }

        // Attach the token to the request headers
        if (hasToken) {
            config.headers['Authorization'] = `Bearer ${authStore.token}`;
        }

        config.headers['x-api-key'] = import.meta.env.VITE_X_API_KEY;
        config.headers['environment-key'] = authStore.environmentKey;

        //console.log("axios interceptor return")
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

export default httpClient;