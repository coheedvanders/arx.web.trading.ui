import axios from 'axios';
import { useAuthStore } from '@/stores/auth';

export class RefreshTokenUtility {
    // Method to refresh the token
    static async refreshToken() {
        try {

          const authStore = useAuthStore();

          if(authStore.token == "undefined") return;
          
          const tokenInProgress = localStorage.getItem('tokenRefreshInProgress');
          if (tokenInProgress) {
            //console.log("existing token refresh pending")
            return
          }; // Prevent multiple refresh token requests at the same time
    
          const config = {
            headers: {
              Authorization: authStore.token ? `Bearer ${authStore.token}` : '', // Include token if available
              'x-api-key': import.meta.env.VITE_X_API_KEY,
              'Content-Type': 'application/json', // Optional since Axios sets this for JSON by default
            },
            withCredentials: true, // Include cookies if required
          };
    
          // Mark that a token refresh is in progress
          localStorage.setItem('tokenRefreshInProgress', 'true');
    
          // Call your refresh token endpoint
          const response = await axios.post(import.meta.env.VITE_API_AUTHENTICATION_SERVICE_URI + '/auth/web-refresh-token', 
            {}, 
            config);
    
          const newAuthToken = response.data.result.authToken;
          const logoutToken = response.data.result.logoutToken;
          const userId = response.data.result.userId;
          
          authStore.login(newAuthToken,logoutToken,authStore.environmentKey,userId);
          
          //console.log('Token refreshed successfully');
        } catch (error) {
          console.error('Error during token refresh:', error);
          // Handle token refresh failure (e.g., redirect to login)
        } finally {
          localStorage.removeItem('tokenRefreshInProgress');
        }
      }
  
    // Decode JWT token
    static decodeJwt(token: string) {
      const parts = token.split('.');
      if (parts.length !== 3) {
        throw new Error('Invalid token format');
      }
  
      const payloadPart = parts[1];
      if (!payloadPart) {
        throw new Error('JWT payload missing');
      }
  
      const payload = atob(payloadPart);
      return JSON.parse(payload);
    }
  
    // Check if the token has expired
    static isTokenExpired(token: string): boolean {
      const decoded = this.decodeJwt(token);
      const currentTime = Date.now() / 1000; // current time in seconds
      return decoded.exp < currentTime; // If the token's expiration is in the past
    }
    
    // Check if the token will expire within the next 2 minutes
    static isTokenNearExpiry(token: string): boolean {
      const decoded = this.decodeJwt(token);
      const currentTime = Date.now() / 1000; // current time in seconds
      const expiryBuffer = 2 * 60; // 2 minutes in seconds
      
      const remainingTime = decoded.exp - currentTime; // Calculate remaining time
      const isNearExpiry = remainingTime <= expiryBuffer;
      const isExpired = this.isTokenExpired(token);
      
      //console.log("Remaining time (in seconds):", remainingTime.toFixed(2)); // Log remaining time
      //console.log("isNearExpiry:", isNearExpiry);
      //console.log("isExpired:", isExpired);
    
      return isNearExpiry && !isExpired; // If the token will expire in less than 2 minutes, and is not already expired
    }
  }
  