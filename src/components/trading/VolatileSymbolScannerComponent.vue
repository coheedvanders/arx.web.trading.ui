<template>
  <div class="scanner-container">
    <CardComponent
      v-for="sym in topSymbols"
      :key="sym.symbol"
      class="scanner-card pa-md mb-sm"
    >
      <CardHeaderComponent>
        <div class="header">
          <h4>{{ sym.symbol }}</h4>
        </div>
      </CardHeaderComponent>
      <CardBodyComponent>
        <div class="stat-row">
          <span>Change:</span>
          <span :class="sym.priceChangePercent >= 0 ? 'up' : 'down'">
            {{ sym.priceChangePercent.toFixed(2) }}%
          </span>
        </div>
        <div class="stat-row">
          <span>Volume:</span>
          <span>{{ formatNumber(sym.quoteVolume) }}</span>
        </div>
        <div class="stat-row">
          <span>Last Price:</span>
          <span>{{ formatNumber(sym.lastPrice) }}</span>
        </div>
      </CardBodyComponent>
    </CardComponent>
    <button @click="fetchTopFutures" class="refresh-btn">Refresh</button>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import CardComponent from '../shared/card/CardComponent.vue'
import CardHeaderComponent from '../shared/card/CardHeaderComponent.vue'
import CardBodyComponent from '../shared/card/CardBodyComponent.vue'

interface FuturesSymbol {
  symbol: string
  priceChangePercent: number
  quoteVolume: number
  lastPrice: number
}

const topSymbols = ref<FuturesSymbol[]>([])

function formatNumber(value: number) {
  if (value >= 1e6) return (value / 1e6).toFixed(1) + 'M'
  if (value >= 1e3) return (value / 1e3).toFixed(1) + 'K'
  return value.toFixed(2)
}

async function fetchTopFutures() {
  try {
    const res = await fetch(import.meta.env.VITE_ORDER_MAKER_API + '/get-futures-ticker')
    const data = await res.json()

    const IGNORE_SYMBOLS = [
      "AGIXUSDT","CTKUSDT","CVXUSDT","DGBUSDT","GLMRUSDT","IDEXUSDT","KLAYUSDT",
      "MDTUSDT","OCEANUSDT","RADUSDT","SLPUSDT","SNTUSDT","STPTUSDT","STRAXUSDT",
      "UNFIUSDT","WAVESUSDT","1000WHYUSDT","1000CHEEMSUSDT","CHILLGUYUSDT",
      "MORPHOUSDT","THEUSDT","KEYUSDT","RENUSDT","ALPACAUSDT","ALPHAUSDT","AMBUSDT",
      "BALUSDT","BAKEUSDT","BLZUSDT","BNXUSDT","BONDUSDT","BSWUSDT","COMBOUSDT",
      "DARUSDT","DEFIUSDT","FTMUSDT","GIGGLEUSDT","HIFIUSDT","LEVERUSDT","LINAUSDT",
      "LOKAUSDT","LITUSDT","LOOMUSDT","MEMEFIUSDT","MKRUSDT","NEIROETHUSDT","OMNIUSDT",
      "ORBSUSDT","REEFUSDT","TROYUSDT","UXLINKUSDT","VIDTUSDT","XEMUSDT","BADGERUSDT",
      "NULSUSDT","OMGUSDT","STMXUSDT"
    ]

    const VOLATILITY_THRESHOLD = 0.03 // 3% daily range vs price
    const futuresSymbols = data.filter(
      (d: any) => d.symbol.endsWith('USDT') && !IGNORE_SYMBOLS.includes(d.symbol)
    )

    const computed = futuresSymbols.map((d: any) => {
      const high = parseFloat(d.highPrice)
      const low = parseFloat(d.lowPrice)
      const last = parseFloat(d.lastPrice)
      const priceChangePercent = parseFloat(d.priceChangePercent)
      const quoteVolume = parseFloat(d.quoteVolume)

      // Approximate volatility ratio (ATR proxy)
      const rangeRatio = (high - low) / last

      return {
        symbol: d.symbol,
        priceChangePercent,
        quoteVolume,
        lastPrice: last,
        rangeRatio
      }
    })

    // Filter by volatility and sort
    topSymbols.value = computed
      .filter((s: any) => s.rangeRatio >= VOLATILITY_THRESHOLD)
      .sort((a: any, b: any) => b.rangeRatio - a.rangeRatio)
      .slice(0, 10)
  } catch (err) {
    console.error(err)
  }
}


onMounted(() => fetchTopFutures())
</script>

<style scoped>
.scanner-container {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.scanner-card {
  width: 180px;
}

.header h4 {
  margin: 0;
}

.stat-row {
  display: flex;
  justify-content: space-between;
  margin: 4px 0;
}

.up {
  color: #22c55e;
  font-weight: bold;
}

.down {
  color: #ef4444;
  font-weight: bold;
}

.refresh-btn {
  margin-top: 12px;
  padding: 4px 12px;
  background-color: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.refresh-btn:hover {
  background-color: #2563eb;
}
</style>
