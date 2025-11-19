<template>
    <!-- Main Content -->
    <!-- <div class="content-container">
        <div v-if="!confirmationError">
            <h4 class="text-h3 text-bold text-dark q-mb-md">Passing through Secure Gate. . .</h4>
            
            <CardComponent class="description-card">
                <p class="text-subtitle2 text-grey text-center">
                    Please wait while we confirm your signin activity. . .
                </p>
            </CardComponent>
        </div>

        <div v-else>
            <h4 class="text-h3 text-bold text-dark q-mb-md">Something doesn't seem right. . .</h4>
            
            <CardComponent class="description-card">
                <p class="text-subtitle2 text-grey text-center">
                    {{ confirmationError }}
                </p>
            </CardComponent>
        </div>
    </div> -->
  <div class="splash flex flex-col items-center justify-center gap-4">
    <img src="/src/assets/images/x-airo-logo.png" class="logo" />
    <div class="font-semibold">y-cortex</div>
    
    <div class="content-container flex flex-col items-center gap-2">
        <h3 class="signed-out-title">Securing your signin</h3>
        <p v-if="!confirmationError" class="signed-out-message">
            Please wait while we confirm your signin activity. . .
        </p>
    </div>


    <CardComponent v-if="confirmationError" class="description-card">
        <p class="text-subtitle2 text-grey text-center">
            {{ confirmationError }}
        </p>
    </CardComponent>
  </div>
</template>
  
<script setup lang="ts">
import { useRoute } from 'vue-router';
import LoginService from '@/services/AuthenticationService';
import { onMounted, ref } from 'vue';
import type { ConfirmLoginDTO } from '@/core/dto/login/LoginDTO';
import { useAuthStore } from '@/stores/auth';
import CardComponent from '@/components/shared/card/CardComponent.vue';

const route = useRoute();
const confirmationToken = ref<string | null>(null);

const confirmationError = ref<string | null>(null);
const environmentKey = ref<string | null>(null);
const userId = ref<string | null>(null);

const authStore = useAuthStore();

onMounted(async () => {
    console.log("mounted");
    await confirmSigning();
})

const confirmSigning = async () => {
    confirmationToken.value = route.query.confirmation as string | null;
    environmentKey.value = route.query.environment_key as string | null;
    userId.value = route.query.uid as string | null;

    const confirmationLoginDTO: ConfirmLoginDTO = {
        confirmationToken: String(confirmationToken.value)
    };

    var result = await LoginService.instance().Confirm(confirmationLoginDTO);
    console.log(result);
    if(result?.isSuccess){
        authStore.login(result?.result.authToken, result?.result.logoutToken, environmentKey.value!, userId.value!);

        window.location.href = "/"
    }else{
        confirmationError.value = "We're unable to verify your signin activty at the moment. Please try again later.";
    }
}
</script>

<style scoped>
.splash {
  height: 80vh; /* Vertical centering area */
}

.logo {
  width: 88px;
  height: auto;
}

.redirect-btn {
  background-color: #2563eb; /* blue */
  color: white;
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: background 0.2s ease;
}

.redirect-btn:hover {
  background-color: #1d4ed8;
}


.signed-out-title {
  font-size: 1.5rem;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: #1f2937; /* soft dark gray */
}

.signed-out-message {
  font-size: 0.95rem;
  color: #6b7280; /* muted gray */
  margin-top: 0.5rem;
  line-height: 1.6;
  text-align: center;
}

/* Optional: add a subtle divider (inspired by washi paper / brush strokes) */
.content-container {
  padding: 1rem;
  border-top: 1px solid #e5e7eb;
  border-bottom: 1px solid #e5e7eb;
}
</style>
