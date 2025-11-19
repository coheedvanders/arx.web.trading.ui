// src/stores/accountStream.ts
import { defineStore } from 'pinia'
import { ref, onUnmounted, computed } from 'vue'

interface OpenPosition {
  symbol: string
  side: 'BUY' | 'SELL'
  entryPrice: number
  quantity: number
  tp: number
  sl: number
  openTime: number
  pnlHistory: PnLSnapshot[]
  highestPnL: number
  lowestPnL: number
}

interface PnLSnapshot {
  timestamp: number
  currentPrice: number
  pnlPercent: number
  pnlAbsolute: number
}

interface PnLStats {
  currentPnL: number
  currentPnLPercent: number
  highestPnL: number
  lowestPnL: number
  peakPrice: number
  lowestPrice: number
  maxDrawdown: number
  pnlHistory: PnLSnapshot[]
}

export const useBinanceAccountStore = defineStore('binance-account', () => {
  const positions = ref<any[]>([])
  const balance = ref<number>(0)
  const pnl = ref<number>(0)
  const isStreaming = ref(false)
  let ws: WebSocket | null = null
  let reconnectTimer: number | null = null
  let keepAliveTimer: number | null = null

  // PnL tracking
  const pnlTracking = ref<Map<string, OpenPosition>>(new Map())
  const closedPositionStats = ref<Map<string, PnLStats>>(new Map())
  const priceFeeds = ref<Map<string, WebSocket>>(new Map())

  const isAlive = computed(() => ws !== null && ws.readyState === WebSocket.OPEN)

  const lastEvent = new Map<string, number>()
  const lastNotification = new Map<string, number>()

  async function getListenKey(): Promise<string> {
    const response = await fetch('https://fapi.binance.com/fapi/v1/listenKey', {
      method: 'POST',
      headers: { 'X-MBX-APIKEY': import.meta.env.VITE_API_BINANCE_ACCOUNT_KEY }
    })
    const data = await response.json()
    return data.listenKey
  }

  async function keepListenKeyAlive(listenKey: string) {
    try {
      await fetch(`https://fapi.binance.com/fapi/v1/listenKey`, {
        method: 'PUT',
        headers: { 'X-MBX-APIKEY': import.meta.env.VITE_API_BINANCE_ACCOUNT_KEY }
      })
      console.log('Listen key renewed')
    } catch (err) {
      console.error('Failed to renew listen key', err)
      reconnect()
    }
  }

  function startPriceFeed(symbol: string) {
    if (priceFeeds.value.has(symbol)) return

    const wsPrice = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@trade`)
    wsPrice.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      const currentPrice = parseFloat(msg.p)
      updatePnL(symbol, currentPrice)
    }

    wsPrice.onerror = () => {
      console.error(`Price feed error for ${symbol}`)
      priceFeeds.value.delete(symbol)
    }

    wsPrice.onclose = () => {
      console.log(`Price feed closed for ${symbol}`)
      priceFeeds.value.delete(symbol)
    }

    priceFeeds.value.set(symbol, wsPrice)
  }

  function stopPriceFeed(symbol: string) {
    const wsPrice = priceFeeds.value.get(symbol)
    if (wsPrice) {
      wsPrice.close()
      priceFeeds.value.delete(symbol)
    }
  }

  function addOpenPosition(symbol: string, side: string, entryPrice: number, quantity: number, tp: number, sl: number) {
    const position: OpenPosition = {
      symbol,
      side: side as 'BUY' | 'SELL',
      entryPrice,
      quantity,
      tp,
      sl,
      openTime: Date.now(),
      pnlHistory: [
        {
          timestamp: Date.now(),
          currentPrice: entryPrice,
          pnlPercent: 0,
          pnlAbsolute: 0
        }
      ],
      highestPnL: 0,
      lowestPnL: 0
    }

    pnlTracking.value.set(symbol, position)
    startPriceFeed(symbol)
    console.log(`[PnL] Position opened: ${symbol} ${side} @ ${entryPrice}`)
  }

  function updatePnL(symbol: string, currentPrice: number) {
    const position = pnlTracking.value.get(symbol)
    if (!position) return

    const pnlAbsolute = position.side === 'BUY'
      ? (currentPrice - position.entryPrice) * position.quantity
      : (position.entryPrice - currentPrice) * position.quantity

    const pnlPercent = position.side === 'BUY'
      ? ((currentPrice - position.entryPrice) / position.entryPrice) * 100
      : ((position.entryPrice - currentPrice) / position.entryPrice) * 100

    // Update highs and lows
    if (pnlPercent > position.highestPnL) {
      position.highestPnL = pnlPercent
    }
    if (pnlPercent < position.lowestPnL) {
      position.lowestPnL = pnlPercent
    }

    // Record snapshot
    const snapshot: PnLSnapshot = {
      timestamp: Date.now(),
      currentPrice,
      pnlPercent,
      pnlAbsolute
    }

    position.pnlHistory.push(snapshot)

    // Keep only last 1000 snapshots
    if (position.pnlHistory.length > 1000) {
      position.pnlHistory = position.pnlHistory.slice(-1000)
    }
  }

  function closePosition(symbol: string) {
    const position = pnlTracking.value.get(symbol)
    if (!position) return null

    const stats = calculateStats(position)
    closedPositionStats.value.set(symbol, stats)

    console.log(`[PnL] Position closed: ${symbol}`)
    console.log(`  Final PnL: ${stats.currentPnLPercent.toFixed(2)}%`)
    console.log(`  Highest: ${stats.highestPnL.toFixed(2)}%`)
    console.log(`  Lowest: ${stats.lowestPnL.toFixed(2)}%`)
    console.log(`  Max Drawdown: ${stats.maxDrawdown.toFixed(2)}%`)

    stopPriceFeed(symbol)
    pnlTracking.value.delete(symbol)
    return stats
  }

  function calculateStats(position: OpenPosition): PnLStats {
    if (position.pnlHistory.length === 0) {
      return {
        currentPnL: 0,
        currentPnLPercent: 0,
        highestPnL: 0,
        lowestPnL: 0,
        peakPrice: position.entryPrice,
        lowestPrice: position.entryPrice,
        maxDrawdown: 0,
        pnlHistory: []
      }
    }

    const latest = position.pnlHistory[position.pnlHistory.length - 1]
    const prices = position.pnlHistory.map(s => s.currentPrice)
    const peakPrice = Math.max(...prices)
    const lowestPrice = Math.min(...prices)

    // Calculate max drawdown from peak
    let maxDD = 0
    for (let i = 0; i < position.pnlHistory.length; i++) {
      const currentPnL = position.pnlHistory[i].pnlPercent
      const peakSoFar = Math.max(...position.pnlHistory.slice(0, i + 1).map(s => s.pnlPercent))
      const dd = peakSoFar - currentPnL
      if (dd > maxDD) maxDD = dd
    }

    return {
      currentPnL: latest.pnlAbsolute,
      currentPnLPercent: latest.pnlPercent,
      highestPnL: position.highestPnL,
      lowestPnL: position.lowestPnL,
      peakPrice,
      lowestPrice,
      maxDrawdown: maxDD,
      pnlHistory: position.pnlHistory
    }
  }

  function getOpenPositionStats(symbol: string): PnLStats | null {
    const position = pnlTracking.value.get(symbol)
    if (!position) return null
    return calculateStats(position)
  }

  async function startStream() {
    if (isStreaming.value) return
    isStreaming.value = true

    const listenKey = await getListenKey()
    const wsUrl = `wss://fstream.binance.com/ws/${listenKey}`

    ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      console.log('Connected to Binance account stream.')

      // renew listen key every 30 minutes
      keepAliveTimer = window.setInterval(() => keepListenKeyAlive(listenKey), 30 * 60 * 1000)
    }

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)

      if (data.e === 'ACCOUNT_UPDATE') {
        balance.value = parseFloat(data.a.B[0].wb)
        pnl.value = parseFloat(data.a.PS[0]?.up || '0')
      }

      if (data.e === 'ORDER_TRADE_UPDATE') {
        const symbol = data.o.s
        const status = data.o.X
        const side = data.o.S
        const price = parseFloat(data.o.ap)
        const quantity = parseFloat(data.o.q)
        const tp = parseFloat(data.o.tp || '0')
        const sl = parseFloat(data.o.sl || '0')

        handleTradeUpdate(symbol, status, side, price, quantity, tp, sl)
      }
    }

    ws.onerror = (err) => {
      console.error('Binance stream error:', err)
    }

    ws.onclose = () => {
      console.log('Binance stream closed.')
      isStreaming.value = false
      ws = null
      if (keepAliveTimer) clearInterval(keepAliveTimer)
      reconnect()
    }
  }

  function handleTradeUpdate(symbol: string, status: string, side: string, price: number, quantity: number, tp: number, sl: number) {
    const now = Date.now()
    const last = lastEvent.get(symbol) || 0
    if (now - last < 2000) return
    lastEvent.set(symbol, now)

    const notifyCooldown = 10000
    const lastNotifyTime = lastNotification.get(symbol) || 0
    if (now - lastNotifyTime < notifyCooldown) return
    lastNotification.set(symbol, now)

    if (status === 'FILLED' && !positions.value.some(p => p.symbol === symbol)) {
      positions.value.push({ symbol })
      addOpenPosition(symbol, side, price, quantity, tp, sl)
      notify(`Position opened for ${symbol}`)
      speak(`Position opened for ${symbol}`)
    }

    if (['CANCELED', 'EXPIRED', 'CLOSED'].includes(status)) {
      positions.value = positions.value.filter(p => p.symbol !== symbol)
      closePosition(symbol)
      notify(`Position closed for ${symbol}`)
      speak(`Position closed for ${symbol}`)
    }
  }

  function reconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer)
    reconnectTimer = window.setTimeout(() => {
      console.log('Reconnecting Binance account stream...')
      startStream()
    }, 5000)
  }

  function speak(message: string) {
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.rate = 1
    utterance.pitch = 1
    utterance.volume = 1
    window.speechSynthesis.speak(utterance)
  }

  function notify(message: string) {
    if (!('Notification' in window)) return
    if (Notification.permission === 'granted') {
      new Notification(message)
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') new Notification(message)
      })
    }
  }

  function stopStream() {
    if (ws) ws.close()
    ws = null
    isStreaming.value = false
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (keepAliveTimer) clearInterval(keepAliveTimer)

    // Close all price feeds
    priceFeeds.value.forEach(priceFeed => {
      priceFeed.close()
    })
    priceFeeds.value.clear()
    pnlTracking.value.clear()
  }

  function getStatus(): boolean {
    return ws !== null && ws.readyState === WebSocket.OPEN
  }

  onUnmounted(stopStream)

  return {
    positions,
    balance,
    pnl,
    isStreaming,
    isAlive,
    pnlTracking,
    closedPositionStats,
    startStream,
    stopStream,
    getStatus,
    getOpenPositionStats,
    addOpenPosition,
    closePosition
  }
})