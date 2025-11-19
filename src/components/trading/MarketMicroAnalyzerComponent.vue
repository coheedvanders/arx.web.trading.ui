<template>
  <div class="micro-analyzer mr-sm mb-sm">
    <div class="prediction-display">
      <div class="text-center">{{ symbol }}</div>
      <div class="text-center">{{ remainingTime }}</div>
      
      <div class="zone-info">
        <span class="zone-label">Zone:</span>
        <span class="zone-type" :class="currentZone.type.toLowerCase()">{{ currentZone.type }}</span>
        <span class="zone-price">{{ currentZone.level?.toFixed(2) || 'N/A' }}</span>
      </div>

      <div class="current-prediction" :class="currentPrediction?.toLowerCase()">
        <span class="label">Next 1m:</span>
        <span class="value">{{ currentPrediction || '...' }}</span>
        <span class="confidence">Confidence: {{ predictionConfidence }}%</span>
      </div>
    </div>

    <div class="metrics-section">
      <div class="metric-row">
        <div class="metric">
          <span class="metric-label">Body Strength:</span>
          <span class="metric-value">{{ (candleStructure.bodyStrength * 100).toFixed(0) }}%</span>
        </div>
        <div class="metric">
          <span class="metric-label">Wick Ratio:</span>
          <span class="metric-value">U:{{ candleStructure.wickStrength.upper.toFixed(4) }} / L:{{ candleStructure.wickStrength.lower.toFixed(4) }}</span>
        </div>
      </div>
      <div class="metric-row">
        <div class="metric">
          <span class="metric-label">OB Ratio:</span>
          <span class="metric-value">{{ bidAskRatio.toFixed(2) }}</span>
        </div>
        <div class="metric">
          <span class="metric-label">Delta:</span>
          <span class="metric-value" :class="currentDelta > 0 ? 'positive' : 'negative'">{{ (currentDelta * 100).toFixed(1) }}%</span>
        </div>
      </div>
    </div>

    <div class="history-section">
      <h3>Last 10 Predictions</h3>
      <div v-if="tradeHistory.length < tradeHistoryLength" class="preloader-text">
        <span>Capturing {{ tradeHistory.length }}/{{ tradeHistoryLength }} candles...</span>
      </div>
      <div class="history-grid">
        <div v-for="(guess, idx) in predictionHistory" :key="idx" class="history-item" :class="guess.result">
          <div>{{ guess.confidence }}%</div>
          <div class="guess">{{ guess.prediction }}</div>
          <div class="result">{{ guess.result === 'correct' ? '✓' : guess.result === 'incorrect' ? '✗' : '?' }}</div>
        </div>
      </div>
      <div class="accuracy">
        <span>Accuracy: {{ accuracyPercent }}% ({{ correctGuesses }}/{{ predictionHistory.length }})</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

interface Trade {
  price: number
  quantity: number
  isBuyerMaker: boolean
  timestamp: number
}

interface OrderBookLevel {
  price: number
  quantity: number
}

interface OrderBookSnapshot {
  timestamp: number
  bidVolume: number
  askVolume: number
  bidAskRatio: number
  topBidPrice: number
  topAskPrice: number
  spread: number
}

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

interface CandleStructure {
  bodyStrength: number
  wickStrength: { upper: number; lower: number }
  isRejection: boolean
  closePosition: number
}

interface PriceZone {
  price: number
  type: 'DEMAND' | 'SUPPLY'
  strength: number
  touchCount: number
  lastTouchTime: number
}

interface ZoneReaction {
  zone: PriceZone | null
  historicalBounceRate: number
  currentAccumulation: boolean
  aggressiveDirection: 'BUY' | 'SELL' | 'NEUTRAL'
  matchesHistoricalPattern: boolean
}

interface PredictionRecord {
  prediction: 'UP' | 'DOWN'
  result: 'correct' | 'incorrect' | 'pending'
  candleClose: number
  confidence: number
  reasonCode: string
}

const props = defineProps<{
  symbol: string
}>()

const tradeHistory = ref<Trade[][]>([])
const currentCandle = ref<Candle | null>(null)
const currentTrades = ref<Trade[]>([])
const orderBookHistory = ref<OrderBookSnapshot[]>([])

const remainingTime = ref('00:00')

const orderBook = ref<{ bids: OrderBookLevel[]; asks: OrderBookLevel[] }>({
  bids: [],
  asks: []
})

