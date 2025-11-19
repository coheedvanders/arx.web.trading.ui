<template>
    <CardComponent class="mr-sm mb-sm mt-lg">
        <CardBodyComponent>
            <div class="text-center">{{ symbol }}</div>
            <div class="signal" :class="signalClass">{{ signalLabel }}</div>
            <div class="confidence">Confidence: {{ confidence }}%</div>
        </CardBodyComponent>
        <CardFooterComponent>
            <div class="text-center">
                <ButtonComponent v-if="!isOpen && signalLabel == 'BUY'" color="primary" rounded class="mr-sm" @click="openOrder(symbol, 'BUY')">
                    <span v-if="isOrderLoading" class="spinner"></span>
                    <span v-else>BUY</span>
                </ButtonComponent>
                <ButtonComponent v-else-if="!isOpen && signalLabel == 'SELL'" color="danger" rounded @click="openOrder(symbol, 'SELL')">
                    <span v-if="isOrderLoading" class="spinner"></span>
                    <span v-else>SELL</span>
                </ButtonComponent>
                <ButtonComponent v-else color="ghost">
                . . .
                </ButtonComponent>
            </div>
        </CardFooterComponent>
    </CardComponent>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import CardComponent from '../shared/card/CardComponent.vue';
import CardBodyComponent from '../shared/card/CardBodyComponent.vue';
import CardFooterComponent from '../shared/card/CardFooterComponent.vue';
import ButtonComponent from '../shared/form/ButtonComponent.vue';
import { useNotificationStore } from '@/stores/notificationStore';

const notificationStore = useNotificationStore();

type Trade = { price: number; quantity: number; isBuyerMaker: boolean; timestamp: number }
type Candle = { openTime: number; open: number; high: number; low: number; close: number; volume: number; closeTime: number; closed: boolean }
type OBLevel = { price: number; quantity: number }

const props = defineProps<{ symbol: string, isOpen: boolean }>()
const symbol = props.symbol || 'BTCUSDT'

const isOrderLoading = ref(false)

/* parameters - tuneable */
const ROLLING_VOL_LOOKBACK = 20
const TRADE_FLOW_WINDOW_MS = 10_000 // last 10s of trades for imbalance
const VOL_SPIKE_MULTIPLIER = 1.8 // threshold for strong volume spike
const SIGNAL_THRESHOLD = 0.25 // composite threshold for buy/sell
const WEIGHTS = { momentum: 0.35, vol: 0.30, tradeFlow: 0.20, ob: 0.15 }

let wsTrade: WebSocket | null = null
let wsCandle: WebSocket | null = null
let wsOB: WebSocket | null = null

/* reactive state */
const lastCandles = ref<Candle[]>([])         // keeps recent 1m candles
const recentVolumes = ref<number[]>([])      // rolling volumes for vol spike calc
const recentTrades = ref<Trade[]>([])        // sliding window of recent trades (aggTrade)
const orderBook = ref<{ bids: OBLevel[]; asks: OBLevel[] }>({ bids: [], asks: [] })

/* output */
const signalScore = ref(0)   // composite signed score: positive -> buy, negative -> sell
const confidence = ref(0)    // 0..100
const lastSignalTime = ref<number | null>(null)

/* derived metrics */
const momentum = computed(() => {
  const c = lastCandles.value
  if (c.length < 2) return 0
  const latest = c[c.length - 1]
  const prev = c[c.length - 2]
  if (!latest || !prev) return 0
  return (latest.close - prev.close) / (prev.close || 1) // normalized return
})

const avgVol = computed(() => {
  const arr = recentVolumes.value.slice(-ROLLING_VOL_LOOKBACK)
  if (!arr.length) return 0
  return arr.reduce((s, v) => s + v, 0) / arr.length
})

const volSpike = computed(() => {
  const latest = recentVolumes.value[recentVolumes.value.length - 1] || 0
  const avg = avgVol.value || 1
  return latest / avg
})

const tradeImbalance = computed(() => {
  // +1 means aggressive buy dominate, -1 means aggressive sell dominate
  const now = Date.now()
  const windowStart = now - TRADE_FLOW_WINDOW_MS
  const windowTrades = recentTrades.value.filter(t => t.timestamp >= windowStart)
  if (!windowTrades.length) return 0
  let buy = 0, sell = 0
  for (const t of windowTrades) {
    if (t.isBuyerMaker) buy += t.quantity
    else sell += t.quantity
  }
  const total = buy + sell
  if (total === 0) return 0
  return (buy - sell) / total
})

const orderbookImbalance = computed(() => {
  const bids = orderBook.value.bids || []
  const asks = orderBook.value.asks || []
  const bidSum = bids.reduce((s, b) => s + b.quantity, 0)
  const askSum = asks.reduce((s, a) => s + a.quantity, 0)
  const total = bidSum + askSum
  if (total === 0) return 0
  return (bidSum - askSum) / total
})

/* presentation helpers */
const signalLabel = computed(() => {
  if (signalScore.value >= SIGNAL_THRESHOLD) return 'BUY'
  if (signalScore.value <= -SIGNAL_THRESHOLD) return 'SELL'
  return 'HOLD'
})
const signalClass = computed(() => {
  return signalLabel.value === 'BUY' ? 'buy' : signalLabel.value === 'SELL' ? 'sell' : 'hold'
})

function formatSigned(v: number) {
  const p = (v * 100).toFixed(2)
  return (v >= 0 ? '+' : '') + p + '%'
}

