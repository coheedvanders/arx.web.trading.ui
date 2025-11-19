<template>
  <header class="app-header">
    <!-- Left: Logo or Label -->
    <div class="left">
      <label class="logo-container">
        <img src="/src/assets/images/x-airo-logo.png" class="logo" />
        <span class="logo-text">x-Trader</span>
      </label>
    </div>

    <!-- Center: Search -->
    <!-- <div class="center">
      <input type="text" placeholder="Search..." class="search-input" />
    </div> -->

    <!-- Right: Account Dropdown -->
    <div class="right">
      <div class="account-dropdown" ref="dropdown">
        <button @click="toggleDropdown" class="account-btn">
          Account 
          <span v-if="!showDropdown"><i class="fas fa-circle"></i></span>
          <span v-if="showDropdown"><i class="fas fa-circle-notch"></i></span>
        </button>
        <div v-if="showDropdown" class="dropdown-menu">
          <ul>
            <li><a @click="changePassword">Change Password</a></li>
            <li><a @click="logout">Logout</a></li>
          </ul>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/stores/auth';


// Reference to the dropdown for checking clicks outside
const dropdown = ref<HTMLElement | null>(null)

const showDropdown = ref(false)

var authStore = useAuthStore();

const logout = () => {
    window.location.href = `${import.meta.env.VITE_AUTHENTICATOR_URL}/logout?reqdom=${getCurrentDomainWithoutWWW()}&logout_token=${encodeURIComponent(authStore.logoutToken!)}`
}

const changePassword = () => {
  window.location.href = `${import.meta.env.VITE_AUTHENTICATOR_URL}/password-reset-request?token=${encodeURIComponent(authStore.logoutToken!)}`
}

function toggleDropdown() {
  showDropdown.value = !showDropdown.value
}

function handleClickOutside(event: MouseEvent) {
  // Check if the clicked target is outside the dropdown
  if (dropdown.value && !dropdown.value.contains(event.target as Node)) {
    showDropdown.value = false
  }
}

onMounted(() => {
  // Add the event listener when the component is mounted
  document.addEventListener('click', handleClickOutside)
})

onBeforeUnmount(() => {
  // Clean up the event listener when the component is destroyed
  document.removeEventListener('click', handleClickOutside)
})

function getCurrentDomainWithoutWWW() {
  const hostname = window.location.hostname;
  const port = window.location.port; // Get the port, if any
  
  // Remove "www." from the hostname if it exists
  let domain = hostname.replace(/^www\./, '');
  
  // If running on localhost, include the port (if any)
  if (hostname.endsWith(".dev" )&& port) {
    domain += `:${port}`;
  }
  
  return domain;
}
</script>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: white;
  border-bottom: 1px solid hsl(240, 6%, 90%, 0.5);
  padding: 0.25rem 1.5rem;
}

.left,
.center,
.right {
  flex: 1;
}

.center {
  text-align: center;
}

.right {
  text-align: right;
  position: relative;
}

.logo {
  font-weight: 600;
  font-size: 1rem;
}

.search-input {
  padding: 0.5rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  width: 60%;
  max-width: 300px;
}

.account-btn {
  background: none;
  border: none;
  font-weight: 500;
  cursor: pointer;
}

.dropdown-menu {
  position: absolute;
  right: 0;
  top: 2.5rem;
  background: white;
  border: 1px solid #ccc;
  border-radius: 6px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  z-index: 10;
  padding: 0.5rem;
  width: 170px;
}

.dropdown-menu ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.dropdown-menu li a {
  display: block;
  padding: 0.5rem;
  text-decoration: none;
  color: #333;
}

.dropdown-menu li a:hover {
  background-color: #f0f0f0;
}

.logo-container {
  display: flex;
  align-items: center;
  gap: 0.5rem; /* space between icon and text */
  font-weight: 600;
  font-size: 1rem;
  cursor: default;
}

.logo {
  width: 25px;
  height: auto;
}

.logo-text {
  line-height: 1; /* keeps it aligned neatly */
}
</style>