const priceZones = ref<PriceZone[]>([])
const currentZone = ref<{ type: 'DEMAND' | 'SUPPLY' | 'NEUTRAL'; level: number | null }>({ type: 'NEUTRAL', level: null })
const zoneReactionHistory = ref<Map<number, { bounces: number; breaks: number }[]>>(new Map())

const currentPrediction = ref<'UP' | 'DOWN' | null>(null)
const predictionConfidence = ref(0)
const predictionHistory = ref<PredictionRecord[]>([])

const candleStructure = ref<CandleStructure>({ bodyStrength: 0, wickStrength: { upper: 0, lower: 0 }, isRejection: false, closePosition: 0 })

const wsTrade = ref<WebSocket | null>(null)
const wsCandle = ref<WebSocket | null>(null)
const wsOrderBook = ref<WebSocket | null>(null)

const buyVolume = ref(0)
const sellVolume = ref(0)
const bidAskRatio = ref(0)
const currentDelta = ref(0)

const tradeHistoryLength = ref(30)

let timer: number
let obTimer: number
const hasPrediction = ref(false)

const correctGuesses = computed(() =>
  predictionHistory.value.filter(p => p.result === 'correct').length
)

const accuracyPercent = computed(() => {
  if (predictionHistory.value.length === 0) return 0
  return Math.round((correctGuesses.value / predictionHistory.value.length) * 100)
})

