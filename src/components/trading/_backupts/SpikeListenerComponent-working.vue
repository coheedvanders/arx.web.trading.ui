<!-- <template>
  <CardComponent class="spiker mr-sm mb-sm pa-sm" :class="{ open: isOpen }">
    <CardHeaderComponent>
        <div class="text-center">
            <h3 class="title">{{ symbol.toUpperCase() }} 
                <button @click="copyToClipboard(symbol)" class="icon-btn color-gray-1 copy-btn">
                    <i class="fa fa-copy"></i>
                </button>
            </h3>
            <span>{{ formatNumber(price) }}</span>
            <div class="divider mb-md"></div>
        </div>
    </CardHeaderComponent>
    <CardBodyComponent>
        <div class="text-center">
            <span :class="resultClass">{{ result }}</span>
            <div class="ma-display">
                <span class="ma-label">MA100: {{ formatNumber(ma100) }}</span>
                <span class="ma-status" :class="priceVsMA">{{ priceVsMA.toUpperCase() }}</span>
            </div>
            <div class="ma-display">
                <span class="ma-label">EMA200: {{ formatNumber(ema200) }}</span>
                <span class="ma-status" :class="ma100VsEMA200">{{ ma100VsEMA200.toUpperCase() }}</span>
            </div>
        </div>
        <div class="time">
            {{ formatTime(remainingSec) }}
        </div>

        <CandlePreviewComponent :candles="candlesWithLatest" :support="support" :resistance="resistance" :ma="maHistory"/>

        <!-- Market Status -->
        <div class="market-status" :class="predictionStatus">
            <span v-if="!isDecisionTime" class="status-badge">&nbsp;</span>
            <span v-else>{{ prediction.toUpperCase() }} ({{ predictionConfidence.toFixed(0) }})</span>
        </div>
    </CardBodyComponent>
    <CardFooterComponent>
        <div class="text-center pt-md">
            <ButtonComponent v-if="priceVsMA.toUpperCase() == 'ABOVE'" color="primary" rounded class="mr-sm" @click="openOrder(symbol, 'BUY')" :disabled="isOpen || isOrderLoading">
                <span v-if="isOrderLoading" class="spinner"></span>
                <span v-else>BUY <span v-if="isDecisionTime">({{ sustainedSeconds }})</span></span>
            </ButtonComponent>
            <ButtonComponent v-if="priceVsMA.toUpperCase() == 'BELOW'" color="danger" rounded @click="openOrder(symbol, 'SELL')" :disabled="isOpen || isOrderLoading">
                <span v-if="isOrderLoading" class="spinner"></span>
                <span v-else>SELL <span v-if="isDecisionTime">({{ sustainedSeconds }})</span></span>
            </ButtonComponent>
        </div>
    </CardFooterComponent>
  </CardComponent>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import CardComponent from '../shared/card/CardComponent.vue'
import ButtonComponent from '../shared/form/ButtonComponent.vue'
import CardHeaderComponent from '../shared/card/CardHeaderComponent.vue'
import CardBodyComponent from '../shared/card/CardBodyComponent.vue'
import CardFooterComponent from '../shared/card/CardFooterComponent.vue'

import { useNotificationStore } from '@/stores/notificationStore'
import CandlePreviewComponent from './CandlePreviewComponent.vue'

const notificationStore = useNotificationStore();

interface Candle {
  openTime: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  closeTime: number
  closed: boolean
}

interface PriceLevel {
  price: number
  strength: number
  touches: number
  volume: number
}

interface OrderBookPressure {
  buyVolume: number
  sellVolume: number
  buyPercentage: number
  sellPercentage: number
}

interface CandleStory {
  openPrice: number
  highestPrice: number
  lowestPrice: number
  averageBuyPercentage: number
  averageSellPercentage: number
  volumeProfile: number[]
  priceHistory: number[]
  buyPressureHistory: number[]
  sellPressureHistory: number[]
  highestBuyPressure: number
  highestSellPressure: number
  totalSamples: number
}

type Prediction = 'buy' | 'sell' | 'hold'
type MarketStatus = 'buildup' | 'consolidation' | 'neutral'

const props = defineProps<{
  symbol: string
  isOpen: boolean
  positionSize: string
}>()

const INTERVAL = '1m'
const MAX_CANDLES = 300

