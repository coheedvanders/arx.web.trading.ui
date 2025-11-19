<template>
  <div class="p-4">
    <div class="mb-4 flex gap-2">
        <input
        v-model="positionSize"
        placeholder="position size in usdt"
        class="border border-gray-400 rounded px-2 py-1 text-sm"
      />
      <input
        v-model="inputSymbol"
        placeholder="Enter symbol (e.g. BTCUSDT)"
        class="border border-gray-400 rounded px-2 py-1 text-sm"
      />
      <TradeSimulationHistoryComponent />
      <button @click="addSymbol" class="bg-blue-600 text-white px-3 py-1 rounded text-sm">
        Add
      </button>
      <button @click="downloadLogs">
        Download Logs
      </button>
      <button @click="clearLogs">
        Clear Logs
      </button>
      
      <span> W: {{ wonCount }} - L: {{ lossCount }} - O: {{ openCount }} - taker: {{ totalTakerFee.toFixed(3) }} USDT - opnl: {{ openPnl.toFixed(2) }} USDT - balance: {{ ((startingBalance - totalTakerFee) + totalPnl).toFixed(2) }} USDT</span>
    </div>

    <div>
      <input type="checkbox" id="showTradeAnalysis" v-model="showTradeAnalysis" name="showTradeAnalysis"/>
      <label for="showTradeAnalysis">show trade analysis</label>
    </div>

    <div class="mb-4 text-sm text-center">
      <span v-if="balance">Balance: {{ balance.toFixed(4) }} USDT</span> |
      <span v-if="pnl">PNL: {{ pnl.toFixed(4) }} USDT</span> |
    </div>

    <div class="text-center">
      weight: {{ mbxWeight }} - <span>{{ binanceAccountStore.isAlive ? 'Connected' : 'Disconnected' }}</span>
    </div>

    <!-- <div class="text-center mt-2">
      Symbol Key Refresh In: {{ displayTimer }}
    </div> -->

    <div class="text-center mt-md">
      <ButtonComponent color="danger" @click="closeAllPositions" rounded>Close All</ButtonComponent>
    </div>
  
    <TradeSignalAnalysisComponent v-if="showTradeAnalysis" />

    <div class="row">
      <div v-for="(sym, i) in symbols" :key="sym + symbolKey" class="col-3 spike-wrapper">
        <button @click="removeSymbol(i)" class="remove-button">Remove</button>
        <!-- <SpikeListenerComponent :symbol="sym" :is-open="isOpen(sym)" :position-size="positionSize"/> -->
        <SymbolTickerComponent :symbol="sym" :is-open="isOpen(sym)" :position-size="positionSize"/>
        <!-- <MarketMicroAnalyzerComponent :symbol="sym" /> -->
        <!-- <SimpleBuySellComponent :symbol="sym" :is-open="isOpen(sym)"/> -->
      </div>
    </div>

    <div class="text-center">
      {{ positions }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
// import SpikeListenerComponent from '@/components/trading/SpikeListenerComponent.vue'

import { useBinanceAccountStore } from '@/stores/binanceAccountStore'
import { useNotificationStore } from '@/stores/notificationStore';
import SymbolTickerComponent from '@/components/trading/SymbolTickerComponent.vue';
import MarketMicroAnalyzerComponent from '@/components/trading/MarketMicroAnalyzerComponent.vue';
import SimpleBuySellComponent from '@/components/trading/SimpleBuySellComponent.vue';
import ButtonComponent from '@/components/shared/form/ButtonComponent.vue';
import { tradeLogger } from '@/utility/traceSignalLoggerUtility';
import { CommonHelperUtility } from '@/utility/CommonHelperUtility';
import TradeSignalAnalysisComponent from '@/components/trading/TradeSignalAnalysisComponent.vue';
import TradeSimulationHistoryComponent from '@/components/trading/TradeSimulationHistoryComponent.vue';

const binanceAccountStore = useBinanceAccountStore();
const notificationStore = useNotificationStore();

const STORAGE_KEY = 'tracked_symbols'


const showTradeAnalysis = ref(false);
const inputSymbol = ref<string>('')
const symbols = ref<string[]>([])
const balance = ref<number>(0)
const pnl = ref<number>(0)
const netPnl = ref<number>(0)
const positions = ref<string[]>([])
const mbxWeight = ref<number>(0)
const positionSize = ref('1');

const MAKER_FEE = 0.0002 // 0.0200%
const TAKER_FEE = 0.0005 // 0.0500%

const wonCount = ref(0)
const lossCount = ref(0)
const openCount = ref(0)
const openPnl = ref(0)
const totalPnl = ref(0)
const totalTakerFee = ref(0)
const startingBalance = ref(100);

const symbolKey = ref('')
const refreshTimerSeconds = ref(10 * 60)


const closingPnl = computed(() => {
  return positions.value.length > 0 ? positions.value.length * 0.9 : 0;
})

const displayTimer = computed(() => {
  const minutes = Math.floor(refreshTimerSeconds.value / 60)
  const seconds = refreshTimerSeconds.value % 60
  return `${minutes.toString().padStart(2,'0')}:${seconds.toString().padStart(2,'0')}`
})

onMounted(() => {
  symbolKey.value = CommonHelperUtility.generateGuid();

  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved) symbols.value = JSON.parse(saved)

  let isBalanceProcessing = false
  let isPositionProcessing = false

  // setInterval(async () => {
  //   if (!isBalanceProcessing) {
  //     isBalanceProcessing = true
  //     await get_balance()
  //     isBalanceProcessing = false
  //   }
  // }, 10000)

  // setInterval(async () => {
  //   if (!isPositionProcessing) {
  //     isPositionProcessing = true
  //     await fetchPositions()
  //     isPositionProcessing = false
  //   }
  // }, 5000)

  //binanceAccountStore.startStream();

  setInterval(async () => {
    var counts = await tradeLogger.getTradeStats();
    wonCount.value = counts.wonCount;
    lossCount.value = counts.lossCount;
    openCount.value = counts.openCount;
    openPnl.value = counts.openPnl;
    totalPnl.value = counts.totalPnl;
    totalTakerFee.value = counts.totalTakerFee;
  }, 1000);

  var isWaiting = false;

  var isWaiting = false;

  // setInterval(() => {
  //   if (refreshTimerSeconds.value > 0) {
  //     refreshTimerSeconds.value--
  //   } else {
  //     const now = new Date()
  //     const currentSeconds = now.getSeconds()

  //     if(!isWaiting){
  //       if (currentSeconds >= 5 && currentSeconds <= 15) {
  //         window.location.reload();
  //       }
  //     }
  //   }
  // }, 1000)
})