function updateRemainingTime() {
  if (!currentCandle.value) return
  const remainingMs = currentCandle.value.closeTime - Date.now()
  if (remainingMs <= 0) {
    remainingTime.value = '00:00'
    return
  }
  const totalSeconds = Math.floor(remainingMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  remainingTime.value = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function analyzeCandleStructure(candle: Candle): CandleStructure {
  const bodySize = Math.abs(candle.close - candle.open)
  const totalRange = candle.high - candle.low
  const bodyStrength = totalRange > 0 ? bodySize / totalRange : 0

  const upperWick = candle.high - Math.max(candle.close, candle.open)
  const lowerWick = Math.min(candle.close, candle.open) - candle.low

  const isRejection = upperWick > bodySize || lowerWick > bodySize
  const closePosition = totalRange > 0 ? (candle.close - candle.low) / totalRange : 0.5

  return { bodyStrength, wickStrength: { upper: upperWick, lower: lowerWick }, isRejection, closePosition }
}

function findPriceZones(allTrades: Trade[]): PriceZone[] {
  const prices = allTrades.map(t => t.price).sort((a, b) => a - b)
  const zones: PriceZone[] = []

  const binSize = prices[prices.length - 1] * 0.001 // 0.1% bins

  for (let i = 0; i < prices.length; i += Math.ceil(prices.length / 20)) {
    const clusterStart = prices[i]
    const clusterPrices = prices.filter(p => Math.abs(p - clusterStart) < binSize)

    if (clusterPrices.length > 3) {
      const avgPrice = clusterPrices.reduce((a, b) => a + b) / clusterPrices.length
      zones.push({
        price: avgPrice,
        type: Math.random() > 0.5 ? 'DEMAND' : 'SUPPLY', // Will be determined by price action
        strength: clusterPrices.length / prices.length,
        touchCount: 1,
        lastTouchTime: Date.now()
      })
    }
  }

  return zones
}

function classifyCurrentZone(currentPrice: number, zones: PriceZone[]): { type: 'DEMAND' | 'SUPPLY' | 'NEUTRAL'; level: number | null } {
  const tolerance = currentPrice * 0.002

  const nearZone = zones.find(z => Math.abs(currentPrice - z.price) < tolerance)
  if (!nearZone) return { type: 'NEUTRAL', level: null }

  return { type: nearZone.type, level: nearZone.price }
}

function analyzeZoneReaction(
  zone: { type: 'DEMAND' | 'SUPPLY' | 'NEUTRAL'; level: number | null },
  obSnapshot: OrderBookSnapshot,
  currentTrades: Trade[],
  currentCandle: Candle
): ZoneReaction {
  if (!zone.level) {
    return { zone: null, historicalBounceRate: 0, currentAccumulation: false, aggressiveDirection: 'NEUTRAL', matchesHistoricalPattern: false }
  }

  const buyVol = currentTrades.filter(t => t.isBuyerMaker).reduce((s, t) => s + t.quantity, 0)
  const sellVol = currentTrades.filter(t => !t.isBuyerMaker).reduce((s, t) => s + t.quantity, 0)

  const aggressiveDirection = buyVol > sellVol ? 'BUY' : sellVol > buyVol ? 'SELL' : 'NEUTRAL'
  const currentAccumulation = zone.type === 'DEMAND' && buyVol > sellVol || zone.type === 'SUPPLY' && sellVol > buyVol

  const historicalReactions = zoneReactionHistory.value.get(zone.level) || []
  const historicalBounceRate = historicalReactions.length > 0
    ? historicalReactions.filter(r => r.bounces > r.breaks).length / historicalReactions.length
    : 0.5

  const matchesHistoricalPattern = zone.type === 'DEMAND'
    ? aggressiveDirection === 'BUY' && currentAccumulation
    : aggressiveDirection === 'SELL' && currentAccumulation

  return { zone: null, historicalBounceRate, currentAccumulation, aggressiveDirection, matchesHistoricalPattern }
}

function captureOrderBookSnapshot() {
  const bidVol = orderBook.value.bids.reduce((s, b) => s + b.quantity, 0)
  const askVol = orderBook.value.asks.reduce((s, a) => s + a.quantity, 0)

  orderBookHistory.value.push({
    timestamp: Date.now(),
    bidVolume: bidVol,
    askVolume: askVol,
    bidAskRatio: askVol > 0 ? bidVol / askVol : 0,
    topBidPrice: orderBook.value.bids[0]?.price || 0,
    topAskPrice: orderBook.value.asks[0]?.price || 0,
    spread: (orderBook.value.asks[0]?.price || 0) - (orderBook.value.bids[0]?.price || 0)
  })

  if (orderBookHistory.value.length > 60) {
    orderBookHistory.value.shift()
  }
}

function connectTradeSocket() {
  try {
    wsTrade.value = new WebSocket(
      `wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@aggTrade`
    )

    wsTrade.value.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      const trade: Trade = {
        price: parseFloat(msg.p),
        quantity: parseFloat(msg.q),
        isBuyerMaker: !msg.m,
        timestamp: msg.T
      }

      currentTrades.value.push(trade)

      if (trade.isBuyerMaker) {
        buyVolume.value += trade.quantity
      } else {
        sellVolume.value += trade.quantity
      }

      const total = buyVolume.value + sellVolume.value
      currentDelta.value = total > 0 ? (buyVolume.value - sellVolume.value) / total : 0
    }

    wsTrade.value.onerror = () => console.error('Trade socket error')
  } catch (error) {
    console.error('Trade socket error:', error)
  }
}

function connectCandleSocket() {
  try {
    wsCandle.value = new WebSocket(
      `wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@kline_1m`
    )

    wsCandle.value.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      const k = msg.k

      const candle: Candle = {
        openTime: k.t,
        open: +k.o,
        high: +k.h,
        low: +k.l,
        close: +k.c,
        volume: +k.v,
        closeTime: k.T,
        closed: k.x
      }

      if (currentCandle.value && currentCandle.value.closed && !candle.closed) {
        tradeHistory.value.push([...currentTrades.value])

        if (tradeHistory.value.length > tradeHistoryLength.value) {
          tradeHistory.value.shift()
        }

        if (predictionHistory.value.length > 1) {
          const lastGuess = predictionHistory.value[predictionHistory.value.length - 2]
          if (lastGuess.result === 'pending') {
            const wasCorrect = (lastGuess.prediction === 'UP' && currentCandle.value.close > currentCandle.value.open) ||
                               (lastGuess.prediction === 'DOWN' && currentCandle.value.close < currentCandle.value.open)
            lastGuess.result = wasCorrect ? 'correct' : 'incorrect'
            lastGuess.candleClose = currentCandle.value.close
          }
        }

        currentTrades.value = []
        buyVolume.value = 0
        sellVolume.value = 0
        currentPrediction.value = null
        hasPrediction.value = false
      }

      currentCandle.value = candle
      candleStructure.value = analyzeCandleStructure(candle)

      const timeUntilClose = (candle.closeTime - Date.now()) / 1000

      if (!hasPrediction.value && timeUntilClose <= 5 && timeUntilClose > 1 && tradeHistory.value.length >= tradeHistoryLength.value) {
        hasPrediction.value = true
        makePrediction()
      }
    }

    wsCandle.value.onerror = () => console.error('Candle socket error')
  } catch (error) {
    console.error('Candle socket error:', error)
  }
}