const candles = ref<Candle[]>([])
const latestCandle = ref<Candle | null>(null)
const price = ref(0)
const support = ref(0)
const resistance = ref(0)
const result = ref('loading...')
const wsPrice = ref<WebSocket | null>(null)
const wsCandle = ref<WebSocket | null>(null)
const orderQueue = ref<any[]>([])
const queueProcessor = ref<any>(null)
const orderPlacedForCandleId = ref(false)
const remainingSec = ref(0)
const isDecisionTime = ref(false)
const timeUpdateInterval = ref<any>(null)
const isOrderLoading = ref(false)
const orderBookPressure = ref<OrderBookPressure>({
  buyVolume: 0,
  sellVolume: 0,
  buyPercentage: 50,
  sellPercentage: 50
})
const wsOrderBook = ref<WebSocket | null>(null)
const marketStatus = ref<MarketStatus>('neutral')
const volatilityRange = ref(0)
const isNotificationSent = ref(false);

const sustainedSeconds = ref<number>(0)
let lastPrediction: string | null = null
let intervalId: number | null = null

const candleStory = ref<CandleStory>({
  openPrice: 0,
  highestPrice: 0,
  lowestPrice: 0,
  averageBuyPercentage: 50,
  averageSellPercentage: 50,
  volumeProfile: [],
  priceHistory: [],
  buyPressureHistory: [],
  sellPressureHistory: [],
  highestBuyPressure: 0,
  highestSellPressure: 0,
  totalSamples: 0
})

const prediction = ref<Prediction>('hold')
const predictionConfidence = ref(0)
const ma100 = ref(0)
const ema200 = ref(0)
const priceVsMA = ref<'above' | 'below'>('above')
const lastNotificationTime = ref<{ [key: string]: number }>({})
const NOTIFICATION_COOLDOWN = 10000

const ma100VsEMA200 = computed(() => {
  return ma100.value > ema200.value ? 'above' : 'below'
})

const resultClass = computed(() => {
  if (result.value.includes('break')) return 'break'
  if (result.value.includes('above')) return 'above'
  if (result.value.includes('below')) return 'below'
  return ''
})

const predictionStatus = computed(() => {
    return isDecisionTime.value ? prediction.value :  ''
})

const candlesWithLatest = computed(() => {
  if (!latestCandle.value) return candles.value.slice(-50)
  return [...candles.value, { ...latestCandle.value }].slice(-50)
})

const maHistory = computed(() => {
  return candles.value.map((_, idx) => {
    const slice = candles.value.slice(Math.max(0, idx - 99), idx + 1)
    return slice.reduce((sum, c) => sum + c.close, 0) / slice.length
  })
})

function formatNumber(v: number | null): string {
  return v ? v.toFixed(4) : '-'
}