watch(symbols, (newVal) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newVal))
}, { deep: true })

function isOpen(symbol: string): boolean {
  return positions.value.includes(symbol)
}

function addSymbol(): void {
  const s = inputSymbol.value.trim().toUpperCase()
  if (!s || symbols.value.includes(s)) return
  symbols.value.push(s)
  inputSymbol.value = ''
}

function removeSymbol(index: number): void {
  symbols.value.splice(index, 1)
}

async function closeAllPositions(): Promise<any> {
  const url = import.meta.env.VITE_ORDER_MAKER_API + '/close-all'
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: ''
    })
    return await res.json()
  } catch (err) {
    console.error('Error closing all positions:', err)
    throw err
  }
}

async function get_balance(): Promise<void> {
  try {
    const response = await fetch(import.meta.env.VITE_ORDER_MAKER_API + '/get-bal')
    const result = await response.json()
    balance.value = parseFloat(result.balance)
    pnl.value = parseFloat(result.unrealized_pnl)
    mbxWeight.value = parseFloat(result.mbx_weight)

    //netPnl.value = balance.value + calculateNetPnlPrecise(pnl.value, positions.value)

  } catch (err) {
    console.error(err)
  }
}

async function fetchPositions(): Promise<void> {
  try {
    const res = await fetch(import.meta.env.VITE_ORDER_MAKER_API + '/get-pos')
    const data = await res.json()
    positions.value = Array.isArray(data) ? data.map((p: any) => p.symbol) : []
  } catch (err) {
    console.error('Failed to fetch positions:', err)
  }
}

function downloadLogs() {
  tradeLogger.downloadLogs();
  notificationStore.showNotification('info','top-right','downloag logs','Logs has been downloaded');
}

function clearLogs(){
  if(confirm("[WARNING] Are you sure you would like to clear the logged trade history? this is irreversible.")){
    tradeLogger.clearAllLogs();
    notificationStore.showNotification('success','top-right','clear log','Logs has been cleared');
  }
}
</script>

<style scoped>
.spike-wrapper {
  display: inline-block;
  position: relative;
}
.remove-button {
  position: absolute;
  display: none;
}
.spike-wrapper:hover .remove-button {
  display: unset !important;
}
</style>