function connectOrderBookSocket() {
  try {
    wsOrderBook.value = new WebSocket(
      `wss://fstream.binance.com/ws/${props.symbol.toLowerCase()}@depth20`
    )

    wsOrderBook.value.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      orderBook.value = {
        bids: msg.b.map((b: any) => ({ price: parseFloat(b[0]), quantity: parseFloat(b[1]) })),
        asks: msg.a.map((a: any) => ({ price: parseFloat(a[0]), quantity: parseFloat(a[1]) }))
      }

      const totalBidQty = orderBook.value.bids.reduce((sum, b) => sum + b.quantity, 0)
      const totalAskQty = orderBook.value.asks.reduce((sum, a) => sum + a.quantity, 0)
      bidAskRatio.value = totalAskQty > 0 ? totalBidQty / totalAskQty : 0
    }

    wsOrderBook.value.onerror = () => console.error('Order book socket error')
  } catch (error) {
    console.error('Order book socket error:', error)
  }
}

function makePrediction() {
  if (!currentCandle.value || tradeHistory.value.length < tradeHistoryLength.value) return

  const allHistoricalTrades = tradeHistory.value.flat()

  // Identify zones from last 20 candles
  priceZones.value = findPriceZones(allHistoricalTrades.slice(-allHistoricalTrades.length / 2))

  // Classify current price zone
  currentZone.value = classifyCurrentZone(currentCandle.value.close, priceZones.value)

  // Get latest OB snapshot
  const latestOB = orderBookHistory.value[orderBookHistory.value.length - 1] || {
    timestamp: Date.now(),
    bidVolume: 0,
    askVolume: 0,
    bidAskRatio: 1,
    topBidPrice: 0,
    topAskPrice: 0,
    spread: 0
  }

  // Analyze zone reaction
  const zoneReaction = analyzeZoneReaction(currentZone.value, latestOB, currentTrades.value, currentCandle.value)

  // Historical aggression analysis
  const last5Trades = tradeHistory.value.slice(-5)
  let buyCount = 0
  let sellCount = 0

  last5Trades.forEach(trades => {
    trades.forEach(t => {
      if (t.isBuyerMaker) buyCount++
      else sellCount++
    })
  })

  const historicalBias = buyCount > sellCount ? 'BUY' : 'SELL'

  // Composite scoring
  let bullishScore = 0
  let bearishScore = 0
  let reasonCode = ''

  // Zone-based scoring
  if (currentZone.value.type === 'DEMAND' && zoneReaction.matchesHistoricalPattern) {
    bullishScore += 3 * zoneReaction.historicalBounceRate
    reasonCode += 'ZONE_DEMAND_MATCH|'
  } else if (currentZone.value.type === 'SUPPLY' && zoneReaction.matchesHistoricalPattern) {
    bearishScore += 3 * zoneReaction.historicalBounceRate
    reasonCode += 'ZONE_SUPPLY_MATCH|'
  }

  // Current delta flow
  if (currentDelta.value > 0.1) {
    bullishScore += 2
    reasonCode += 'POSITIVE_DELTA|'
  } else if (currentDelta.value < -0.1) {
    bearishScore += 2
    reasonCode += 'NEGATIVE_DELTA|'
  }

  // OB imbalance
  if (latestOB.bidAskRatio > 1.08) {
    bullishScore += Math.min(2, (latestOB.bidAskRatio - 1) * 3)
  } else if (latestOB.bidAskRatio < 0.92) {
    bearishScore += Math.min(2, (1 - latestOB.bidAskRatio) * 3)
  }

  // Candle structure
  if (candleStructure.value.bodyStrength > 0.7) {
    if (currentCandle.value.close > currentCandle.value.open) {
      bullishScore += 1
      reasonCode += 'STRONG_BODY_UP|'
    } else {
      bearishScore += 1
      reasonCode += 'STRONG_BODY_DOWN|'
    }
  }

  // Wick rejection
  if (candleStructure.value.wickStrength.lower > candleStructure.value.wickStrength.upper * 1.5) {
    bullishScore += 1
    reasonCode += 'LOWER_WICK_REJECTION|'
  } else if (candleStructure.value.wickStrength.upper > candleStructure.value.wickStrength.lower * 1.5) {
    bearishScore += 1
    reasonCode += 'UPPER_WICK_REJECTION|'
  }

  const direction = bullishScore > bearishScore ? 'UP' : 'DOWN'
  const confidence = Math.min(99, Math.round(Math.abs(bullishScore - bearishScore) * 20))

  currentPrediction.value = direction
  predictionConfidence.value = confidence

  predictionHistory.value.push({
    prediction: direction,
    result: 'pending',
    candleClose: 0,
    confidence,
    reasonCode
  })

  if (predictionHistory.value.length > 10) predictionHistory.value.shift()

  console.log(`[PRED] ${direction} (${confidence}%) | Zone: ${currentZone.value.type} | ${reasonCode}`)
}

