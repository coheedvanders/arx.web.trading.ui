<template>
  <div class="home-page flex flex-col items-center justify-center gap-6">
    <!-- Logo -->
    <img src="/src/assets/images/x-airo-logo.png" alt="Cortex Logo" class="logo" />

    <!-- Title & Subtitle -->
    <h1 class="title">Welcome to Cortex</h1>
    <p class="subtitle text-center">
      Your adaptive platform for building and managing smart, modular solutions.
    </p>

    <!-- Info Card -->
    <div class="info-card">
      <h2 class="info-title">Default Home</h2>
      <p class="info-text">
        This is your default home page. It shows up when no default navigation 
        is configured yet. Set up your navigation menus to tailor the experience.
      </p>
    </div>

    <!-- User Tip -->
    <div class="tip">
      💡 Tip: x-OGM is the way to customize things. . .
    </div>
  </div>
</template>

<script setup lang="ts">
// Nothing yet, static layout for homepage
</script>

<style scoped>
.home-page {
  min-height: 80vh;
  text-align: center;
  padding: 2rem;
}

.logo {
  width: 96px;
  height: auto;
  opacity: 0.95;
}

.title {
  font-size: 2rem;
  font-weight: 600;
  margin-top: 1rem;
}

.subtitle {
  max-width: 500px;
  font-size: 1.125rem;
  color: #666;
}

.info-card {
  background: #fafafa;
  border: 1px solid #e5e5e5;
  border-radius: 12px;
  padding: 1.5rem;
  max-width: 600px;
  margin-top: 1.5rem;
  box-shadow: 0 2px 6px rgba(0,0,0,0.04);
}

.info-title {
  font-size: 1.25rem;
  font-weight: 500;
  margin-bottom: 0.5rem;
}

.info-text {
  font-size: 1rem;
  color: #444;
  line-height: 1.5;
}

.actions {
  margin-top: 1.5rem;
}

.btn {
  padding: 0.75rem 1.25rem;
  border-radius: 8px;
  font-weight: 500;
  cursor: pointer;
  border: none;
  background: #222;
  color: white;
  transition: background 0.2s;
}

.btn:hover {
  background: #000;
}

.btn.secondary {
  background: #f0f0f0;
  color: #333;
}

.btn.secondary:hover {
  background: #e0e0e0;
}

.tip {
  margin-top: 2rem;
  font-size: 0.95rem;
  color: #777;
}
</style>
