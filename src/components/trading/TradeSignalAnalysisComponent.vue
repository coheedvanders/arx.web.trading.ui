<template>
  <div class="container">
    <h1 class="title">Closed Trade PNL Distribution</h1>

    <div v-if="loading" class="loading">Loading trades...</div>
    <div v-else-if="!distribution" class="loading">Analyzing distribution...</div>

    <template v-else>
      <div class="summary-grid">
        <div
          v-for="(count, threshold) in distribution"
          :key="threshold"
          class="card"
          @click="openModal(threshold)"
        >
          <div class="card-label">&ge; {{ threshold }}%</div>
          <div class="card-value">{{ count }}</div>
        </div>
      </div>
    </template>

    <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal">
        <div class="modal-header">
          <h2>Trades ≥ {{ selectedThreshold }}%</h2>
          <button class="close-btn" @click="closeModal">✕</button>
        </div>
        <div class="modal-body">
          <table class="trade-table">
            <thead>
              <tr>
                <th>Entry Time</th>
                <th>Symbol</th>
                <th>Side</th>
                <th>TP</th>
                <th>SL</th>
                <th>Result</th>
                <th>PNL (USDT)</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(trade, index) in selectedTrades" :key="index">
                <td>{{ trade.localTime }}</td>
                <td>{{ trade.symbol }}</td>
                <td :class="trade.side === 'BUY' ? 'buy' : 'sell'">{{ trade.side }}</td>
                <td>{{ trade.tpsl.tp }}</td>
                <td>{{ trade.tpsl.sl }}</td>
                <td :class="trade.result === 'W' ? 'win' : trade.result === 'L' ? 'loss' : 'open'">
                  {{ trade.result || 'OPEN' }}
                </td>
                <td>{{ trade.pnl?.toFixed(4) ?? '-' }}</td>
              </tr>
            </tbody>
          </table>
          <div v-if="selectedTrades.length === 0" class="no-data">No trades found</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TradeLog } from '@/core/interfaces'
import { ref, onMounted } from 'vue'

const loading = ref(true)
const trades = ref<TradeLog[]>([])
const distribution = ref<Record<number, number> | null>(null)
const thresholds = [20, 40, 60, 80, 100]

// modal state
const showModal = ref(false)
const selectedTrades = ref<TradeLog[]>([])
const selectedThreshold = ref<number | null>(null)

const getTradesFromIndexedDB = async (): Promise<TradeLog[]> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('TradeSignalDB', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(['signals'], 'readonly')
      const store = tx.objectStore('signals')
      const getAll = store.getAll()

      getAll.onsuccess = () => {
        const logs: TradeLog[] = getAll.result
        resolve(
          logs.filter(
            log => log.result && log.pnlPercentage && (log.pnlPercentage.highest ?? 0) !== 0
          )
        )
      }
      getAll.onerror = () => reject(getAll.error)
    }
  })
}

const analyzeDistribution = () => {
  const closedTrades = trades.value.filter(t => t.result && t.result.length > 0)
  const dist: Record<number, number> = {}
  thresholds.forEach(level => {
    dist[level] = closedTrades.filter(t => t.pnlPercentage.highest >= level).length
  })
  distribution.value = dist
}

const openModal = (threshold: number) => {
  selectedThreshold.value = threshold
  selectedTrades.value = trades.value.filter(
    t => t.pnlPercentage.highest >= threshold && t.result && t.result.length > 0
  )
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  selectedTrades.value = []
  selectedThreshold.value = null
}

onMounted(async () => {
  try {
    trades.value = await getTradesFromIndexedDB()
  } finally {
    loading.value = false
    analyzeDistribution()
  }
})
</script>

<style scoped>
.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
  background-color: #0f172a;
  color: #e2e8f0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.title {
  font-size: 28px;
  font-weight: bold;
  margin-bottom: 24px;
}

.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 200px;
  font-size: 16px;
  color: #94a3b8;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 16px;
}

.card {
  background-color: #1e293b;
  padding: 20px;
  border-radius: 8px;
  border: 1px solid #334155;
  text-align: center;
  cursor: pointer;
  transition: background-color 0.2s;
}

.card:hover {
  background-color: #334155;
}

.card-label {
  font-size: 12px;
  color: #94a3b8;
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.card-value {
  font-size: 22px;
  font-weight: bold;
  color: #10b981;
}

/* Modal */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(15, 23, 42, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.modal {
  background-color: #1e293b;
  border-radius: 10px;
  width: 850px;
  max-height: 80vh;
  overflow: auto;
  padding: 16px;
  border: 1px solid #334155;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #334155;
  padding-bottom: 10px;
  margin-bottom: 10px;
}

.modal-header h2 {
  font-size: 18px;
  color: #f8fafc;
}

.close-btn {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 18px;
  cursor: pointer;
}

.trade-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.trade-table th,
.trade-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #334155;
  text-align: left;
}

.trade-table th {
  color: #94a3b8;
  font-weight: 500;
}

.trade-table td {
  color: #e2e8f0;
}

.buy {
  color: #22c55e;
}

.sell {
  color: #ef4444;
}

.win {
  color: #10b981;
}

.loss {
  color: #ef4444;
}

.open {
  color: #94a3b8;
}

.no-data {
  text-align: center;
  color: #94a3b8;
  padding: 20px 0;
}
</style>