onMounted(() => {
  connectTradeSocket()
  connectCandleSocket()
  connectOrderBookSocket()

  timer = window.setInterval(updateRemainingTime, 1000)
  obTimer = window.setInterval(captureOrderBookSnapshot, 1000)
})

onBeforeUnmount(() => {
  wsTrade.value?.close()
  wsCandle.value?.close()
  wsOrderBook.value?.close()
  clearInterval(timer)
  clearInterval(obTimer)
})
</script>

<style scoped>
.micro-analyzer {
  padding: 16px;
  background: #1a1a1a;
  border-radius: 8px;
  color: #fff;
  width: 525px;
}

.prediction-display {
  margin-bottom: 20px;
}

.zone-info {
  display: flex;
  gap: 8px;
  justify-content: center;
  align-items: center;
  margin-bottom: 12px;
  font-size: 12px;
}

.zone-label {
  color: #888;
  font-weight: bold;
}

.zone-type {
  padding: 2px 6px;
  border-radius: 3px;
  font-weight: bold;
  
  &.demand {
    background: rgba(16, 185, 129, 0.3);
    color: #10b981;
  }

  &.supply {
    background: rgba(239, 68, 68, 0.3);
    color: #ef4444;
  }

  &.neutral {
    background: rgba(100, 100, 100, 0.3);
    color: #888;
  }
}

.zone-price {
  font-weight: bold;
  font-size: 11px;
}

.current-prediction {
  padding: 16px;
  border-radius: 6px;
  border-left: 4px solid #666;
  background: rgba(100, 100, 100, 0.2);
  display: flex;
  justify-content: space-between;
  align-items: center;

  &.up {
    border-left-color: #10b981;
    background: rgba(16, 185, 129, 0.15);
  }

  &.down {
    border-left-color: #ef4444;
    background: rgba(239, 68, 68, 0.15);
  }
}

.label {
  color: #aaa;
  font-size: 12px;
  font-weight: bold;
}

.value {
  font-size: 20px;
  font-weight: bold;
}

.confidence {
  color: #888;
  font-size: 12px;
}

.metrics-section {
  margin-bottom: 20px;
  padding: 12px;
  background: rgba(100, 100, 100, 0.1);
  border-radius: 6px;
}

.metric-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }
}

.metric {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  padding: 6px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 3px;
}

.metric-label {
  color: #888;
  font-weight: bold;
}

.metric-value {
  color: #fff;
  font-weight: bold;

  &.positive {
    color: #10b981;
  }

  &.negative {
    color: #ef4444;
  }
}

.history-section {
  margin-bottom: 20px;
}

.history-section h3 {
  margin: 0 0 12px 0;
  font-size: 14px;
  color: #aaa;
}

.history-grid {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 6px;
  margin-bottom: 8px;
}

.history-item {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: #2a2a2a;
  font-size: 9px;
  font-weight: bold;
  border: 1px solid #444;

  &.correct {
    background: rgba(16, 185, 129, 0.2);
    border-color: #10b981;
    color: #10b981;
  }

  &.incorrect {
    background: rgba(239, 68, 68, 0.2);
    border-color: #ef4444;
    color: #ef4444;
  }

  &.pending {
    background: rgba(100, 100, 100, 0.2);
    border-color: #666;
    color: #888;
  }
}

.guess {
  font-size: 8px;
}

.result {
  font-size: 11px;
  line-height: 1;
}

.accuracy {
  font-size: 12px;
  color: #aaa;
}

.preloader-text {
  text-align: center;
  padding: 12px;
  font-size: 12px;
  color: #888;
  margin-bottom: 12px;
  background: rgba(100, 100, 100, 0.1);
  border-radius: 4px;
  border: 1px dashed #555;
}
</style>