/* core composite scoring */
function computeCompositeScore() {
  // normalize components to roughly [-1,1]
  const m = Math.max(-0.05, Math.min(0.05, momentum.value)) / 0.05 // momentum normalized
  const v = Math.max(0, Math.min(3, volSpike.value)) // vol spike typically >=0
  const vn = (v - 1) / 2 // maps 1..3 -> 0..1, values <1 -> negative small
  const t = Math.max(-1, Math.min(1, tradeImbalance.value))
  const o = Math.max(-1, Math.min(1, orderbookImbalance.value))

  const comp = (m * WEIGHTS.momentum) + (vn * WEIGHTS.vol) + (t * WEIGHTS.tradeFlow) + (o * WEIGHTS.ob)
  signalScore.value = comp

  // confidence derived from absolute normalized contributions and volSpike
  const conf = Math.min(100, Math.round(Math.abs(comp) * 100 + (Math.max(0, (v - 1)) * 15)))
  confidence.value = conf
  lastSignalTime.value = Date.now()
}

/* websocket connection and handlers */
function connectTradeWS() {
  try {
    wsTrade = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@aggTrade`)
    wsTrade.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      const t: Trade = { price: +msg.p, quantity: +msg.q, isBuyerMaker: !msg.m, timestamp: msg.T }
      recentTrades.value.push(t)
      // keep trade window sized
      const cutoff = Date.now() - TRADE_FLOW_WINDOW_MS
      while (recentTrades.value.length && recentTrades.value[0].timestamp < cutoff) recentTrades.value.shift()
    }
    wsTrade.onerror = () => {}
  } catch (err) {}
}

function connectCandleWS() {
  try {
    wsCandle = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@kline_1m`)
    wsCandle.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      const k = msg.k
      const candle: Candle = {
        openTime: k.t, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v, closeTime: k.T, closed: k.x
      }
      // maintain lastCandles (keep at least 50)
      const arr = lastCandles.value
      // if new openTime, push; else replace latest
      if (!arr.length || arr[arr.length - 1].openTime !== candle.openTime) {
        arr.push(candle)
        if (arr.length > 100) arr.shift()
      } else {
        arr[arr.length - 1] = candle
      }
      // update rolling volumes
      recentVolumes.value.push(candle.volume)
      if (recentVolumes.value.length > 100) recentVolumes.value.shift()

      // trigger scoring only near end of minute (last 10s) for execution relevance
      const secsLeft = (candle.closeTime - Date.now()) / 1000
      if (secsLeft <= 10 && secsLeft >= 0) {
        computeCompositeScore()
      }
      // also compute on candle close to capture closed-momentum
      if (candle.closed) computeCompositeScore()
    }
    wsCandle.onerror = () => {}
  } catch (err) {}
}

function connectOBWS() {
  try {
    wsOB = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@depth20`)
    wsOB.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      orderBook.value = {
        bids: msg.b.map((b: any) => ({ price: +b[0], quantity: +b[1] })),
        asks: msg.a.map((a: any) => ({ price: +a[0], quantity: +a[1] }))
      }
      // recalc on OB change
      computeCompositeScore()
    }
    wsOB.onerror = () => {}
  } catch (err) {}
}

async function openOrder(symbol: string, side: string) {
  const url = import.meta.env.VITE_ORDER_MAKER_API + '/open-order'

  isOrderLoading.value = true
  try {

    const payload = {
      symbol,
      side,
      cost: 1,
      tp_roi: '1.2',
      sl_roi: '1',
      tp: '0',
      sl: '0'
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    const result = await res.json()

    notificationStore.showNotification('success', 'top-right', side, 'order has been created')
  } catch (err) {
    console.error('Order error:', err)
    notificationStore.showNotification('danger', 'top-right', 'error', 'Failed to create order')
  } finally {
    isOrderLoading.value = false
  }
}

/* lifecycle */
onMounted(() => {
  connectTradeWS()
  connectCandleWS()
  connectOBWS()
  // periodic safety compute to avoid silence
  const iv = setInterval(() => computeCompositeScore(), 2500)
  onBeforeUnmount(() => {
    wsTrade?.close()
    wsCandle?.close()
    wsOB?.close()
    clearInterval(iv)
  })
})

/* expose small helpers to template (no explicit export needed with <script setup>) */
</script>

<style scoped>
.signal-card {
  width: 420px;
  background: #0f1724;
  color: #e6eef8;
  padding: 12px;
  border-radius: 8px;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue";
  border: 1px solid rgba(255,255,255,0.03);
}

.header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.symbol {
  font-weight: 700;
  font-size: 14px;
  width: 90px;
}

.signal {
  font-weight: 800;
  font-size: 18px;
  padding: 6px 10px;
  border-radius: 6px;
  min-width: 100px;
  text-align: center;
}
.signal.buy { background: rgba(16,185,129,0.12); color: #10b981; border: 1px solid rgba(16,185,129,0.18) }
.signal.sell { background: rgba(239,68,68,0.12); color: #ef4444; border: 1px solid rgba(239,68,68,0.18) }
.signal.hold { background: rgba(148,163,184,0.06); color: #94a3b8; border: 1px solid rgba(148,163,184,0.06) }

.confidence { color: #9fb3d6; font-size: 12px }

.metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 8px;
}
.metric { background: rgba(255,255,255,0.02); padding: 8px; border-radius: 6px; font-size: 12px; color: #cfe7ff }
.label { color: #9fb3d6; font-size: 11px; margin-bottom: 4px }
.value { font-weight: 700; font-size: 13px }

.notes { color: #8ea7c7; font-size: 11px; margin-top: 6px }
</style>