function formatTime(seconds: number): string {
  if (seconds <= 0) return '00:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

async function getRecentKlines(symbol: string, interval: string, limit: number): Promise<Candle[]> {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol.toUpperCase()}&interval=${interval}&limit=${limit}`
  const res = await fetch(url)
  const data = await res.json()
  if (!Array.isArray(data) || !data.length) return []
  return data.map((k: any) => ({
    openTime: k[0],
    open: +k[1],
    high: +k[2],
    low: +k[3],
    close: +k[4],
    volume: +k[7],
    closeTime: k[6],
    closed: true
  }))
}

function calculateMA(candlesList: Candle[], period: number): number {
  const lastCandles = candlesList.slice(-period)
  if (!lastCandles.length) return 0
  const sum = lastCandles.reduce((a, c) => a + c.close, 0)
  return sum / lastCandles.length
}

function calculateEMA(candlesList: Candle[], period: number): number {
  if (candlesList.length < period) return 0
  
  const k = 2 / (period + 1)
  
  let ema = 0
  for (let i = 0; i < period; i++) {
    ema += candlesList[i].close
  }
  ema = ema / period
  
  for (let i = period; i < candlesList.length; i++) {
    ema = (candlesList[i].close * k) + (ema * (1 - k))
  }
  
  return ema
}

function calculateATR(candlesList: Candle[], period = 14): number {
  if (candlesList.length < period + 1) return 0

  const trs = []
  for (let i = 1; i < candlesList.length; i++) {
    const c = candlesList[i]
    const prev = candlesList[i - 1]
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prev.close),
      Math.abs(c.low - prev.close)
    )
    trs.push(tr)
  }

  const atrSlice = trs.slice(-period)
  const atr = atrSlice.reduce((a, b) => a + b, 0) / atrSlice.length
  return atr
}

function clusterLevels(levels: PriceLevel[], threshold: number): PriceLevel[] {
  if (!levels.length) return []
  const sorted = [...levels].sort((a, b) => a.price - b.price)
  const clusters: PriceLevel[][] = []
  let currentCluster: PriceLevel[] = [sorted[0]]

  for (let i = 1; i < sorted.length; i++) {
    const diff = sorted[i].price - currentCluster[0].price
    if (diff <= threshold) {
      currentCluster.push(sorted[i])
    } else {
      clusters.push(currentCluster)
      currentCluster = [sorted[i]]
    }
  }
  clusters.push(currentCluster)

  return clusters.map(cluster => {
    const avgPrice = cluster.reduce((sum, l) => sum + l.price, 0) / cluster.length
    const totalVolume = cluster.reduce((sum, l) => sum + l.volume, 0)
    const touches = cluster.length
    return { price: avgPrice, volume: totalVolume, touches, strength: 0 }
  })
}

function calculateStrength(level: PriceLevel, avgVolume: number, candlesList: Candle[]): number {
  const touchScore = Math.min(level.touches / 5, 1) * 0.2
  const volumeScore = Math.min(level.volume / (avgVolume * 3), 1) * 0.4
  
  let rejectionScore = 0
  const tolerance = Math.abs(level.price) * 0.001

  for (let i = Math.max(0, candlesList.length - 5); i < candlesList.length; i++) {
    const c = candlesList[i]
    if (Math.abs(c.low - level.price) < tolerance || Math.abs(c.high - level.price) < tolerance) {
      rejectionScore += 1
    }
  }
  rejectionScore = Math.min(rejectionScore / 5, 1) * 0.4
  return touchScore + volumeScore + rejectionScore
}

function computeSupportResistance(candlesList: Candle[]): { support: number; resistance: number } {
  if (!candlesList.length) return { support: 0, resistance: 0 }

  const WINDOW = 50
  const recentCandles = candlesList.slice(-WINDOW)

  const supports: PriceLevel[] = recentCandles.map(c => ({ price: c.low, strength: 0, touches: 1, volume: c.volume }))
  const resistances: PriceLevel[] = recentCandles.map(c => ({ price: c.high, strength: 0, touches: 1, volume: c.volume }))

  const priceRange = Math.max(...recentCandles.map(c => c.high)) - Math.min(...recentCandles.map(c => c.low))
  const clusterThreshold = priceRange * 0.005

  const clusteredSupports = clusterLevels(supports, clusterThreshold)
  const clusteredResistances = clusterLevels(resistances, clusterThreshold)

  const avgVolume = recentCandles.reduce((sum, c) => sum + c.volume, 0) / recentCandles.length
  const atr = calculateATR(recentCandles)

  const supportStrengths = clusteredSupports.map(level => {
    const strength = calculateStrength(level, avgVolume, recentCandles)
    const proximityScore = recentCandles.some(c => Math.abs(c.close - level.price) < atr * 0.5) ? 0.1 : 0
    return { ...level, strength: strength + proximityScore }
  }).filter(l => l.strength > 0.5)

  const resistanceStrengths = clusteredResistances.map(level => {
    const strength = calculateStrength(level, avgVolume, recentCandles)
    const proximityScore = recentCandles.some(c => Math.abs(c.close - level.price) < atr * 0.5) ? 0.1 : 0
    return { ...level, strength: strength + proximityScore }
  }).filter(l => l.strength > 0.5)

  const strongestSupport = supportStrengths.reduce((max, curr) => curr.strength > max.strength ? curr : max, { price: 0, strength: 0, touches: 0, volume: 0 })
  const strongestResistance = resistanceStrengths.reduce((max, curr) => curr.strength > max.strength ? curr : max, { price: 0, strength: 0, touches: 0, volume: 0 })

  return {
    support: strongestSupport.price - atr * 0.2,
    resistance: strongestResistance.price + atr * 0.2
  }
}

function evaluateResult(supportVal: number, resistanceVal: number, c: Candle): string {
  if (supportVal === 0 || resistanceVal === 0) return 'calculating...'
  const o = c.open
  const cl = c.close
  const rangeMid = (supportVal + resistanceVal) / 2
  const isBullish = cl > o
  const isBearish = cl < o
  const now = Date.now()
  remainingSec.value = (c.closeTime - now) / 1000
  isDecisionTime.value = remainingSec.value > 1 && remainingSec.value < 10;

  if (o > supportVal && cl < supportVal) return 'break support'
  if (o < resistanceVal && cl > resistanceVal) return 'break resistance'
  if (o > resistanceVal && cl > resistanceVal) return 'above resistance'
  if (o < supportVal && cl < supportVal) return 'below support'
  if (o <= supportVal * 1.002 && cl > supportVal && isBullish) return 'bounce from support'
  if (o >= resistanceVal * 0.998 && cl < resistanceVal && isBearish) return 'bounce from resistance'
  if (cl > rangeMid) return 'within range (upper)'
  if (cl < rangeMid) return 'within range (lower)'
  return 'no signal'
}

async function openOrder(symbol: string, side: string) {
  isOrderLoading.value = true
  const url = 'http://127.0.0.1:5001/open-order'
  const payload = { symbol, side, cost: props.positionSize, tp_roi: '1.5', sl_roi: '1', tp: '0', sl: '0' }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    console.log(`${side} order result:`, await res.json())
    notificationStore.showNotification('success','top-right',side,'order has been created');
  } catch (err) {
    console.error('Order error:', err)
  } finally {
    isOrderLoading.value = false
  }
}

function startQueueProcessor() {
  queueProcessor.value = setInterval(() => {
    if (orderQueue.value.length > 0 && !orderPlacedForCandleId.value) {
      const order = orderQueue.value.shift()
      console.log('Processing order:', order)
      orderPlacedForCandleId.value = true
    }
  }, 500)
}

function stopQueueProcessor() {
  if (queueProcessor.value) clearInterval(queueProcessor.value)
}

function startTimeUpdate() {
  timeUpdateInterval.value = setInterval(() => {
    if (latestCandle.value) {
      const now = Date.now()
      remainingSec.value = (latestCandle.value.closeTime - now) / 1000
      if (remainingSec.value < 0) remainingSec.value = 0
    }
  }, 100)
}

function stopTimeUpdate() {
  if (timeUpdateInterval.value) clearInterval(timeUpdateInterval.value)
}

function updateOrderBookPressure(buyVol: number, sellVol: number) {
  const total = buyVol + sellVol
  if (total === 0) {
    orderBookPressure.value.buyPercentage = 50
    orderBookPressure.value.sellPercentage = 50
  } else {
    orderBookPressure.value.buyVolume = buyVol
    orderBookPressure.value.sellVolume = sellVol
    orderBookPressure.value.buyPercentage = (buyVol / total) * 100
    orderBookPressure.value.sellPercentage = (sellVol / total) * 100
  }
  recordCandleStory()
  updateMarketStatus()
}

function recordCandleStory() {
  if (!latestCandle.value) return
  
  const story = candleStory.value
  story.priceHistory.push(latestCandle.value.close)
  story.highestPrice = Math.max(story.highestPrice || latestCandle.value.close, latestCandle.value.high)
  story.lowestPrice = Math.min(story.lowestPrice || latestCandle.value.close, latestCandle.value.low)
  
  story.buyPressureHistory.push(orderBookPressure.value.buyPercentage)
  story.sellPressureHistory.push(orderBookPressure.value.sellPercentage)
  story.highestBuyPressure = Math.max(story.highestBuyPressure, orderBookPressure.value.buyPercentage)
  story.highestSellPressure = Math.max(story.highestSellPressure, orderBookPressure.value.sellPercentage)
  
  story.volumeProfile.push(latestCandle.value.volume)
  
  story.totalSamples = story.buyPressureHistory.length
  story.averageBuyPercentage = story.buyPressureHistory.reduce((a, b) => a + b, 0) / story.totalSamples
  story.averageSellPercentage = story.sellPressureHistory.reduce((a, b) => a + b, 0) / story.totalSamples
  
  generatePrediction()
}

function sendNotification(symbol: string, predictionType: string, confidence: number) {
  if ('Notification' in window && Notification.permission === 'granted') {
    const now = Date.now()
    const lastTime = lastNotificationTime.value[symbol] || 0
    
    if (now - lastTime >= NOTIFICATION_COOLDOWN) {
      lastNotificationTime.value[symbol] = now
      new Notification(`${symbol} - ${predictionType.toUpperCase()} Signal`, {
        body: `Confidence: ${confidence.toFixed(0)}%`,
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%234CAF50"/></svg>'
      })
    }
  }
}

function isHealthyCandleStory(): boolean {
  const story = candleStory.value
  if (story.priceHistory.length < 3) return false

  const recent3Prices = story.priceHistory.slice(-3)
  const recent3Volumes = story.volumeProfile.slice(-3)
  const avgRecentVol = recent3Volumes.reduce((a, b) => a + b, 0) / 3
  const avgVol = story.volumeProfile.reduce((a, b) => a + b, 0) / story.volumeProfile.length

  const priceRange = Math.max(...recent3Prices) - Math.min(...recent3Prices)
  const highPriceRange = priceRange > 0.1

  const volIncreasing = recent3Volumes[2] >= avgVol * 0.8

  return highPriceRange && volIncreasing
}

function generatePrediction() {
  const story = candleStory.value
  
  if (story.totalSamples < 5 || !latestCandle.value) {
    prediction.value = 'hold'
    predictionConfidence.value = 0
    return
  }

  priceVsMA.value = latestCandle.value.close > ma100.value ? 'above' : 'below'

  const currentCandle = latestCandle.value
  const prevCandle = candles.value[candles.value.length - 1]
  
  if (!prevCandle) {
    prediction.value = 'hold'
    predictionConfidence.value = 0
    return
  }

  let bullSignals = 0
  let bearSignals = 0

  // BREAKOUT DETECTION: Previous candle broke support/resistance
  const prevBrokeResistance = prevCandle.close > resistance.value && prevCandle.open <= resistance.value
  const prevBrokeSupport = prevCandle.close < support.value && prevCandle.open >= support.value

  // CONFIRMATION: Current candle sustains the breakout
  const currentConfirmsAboveResistance = currentCandle.close > resistance.value && currentCandle.close > currentCandle.open
  const currentConfirmsBelowSupport = currentCandle.close < support.value && currentCandle.close < currentCandle.open

  // HEALTHY VOLUME: Check if current candle has strong volume
  const avgVol = candleStory.value.volumeProfile.reduce((a, b) => a + b, 0) / candleStory.value.volumeProfile.length
  const isHealthyVolume = currentCandle.volume >= avgVol * 1.5

  // BUY SIGNAL: Resistance breakout + confirmation + healthy volume
  if (prevBrokeResistance && currentConfirmsAboveResistance && isHealthyVolume) {
    bullSignals += 3
  }

  // SELL SIGNAL: Support breakout + confirmation + healthy volume
  if (prevBrokeSupport && currentConfirmsBelowSupport && isHealthyVolume) {
    bearSignals += 3
  }

  // Additional strength: Check if MA100 > EMA200 for buy, vice versa for sell
  const ma100AboveEMA200 = ma100.value > ema200.value
  const ma100BelowEMA200 = ma100.value < ema200.value

  if (bullSignals > 0 && ma100AboveEMA200) {
    bullSignals += 1
  }

  if (bearSignals > 0 && ma100BelowEMA200) {
    bearSignals += 1
  }

  // Check order book pressure for extra confirmation
  if (bullSignals > 0 && orderBookPressure.value.buyPercentage > 55) {
    bullSignals += 0.5
  }

  if (bearSignals > 0 && orderBookPressure.value.sellPercentage > 55) {
    bearSignals += 0.5
  }

  // Final decision
  const prevPrediction = prediction.value

  if (bullSignals >= 3) {
    prediction.value = 'buy'
    predictionConfidence.value = Math.min(75 + (bullSignals * 5), 95)
  } else if (bearSignals >= 3) {
    prediction.value = 'sell'
    predictionConfidence.value = Math.min(75 + (bearSignals * 5), 95)
  } else {
    prediction.value = 'hold'
    predictionConfidence.value = 0
  }
}

function updateMarketStatus() {
  if (candles.value.length < 3) {
    marketStatus.value = 'neutral'
    return
  }

  const recent = candles.value.slice(-5)
  const avgVolume = recent.reduce((sum, c) => sum + c.volume, 0) / recent.length
  const priceRange = Math.max(...recent.map(c => c.high)) - Math.min(...recent.map(c => c.low))
  const rangeMid = (Math.max(...recent.map(c => c.high)) + Math.min(...recent.map(c => c.low))) / 2

  const closes = recent.map(c => c.close)
  const momentum = closes[closes.length - 1] - closes[0]
  const momentumPercent = Math.abs(momentum / rangeMid) * 100

  const highVolume = recent.some(c => c.volume >= avgVolume * 1.5)
  const strongPressure = Math.abs(orderBookPressure.value.buyPercentage - orderBookPressure.value.sellPercentage) > 15

  volatilityRange.value = priceRange

  if (highVolume && strongPressure && momentumPercent > 0.3) {
    marketStatus.value = 'buildup'
  } else if (!highVolume && momentumPercent < 0.2) {
    marketStatus.value = 'consolidation'
  } else {
    marketStatus.value = 'neutral'
  }
}

function copyToClipboard(text: string): void {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text)
      .then(() => {
        notificationStore.showNotification('success', 'top-right', 'copy', 'copied to clipboard!')
      })
      .catch(err => console.error('Clipboard write failed:', err))
  } else {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    try {
      document.execCommand('copy')
      notificationStore.showNotification('success', 'top-right', 'copy', 'copied to clipboard!')
    } catch (err) {
      console.error('Fallback copy failed:', err)
    }
    document.body.removeChild(textarea)
  }
}

onMounted(async () => {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission()
  }

  const allCandles = await getRecentKlines(props.symbol, INTERVAL, MAX_CANDLES)
  candles.value = allCandles
  ma100.value = calculateMA(candles.value, 100)
  ema200.value = calculateEMA(candles.value, 200)

  const { support: s, resistance: r } = computeSupportResistance(candles.value)
  support.value = s
  resistance.value = r

  if (candles.value.length) {
    const last = candles.value[candles.value.length - 1]
    latestCandle.value = { ...last, closed: false }
  }

  wsPrice.value = new WebSocket(`wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@trade`)
  wsPrice.value.onmessage = e => {
    const msg = JSON.parse(e.data)
    price.value = parseFloat(msg.p)
    if (latestCandle.value) {
      latestCandle.value.close = price.value
      latestCandle.value.high = Math.max(latestCandle.value.high, price.value)
      latestCandle.value.low = Math.min(latestCandle.value.low, price.value)
    }

    if (support.value && resistance.value && latestCandle.value) {
      result.value = evaluateResult(support.value, resistance.value, latestCandle.value)
    }
  }

  wsCandle.value = new WebSocket(`wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@kline_${INTERVAL}`)
  wsCandle.value.onmessage = e => {
    const msg = JSON.parse(e.data)
    const k = msg.k

    if (!latestCandle.value || latestCandle.value.openTime !== k.t) {
      latestCandle.value = {
        openTime: k.t,
        open: +k.o,
        high: +k.h,
        low: +k.l,
        close: +k.c,
        volume: +k.v,
        closeTime: k.T,
        closed: k.x
      }
    } else {
      latestCandle.value.high = +k.h
      latestCandle.value.low = +k.l
      latestCandle.value.close = +k.c
      latestCandle.value.volume = +k.v
      latestCandle.value.closed = k.x
    }

    if (k.x) {
      candles.value.push(latestCandle.value)
      if (candles.value.length > MAX_CANDLES) candles.value = candles.value.slice(-MAX_CANDLES)

      orderPlacedForCandleId.value = false

      ma100.value = calculateMA(candles.value, 100)
      ema200.value = calculateEMA(candles.value, 200)

      const { support: s, resistance: r } = computeSupportResistance(candles.value)
      support.value = s
      resistance.value = r
      result.value = evaluateResult(support.value, resistance.value, latestCandle.value)

      candleStory.value.highestPrice = Math.max(candleStory.value.highestPrice, latestCandle.value.high)
      candleStory.value.lowestPrice = Math.min(candleStory.value.lowestPrice || latestCandle.value.low, latestCandle.value.low)
      candleStory.value.priceHistory.push(latestCandle.value.close)
      candleStory.value.volumeProfile.push(latestCandle.value.volume)
      candleStory.value.totalSamples = candleStory.value.priceHistory.length
      candleStory.value.buyPressureHistory.push(orderBookPressure.value.buyPercentage)
      candleStory.value.sellPressureHistory.push(orderBookPressure.value.sellPercentage)

      prediction.value = 'hold'
      predictionConfidence.value = 0
      isNotificationSent.value = false
      sustainedSeconds.value = 0
    }
  }

  wsOrderBook.value = new WebSocket(`wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@depth5`)
  wsOrderBook.value.onmessage = e => {
    const msg = JSON.parse(e.data)
    const bids = msg.b || []
    const asks = msg.a || []

    const buyVolume = bids.reduce((sum: number, bid: any[]) => sum + parseFloat(bid[1]), 0)
    const sellVolume = asks.reduce((sum: number, ask: any[]) => sum + parseFloat(ask[1]), 0)

    updateOrderBookPressure(buyVolume, sellVolume)
  }

  startQueueProcessor()
  startTimeUpdate()
  timePrediction()
})

onBeforeUnmount(() => {
  wsPrice.value?.close()
  wsCandle.value?.close()
  wsOrderBook.value?.close()
  stopQueueProcessor()
  stopTimeUpdate()
  if (intervalId) clearInterval(intervalId)
})

function timePrediction(): void {
    if (intervalId) clearInterval(intervalId)

    intervalId = window.setInterval(() => {
        if (!isDecisionTime.value) {
            sustainedSeconds.value = 0
            lastPrediction = null
            return
        }

        if(prediction.value != "hold" && !props.isOpen){
            const currentPrediction = prediction.value

            if (currentPrediction === lastPrediction && currentPrediction !== null) {
                sustainedSeconds.value++
            } else {
                sustainedSeconds.value = 0
                lastPrediction = currentPrediction
            }

            if(sustainedSeconds.value >= 4){
                if(!isNotificationSent.value){
                    isNotificationSent.value = true
                    sendNotification(props.symbol.toUpperCase(), prediction.value, predictionConfidence.value)
                }
            }
        }else{
            sustainedSeconds.value = 0
            lastPrediction = null
        }
    }, 1000)
}
</script>

<style scoped>
.spiker {
  width: 295px;
}

.spiker.open {
  background-color: rgb(255, 237, 202);
}

.time {
  text-align: center;
  font-size: 14px;
  font-weight: bold;
  margin-bottom: 8px;
  color: #666;
}

.icon-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
}

.break { color: #e74c3c; font-weight: bold; }
.above { color: #00b36b; font-weight: bold; }
.below { color: #e67e22; font-weight: bold; }

.market-status {
  margin-top: 10px;
  padding: 0;
  text-align: center;
  border-radius: 4px;
  background-color: #f0f0f0;
}

.market-status.buy {
  background-color: #34db4f;
}

.market-status.sell {
  background-color: #f17b5e;
}

.market-status.neutral {
  background-color: #e5e7eb;
}

.status-badge {
  font-size: 12px;
  font-weight: bold;
  padding: 4px 8px;
}

.market-status.neutral .status-badge {
  color: #6b7280;
}

.prediction-display {
  margin-top: 8px;
  padding: 8px;
  border-radius: 4px;
  animation: pulse 0.6s ease-in-out;
}

.prediction-display.prediction-buy {
  background-color: #dcfce7;
  border: 2px solid #22c55e;
}

.prediction-display.prediction-sell {
  background-color: #fee2e2;
  border: 2px solid #ef4444;
}

.prediction-display.prediction-hold {
  background-color: #fef3c7;
  border: 2px solid #f59e0b;
}

.prediction-badge {
  display: block;
  font-size: 13px;
  font-weight: bold;
  margin-bottom: 4px;
}

.prediction-display.prediction-buy .prediction-badge {
  color: #15803d;
}

.prediction-display.prediction-sell .prediction-badge {
  color: #b91c1c;
}

.prediction-display.prediction-hold .prediction-badge {
  color: #b45309;
}

.prediction-confidence {
  display: block;
  font-size: 11px;
  color: #666;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.8; }
}

.ma-display {
  margin-top: 6px;
  display: flex;
  gap: 8px;
  justify-content: center;
  align-items: center;
  font-size: 12px;
}

.ma-label {
  font-weight: bold;
  color: #333;
}

.ma-status {
  padding: 2px 8px;
  border-radius: 12px;
  font-weight: bold;
  font-size: 11px;
}

.ma-status.above {
  background-color: #dcfce7;
  color: #15803d;
  border: 1px solid #22c55e;
}

.ma-status.below {
  background-color: #fee2e2;
  color: #b91c1c;
  border: 1px solid #ef4444;
}

.spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  border-top-color: #fff;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style> -->