<template>
  <div class="candle-visualizer">
    <div class="controls">
      <label class="checkbox-label">
        <input 
          v-model="connectVolumeSpikesvSpikes" 
          type="checkbox"
        />
        <span>Connect volume spikes</span>
      </label>
    </div>

    <div class="chart-container" ref="chartContainer" @wheel="handleZoom">
      <svg :width="svgWidth" :height="svgHeight" class="candles-svg">
        <!-- Price Zone Backgrounds (grouped by session) -->
        <g class="price-zones">
          <rect
            v-for="(zone, i) in zoneRectangles"
            :key="`zone-${i}`"
            :x="zone.x"
            :y="zone.y"
            :width="zone.width"
            :height="zone.height"
            :class="['zone-rect', { 'zone-active': zone.isActive }]"
          />
        </g>

        <!-- Support/Resistance Dots -->
        <g class="support-resistance-dots">
            <!-- Support dots (below candles) -->
            <circle
                v-for="(dot, i) in supportDots"
                :key="`support-dot-${i}`"
                :cx="dot.x"
                :cy="dot.y"
                r="3"
                class="sr-dot support-dot"
                :class="{ 'visible': hoveredCandleIndex === dot.candleIndex }"
            />
            
            <!-- Resistance dots (above candles) -->
            <circle
                v-for="(dot, i) in resistanceDots"
                :key="`resistance-dot-${i}`"
                :cx="dot.x"
                :cy="dot.y"
                r="3"
                class="sr-dot resistance-dot"
                :class="{ 'visible': hoveredCandleIndex === dot.candleIndex }"
            />
        </g>

        <!-- Price Zone Mid Lines -->
        <g class="zone-mid-lines">
          <line
            v-for="(midLine, i) in zoneMidLines"
            :key="`mid-line-${i}`"
            :x1="midLine.x1"
            :y1="midLine.y"
            :x2="midLine.x2"
            :y2="midLine.y"
            class="mid-line"
          />
        </g>

        <!-- Support/Resistance Lines -->
        <g class="support-resistance-lines">
          <line
            v-for="(line, i) in supportResistanceLines"
            :key="`sr-line-${i}`"
            :x1="line.x1"
            :y1="line.y"
            :x2="line.x2"
            :y2="line.y"
            :class="['sr-line', `sr-${line.type}`]"
          />
        </g>

        <!-- TP/SL Boxes -->
        <g class="tp-sl-boxes">
          <rect
            v-for="(box, i) in tpSlBoxes"
            :key="`tp-sl-${i}`"
            :x="box.x"
            :y="box.y"
            :width="box.width"
            :height="box.height"
            :class="['tp-sl-rect', `box-${box.type}`, `status-${box.status}`]"
          />
        </g>

        <!-- Volume Spike Connection Line -->
        <polyline
          v-if="connectVolumeSpikesvSpikes && volumeSpikePoints.length > 0"
          :points="volumeSpikePoints"
          class="volume-spike-line"
          fill="none"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <!-- Volume Spike Change Labels -->
        <g v-if="connectVolumeSpikesvSpikes && volumeSpikeChangeLabels.length > 0" class="volume-spike-labels">
          <text
            v-for="(label, i) in volumeSpikeChangeLabels"
            :key="`vol-spike-label-${i}`"
            :x="label.x"
            :y="label.y"
            :class="['volume-spike-label', label.changePositive ? 'positive' : 'negative']"
          >
            {{ label.text }}
          </text>
        </g>

        <!-- Grid Lines -->
        <g class="grid">
          <line
            v-for="(price, i) in gridPrices"
            :key="`grid-${i}`"
            :x1="0"
            :y1="priceToY(price)"
            :x2="svgWidth"
            :y2="priceToY(price)"
            class="grid-line"
          />
        </g>

        <!-- EMA9 Line -->
        <polyline
          v-if="emaPoints.length > 0"
          :points="emaPoints"
          class="ema-line"
          fill="none"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <!-- Zone Labels -->
        <g class="zone-labels">
          <text
            v-for="(label, i) in zoneLabels"
            :key="`label-${i}`"
            :x="label.x"
            :y="label.y"
            class="zone-label-text"
          >
          {{ label.text }}
          </text>
        </g>

        <!-- Candles -->
        <g class="candles">
          <g
            v-for="(candle, i) in candles"
            :key="`candle-${i}`"
            class="candle"
            :class="{ 
              bull: candle.close >= candle.open, 
              bear: candle.close < candle.open,
              indecisive: candle.candleData?.isIndecisive
            }"
            @click="openCandleModal(i)"
            @mouseenter="hoveredCandleIndex = i"
            @mouseleave="hoveredCandleIndex = null"
          >

            <!-- Wick -->
            <line
              :x1="candleX(i)"
              :y1="priceToY(candle.high)"
              :x2="candleX(i)"
              :y2="priceToY(candle.low)"
              class="wick"
            />

            <!-- Body -->
            <rect
              :x="candleX(i) - candleWidth / 2"
              :y="priceToY(Math.max(candle.open, candle.close))"
              :width="candleWidth"
              :height="Math.max(Math.abs(candle.close - candle.open) / priceDelta * svgHeight, 1)"
              class="body"
            />

            <g v-if="candle.candleData?.volumeSpike" class="volume-spike-indicator">
              <polygon
                :points="`${candleX(i)},${priceToY(candle.low) + 12} ${candleX(i) - 5},${priceToY(candle.low) + 20} ${candleX(i) + 5},${priceToY(candle.low) + 20}`"
                class="chevron-up"
                />
            </g>
          </g>
        </g>

        <!-- Price Axis Labels -->
        <text
          v-for="(price, i) in gridPrices"
          :key="`price-${i}`"
          :x="svgWidth - 5"
          :y="priceToY(price) + 4"
          class="price-label"
        >
          {{ price.toFixed(4) }}
        </text>
      </svg>
    </div>

    <!-- Candle Details Modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal-content">
        <div class="modal-header">
          <h2>Candle #{{ selectedCandleIndex }}</h2>
          <button class="close-btn" @click="closeModal">×</button>
        </div>

        <div class="modal-body">
          <div v-if="selectedCandle" class="candle-details">
            <div class="detail-grid">
              <!-- OHLC -->
              <div class="detail-item">
                <label>Open</label>
                <span>{{ selectedCandle.open.toFixed(4) }}</span>
              </div>
              <div class="detail-item">
                <label>High</label>
                <span>{{ selectedCandle.high.toFixed(4) }}</span>
              </div>
              <div class="detail-item">
                <label>Low</label>
                <span>{{ selectedCandle.low.toFixed(4) }}</span>
              </div>
              <div class="detail-item">
                <label>Close</label>
                <span>{{ selectedCandle.close.toFixed(4) }}</span>
              </div>

              <!-- Price Zone -->
              <div v-if="selectedCandle.priceZone" class="detail-section">
                <h3>Price Zone</h3>
                <div class="detail-item">
                  <label>Upper</label>
                  <span>{{ selectedCandle.priceZone.upper.toFixed(4) }}</span>
                </div>
                <div class="detail-item">
                  <label>Mid</label>
                  <span>{{ selectedCandle.priceZone.mid.toFixed(4) }}</span>
                </div>
                <div class="detail-item">
                  <label>Lower</label>
                  <span>{{ selectedCandle.priceZone.lower.toFixed(4) }}</span>
                </div>
              </div>

              <!-- Support/Resistance -->
              <div v-if="selectedCandle.support || selectedCandle.resistance" class="detail-section">
                <h3>Support/Resistance</h3>
                <div v-if="selectedCandle.support" class="detail-item">
                  <label>Support</label>
                  <span>{{ selectedCandle.support?.mid.toFixed(4) }}</span>
                </div>
                <div v-if="selectedCandle.resistance" class="detail-item">
                  <label>Resistance</label>
                  <span>{{ selectedCandle.resistance?.mid.toFixed(4) }}</span>
                </div>
              </div>

              <!-- Trading Info -->
              <div v-if="selectedCandle.tpPrice || selectedCandle.slPrice || selectedCandle.side" class="detail-section">
                <h3>Trading Info</h3>
                <div v-if="selectedCandle.tpPrice" class="detail-item">
                  <label>TP Price</label>
                  <span>{{ selectedCandle.tpPrice.toFixed(4) }}</span>
                </div>
                <div v-if="selectedCandle.slPrice" class="detail-item">
                  <label>SL Price</label>
                  <span>{{ selectedCandle.slPrice.toFixed(4) }}</span>
                </div>
                <div v-if="selectedCandle.side" class="detail-item">
                  <label>Side</label>
                  <span :class="`side-badge side-${selectedCandle.side.toLowerCase()}`">{{ selectedCandle.side }}</span>
                </div>
              </div>

              <!-- Candle Data -->
              <div v-if="selectedCandle.candleData" class="detail-section">
                <h3>Candle Data</h3>
                <div v-for="(value, key) in selectedCandle.candleData" :key="key">
                  <template v-if="typeof value === 'object' && value !== null">
                    <div class="nested-section">
                      <h4>{{ key }}</h4>
                      <div v-for="(nestedValue, nestedKey) in value" :key="`${key}-${nestedKey}`" class="detail-item nested">
                        <label>{{ nestedKey }}</label>
                        <span>{{ formatValue(nestedValue) }}</span>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <div class="detail-item">
                      <label>{{ key }}</label>
                      <span>{{ formatValue(value) }}</span>
                    </div>
                  </template>
                </div>
              </div>

              <!-- Status -->
              <div v-if="selectedCandle.status" class="detail-section">
                <h3>Status</h3>
                <div class="detail-item">
                  <label>Status</label>
                  <span :class="`status-badge status-${selectedCandle.status.toLowerCase()}`">{{ selectedCandle.status }}</span>
                </div>
              </div>

              <!-- Other Properties -->
              <div v-if="Object.keys(otherProps).length > 0" class="detail-section">
                <h3>Additional Properties</h3>
                <div v-for="(value, key) in otherProps" :key="key">
                  <template v-if="typeof value === 'object' && value !== null">
                    <div class="nested-section">
                      <h4>{{ key }}</h4>
                      <div v-for="(nestedValue, nestedKey) in value" :key="`${key}-${nestedKey}`" class="detail-item nested">
                        <label>{{ nestedKey }}</label>
                        <span>{{ formatValue(nestedValue) }}</span>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <div class="detail-item">
                      <label>{{ key }}</label>
                      <span>{{ formatValue(value) }}</span>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CandleEntry } from '@/core/interfaces';
import { computed, nextTick, onMounted, ref } from 'vue'

interface Props {
  candles: CandleEntry[]
}

const props = withDefaults(defineProps<Props>(), {})

const selectedCandleIndex = ref<number | null>(null)
const showModal = ref(false)
const hoveredCandleIndex = ref<number | null>(null)
const candleWidth = ref(8)
const connectVolumeSpikesvSpikes = ref(false)
const candleGap = 5
const svgHeight = 600
const CANDLES_PER_ZONE = 24
const minCandleWidth = 8
const maxCandleWidth = 50
const zoomSensitivity = 0.1
const SR_SPAN = 3

const chartContainer = ref<HTMLElement | null>(null)

const selectedCandle = computed(() => {
  return selectedCandleIndex.value !== null ? props.candles[selectedCandleIndex.value] : null
})

const otherProps = computed(() => {
  if (!selectedCandle.value) return {}
  
  const excluded = ['open', 'high', 'low', 'close', 'priceZone', 'tpPrice', 'slPrice', 'side', 'candleData', 'status']
  const others: Record<string, any> = {}
  
  for (const [key, value] of Object.entries(selectedCandle.value)) {
    if (!excluded.includes(key) && value !== undefined && value !== null) {
      others[key] = value
    }
  }
  
  return others
})

const minPrice = computed(() => {
  return Math.min(...props.candles.map(c => c.low)) * 0.98
})

const maxPrice = computed(() => {
  return Math.max(...props.candles.map(c => c.high)) * 1.02
})

const priceDelta = computed(() => maxPrice.value - minPrice.value)

const svgWidth = computed(() => {
  return props.candles.length * (candleWidth.value + candleGap) + 60
})

const gridPrices = computed(() => {
  const range = maxPrice.value - minPrice.value
  const step = range / 8
  return Array.from({ length: 9 }, (_, i) => minPrice.value + step * i)
})

// Function to scroll to the right (most recent candles)
const scrollToRight = () => {
  if (chartContainer.value) {
    // Use nextTick to ensure DOM is updated
    nextTick(() => {
      chartContainer.value!.scrollLeft = chartContainer.value!.scrollWidth
    })
  }
}

onMounted(() => {
  scrollToRight()
})

// Generate zone rectangles for each 24-candle session
const zoneRectangles = computed(() => {
  const rects = []
  let currentZone = null
  let zoneStartIndex = 0

  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.priceZone && (!currentZone || JSON.stringify(currentZone) !== JSON.stringify(candle.priceZone))) {
      if (currentZone) {
        rects.push({
          x: candleX(zoneStartIndex) - candleWidth.value / 2,
          y: priceToY(currentZone.upper),
          width: candleX(i - 1) + candleWidth.value / 2 - (candleX(zoneStartIndex) - candleWidth.value / 2),
          height: priceToY(currentZone.lower) - priceToY(currentZone.upper),
          isActive: false
        })
      }
      
      currentZone = candle.priceZone
      zoneStartIndex = i
    }
  }

  if (currentZone) {
    const zoneEndIndex = Math.min(zoneStartIndex + CANDLES_PER_ZONE - 1, props.candles.length - 1)
    const endX = candleX(zoneEndIndex) + candleWidth.value / 2
    
    rects.push({
      x: candleX(zoneStartIndex) - candleWidth.value / 2,
      y: priceToY(currentZone.upper),
      width: endX - (candleX(zoneStartIndex) - candleWidth.value / 2),
      height: priceToY(currentZone.lower) - priceToY(currentZone.upper),
      isActive: true
    })
  }

  return rects
})

// Generate zone mid lines
const zoneMidLines = computed(() => {
  const lines = []
  let currentZone = null
  let zoneStartIndex = 0

  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.priceZone && (!currentZone || JSON.stringify(currentZone) !== JSON.stringify(candle.priceZone))) {
      if (currentZone) {
        lines.push({
          x1: candleX(zoneStartIndex) - candleWidth.value / 2,
          x2: candleX(i - 1) + candleWidth.value / 2,
          y: priceToY(currentZone.mid)
        })
      }
      
      currentZone = candle.priceZone
      zoneStartIndex = i
    }
  }

  if (currentZone) {
    const zoneEndIndex = Math.min(zoneStartIndex + CANDLES_PER_ZONE - 1, props.candles.length - 1)
    lines.push({
      x1: candleX(zoneStartIndex) - candleWidth.value / 2,
      x2: candleX(zoneEndIndex) + candleWidth.value / 2,
      y: priceToY(currentZone.mid)
    })
  }

  return lines
})

const supportDots = computed(() => {
  const dots = []
  
  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.support && candle.support.lower !== undefined) {
      dots.push({
        x: candleX(i),
        y: priceToY(candle.support.lower),
        candleIndex: i
      })
    }
  }
  
  return dots
})

const resistanceDots = computed(() => {
  const dots = []
  
  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.resistance && candle.resistance.upper !== undefined) {
      dots.push({
        x: candleX(i),
        y: priceToY(candle.resistance.upper),
        candleIndex: i
      })
    }
  }
  
  return dots
})

// Generate support/resistance lines
const supportResistanceLines = computed(() => {
  const lines: any[] = []
  
  if (hoveredCandleIndex.value === null) {
    return lines
  }
  
  const candleIndex = hoveredCandleIndex.value
  const candle = props.candles[candleIndex]
  
  // Check if position is open
  const hasPosition = candle.tpPrice > 0 && candle.slPrice > 0
  
  if ((candle.support || candle.resistance)) {
    // Calculate span: 3 candles backward and forward
    const startIndex = Math.max(0, candleIndex - SR_SPAN)
    const endIndex = Math.min(props.candles.length - 1, candleIndex + SR_SPAN)
    
    const x1 = candleX(startIndex) - candleWidth.value / 2
    const x2 = candleX(endIndex) + candleWidth.value / 2
    
    // Support line (red)
    if (candle.support && candle.support.lower) {
      lines.push({
        x1: x1,
        x2: x2,
        y: priceToY(candle.support.lower),
        type: 'support'
      })
    }
    
    // Resistance line (green)
    if (candle.resistance && candle.resistance.upper) {
      lines.push({
        x1: x1,
        x2: x2,
        y: priceToY(candle.resistance.upper),
        type: 'resistance'
      })
    }
  }
  
  return lines
})

// Zone labels
const zoneLabels = computed(() => {
  const labels = []
  let currentZone = null
  let zoneStartIndex = 0
  var currentSize = 0

  for (let i = 0; i <= props.candles.length - 1; i++) {
    const candle = props.candles[i]
    
    if (candle.priceZone && (!currentZone || JSON.stringify(currentZone) !== JSON.stringify(candle.priceZone))) {
      if (currentZone) {
        currentSize = props.candles[i - 1].candleData!.zoneSizePercentage;
        const midX = (candleX(zoneStartIndex) + candleX(i - 1)) / 2
        labels.push({
          x: midX,
          y: priceToY(currentZone.upper) - 15,
          text: `${currentSize.toFixed(2)}% | ${props.candles[i - 1].candleData!.extraInfo}`
        })
      }
      
      currentZone = candle.priceZone
      zoneStartIndex = i
    }
  }

  if (currentZone) {
    const midX = (candleX(zoneStartIndex) + candleX(props.candles.length - 1)) / 2
    currentSize = props.candles[props.candles.length - 1].candleData!.zoneSizePercentage;
    labels.push({
      x: midX,
      y: priceToY(currentZone.upper) - 15,
      text: `${currentSize.toFixed(2)}%`
    })
  }

  return labels
})

// Generate EMA9 line
const emaPoints = computed(() => {
  const points: string[] = []
  
  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    const ema9 = candle.candleData?.ema200
    
    if (ema9 !== undefined && ema9 !== null) {
      const x = candleX(i)
      const y = priceToY(ema9)
      points.push(`${x},${y}`)
    }
  }
  
  return points.join(' ')
})

// Generate volume spike connection line
const volumeSpikePoints = computed(() => {
  const points: string[] = []
  
  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.candleData?.volumeSpike) {
      const x = candleX(i)
      const y = priceToY(candle.close)
      points.push(`${x},${y}`)
    }
  }
  
  return points.join(' ')
})

// Generate volume spike change labels
const volumeSpikeChangeLabels = computed(() => {
  const labels: any[] = []
  const volumeSpikeIndices: number[] = []
  
  // Collect all candle indices with volume spikes
  for (let i = 0; i < props.candles.length; i++) {
    if (props.candles[i].candleData?.volumeSpike) {
      volumeSpikeIndices.push(i)
    }
  }
  
  // Create labels between consecutive volume spikes
  for (let i = 0; i < volumeSpikeIndices.length - 1; i++) {
    const currentIndex = volumeSpikeIndices[i]
    const nextIndex = volumeSpikeIndices[i + 1]
    
    const currentPrice = props.candles[currentIndex].close
    const nextPrice = props.candles[nextIndex].close
    
    const changePercent = ((nextPrice - currentPrice) / currentPrice) * 100
    const changePositive = changePercent >= 0
    
    const x1 = candleX(currentIndex)
    const x2 = candleX(nextIndex)
    const y1 = priceToY(currentPrice)
    const y2 = priceToY(nextPrice)
    
    // Calculate midpoint
    const midX = (x1 + x2) / 2
    const midY = (y1 + y2) / 2
    
    labels.push({
      x: midX,
      y: midY - 8,
      text: `${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
      changePositive
    })
  }
  
  return labels
})

// Find positions and generate TP/SL boxes
const positions = computed(() => {
  const positions = []
  
  for (let i = 0; i < props.candles.length; i++) {
    const candle = props.candles[i]
    
    if (candle.tpPrice && candle.slPrice && candle?.side) {
      let endIndex = i
      let endStatus = 'OPEN'
      
      for (let j = i + 1; j < props.candles.length; j++) {
        const nextCandle = props.candles[j]
        if (nextCandle.status && nextCandle.status.includes('_')) {
          endIndex = j
          endStatus = nextCandle.status
          break
        }
      }
      
      if (endStatus === 'OPEN') {
        endIndex = props.candles.length - 1
      }
      
      positions.push({
        startIndex: i,
        endIndex: endIndex,
        entryPrice: candle.close,
        tpPrice: candle.tpPrice,
        slPrice: candle.slPrice,
        side: candle.side,
        status: endStatus
      })
      
      i = endIndex
    }
  }
  
  return positions
})

// Generate TP and SL boxes
const tpSlBoxes = computed(() => {
  const boxes = []
  
  for (const pos of positions.value) {
    const isLong = pos.side === 'LONG'
    
    // TP Box
    let tpUpper, tpLower
    if (isLong) {
      tpUpper = pos.tpPrice
      tpLower = pos.entryPrice
    } else {
      tpUpper = pos.entryPrice
      tpLower = pos.tpPrice
    }
    
    boxes.push({
      x: candleX(pos.startIndex) - candleWidth.value / 2,
      y: priceToY(tpUpper),
      width: candleX(pos.endIndex) - candleX(pos.startIndex) + candleWidth.value,
      height: priceToY(tpLower) - priceToY(tpUpper),
      type: 'tp',
      status: pos.status
    })
    
    // SL Box
    let slUpper, slLower
    if (isLong) {
      slUpper = pos.entryPrice
      slLower = pos.slPrice
    } else {
      slUpper = pos.slPrice
      slLower = pos.entryPrice
    }
    
    boxes.push({
      x: candleX(pos.startIndex) - candleWidth.value / 2,
      y: priceToY(slUpper),
      width: candleX(pos.endIndex) - candleX(pos.startIndex) + candleWidth.value,
      height: priceToY(slLower) - priceToY(slUpper),
      type: 'sl',
      status: pos.status
    })
  }
  
  return boxes
})

const priceToY = (price: number): number => {
  return ((maxPrice.value - price) / priceDelta.value) * svgHeight
}

const candleX = (index: number): number => {
  return index * (candleWidth.value + candleGap) + candleWidth.value / 2 + 10
}

const handleZoom = (event: WheelEvent) => {
  event.preventDefault()
  
  const direction = event.deltaY > 0 ? -1 : 1
  const newWidth = candleWidth.value + direction * zoomSensitivity * 5
  
  if (newWidth >= minCandleWidth && newWidth <= maxCandleWidth) {
    candleWidth.value = newWidth
  }
}

const openCandleModal = (index: number) => {
  selectedCandleIndex.value = index
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  selectedCandleIndex.value = null
}

const formatValue = (value: any): string => {
  if (typeof value === 'number') {
    return value.toFixed(4)
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}
</script>

<style scoped>
.candle-visualizer {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  background: #1a1a1a;
  border-radius: 8px;
  overflow-x: auto;
}

.controls {
  display: flex;
  gap: 1rem;
  padding: 0.5rem;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
  user-select: none;
}

.checkbox-label input {
  cursor: pointer;
  width: 16px;
  height: 16px;
}

.chart-container {
  position: relative;
  background: #0d0d0d;
  border: 1px solid #333;
  border-radius: 6px;
  padding: 1rem;
  overflow-x: auto;
  overflow-y: hidden;
}

.candles-svg {
  display: block;
}

.zone-rect {
  fill: rgba(128, 128, 128, 0.12);
  stroke: rgba(255, 255, 255, 0.1);
  stroke-width: 1;
}

.zone-rect.zone-active {
  fill: rgba(100, 149, 237, 0.2);
  stroke: rgba(100, 149, 237, 0.4);
  stroke-width: 2;
}

.zone-mid-lines {
  pointer-events: none;
}

.mid-line {
  stroke: rgba(255, 255, 255, 0.3);
  stroke-width: 1.5;
  stroke-dasharray: 4,4;
}

.support-resistance-lines {
  pointer-events: none;
}

.sr-line {
  stroke-width: 2;
  stroke-dasharray: 6,3;
}

.sr-line.sr-support {
  stroke: #ef5350;
  opacity: 0.8;
}

.sr-line.sr-resistance {
  stroke: #26a69a;
  opacity: 0.8;
}

.tp-sl-boxes {
  pointer-events: none;
}

.tp-sl-rect {
  stroke-width: 2;
}

.tp-sl-rect.box-tp {
  fill: rgba(38, 166, 154, 0.3);
  stroke: #26a69a;
}

.tp-sl-rect.box-tp.status-open {
  fill: rgba(38, 166, 154, 0.2);
}

.tp-sl-rect.box-tp.status-win_long,
.tp-sl-rect.box-tp.status-win_short {
  fill: rgba(38, 166, 154, 0.4);
}

.tp-sl-rect.box-tp.status-loss_long,
.tp-sl-rect.box-tp.status-loss_short {
  fill: rgba(38, 166, 154, 0.15);
}

.tp-sl-rect.box-sl {
  fill: rgba(239, 83, 80, 0.3);
  stroke: #ef5350;
}

.tp-sl-rect.box-sl.status-open {
  fill: rgba(239, 83, 80, 0.2);
}

.tp-sl-rect.box-sl.status-win_long,
.tp-sl-rect.box-sl.status-win_short {
  fill: rgba(239, 83, 80, 0.15);
}

.tp-sl-rect.box-sl.status-loss_long,
.tp-sl-rect.box-sl.status-loss_short {
  fill: rgba(239, 83, 80, 0.4);
}

.volume-spike-line {
  stroke: #fb923c;
  opacity: 0.8;
  pointer-events: none;
}

.ema-line {
  stroke: #ffffff;
  opacity: 0.7;
  pointer-events: none;
}

.grid-line {
  stroke: rgba(255, 255, 255, 0.05);
  stroke-width: 1;
}

.price-label {
  fill: rgba(255, 255, 255, 0.6);
  font-size: 11px;
  text-anchor: end;
}

.zone-label-text {
  fill: rgba(255, 255, 255, 0.4);
  font-size: 10px;
  pointer-events: none;
}

.candle {
  cursor: pointer;
  transition: opacity 0.2s;
}

.candle:hover {
  opacity: 0.8;
}

.candle.indecisive {
  opacity: 0.5;
}

.wick {
  stroke-width: 1;
}

.candle.bull .wick {
  stroke: #26a69a;
}

.candle.bear .wick {
  stroke: #ef5350;
}

.body {
  stroke-width: 1;
}

.candle.bull .body {
  fill: #26a69a;
  stroke: #26a69a;
}

.candle.bear .body {
  fill: #ef5350;
  stroke: #ef5350;
}

/* Modal Styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: #1a1a1a;
  border: 1px solid #333;
  border-radius: 8px;
  max-width: 600px;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid #333;
  position: sticky;
  top: 0;
  background: #1a1a1a;
}

.modal-header h2 {
  margin: 0;
  font-size: 18px;
  color: #26a69a;
}

.close-btn {
  background: none;
  border: none;
  color: #999;
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.2s;
}

.close-btn:hover {
  color: #fff;
}

.modal-body {
  padding: 1.5rem;
}

.candle-details {
  color: #fff;
}

.detail-grid {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-section {
  border-left: 2px solid #26a69a;
  padding-left: 1rem;
}

.detail-section h3 {
  margin: 0 0 0.5rem 0;
  font-size: 14px;
  color: #26a69a;
}

.detail-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 13px;
}

.detail-item label {
  color: #999;
  min-width: 120px;
}

.detail-item span {
  color: #fff;
  font-family: monospace;
  font-weight: 500;
}

.side-badge,
.status-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: bold;
}

.side-badge.side-long {
  background: rgba(38, 166, 154, 0.3);
  color: #26a69a;
}

.side-badge.side-short {
  background: rgba(239, 83, 80, 0.3);
  color: #ef5350;
}

.status-badge {
  background: rgba(100, 149, 237, 0.3);
  color: #64b5f6;
}

.nested-section {
  margin-left: 1rem;
  padding-left: 1rem;
  border-left: 1px solid #444;
  margin-top: 0.75rem;
  margin-bottom: 0.75rem;
}

.nested-section h4 {
  margin: 0 0 0.5rem 0;
  font-size: 12px;
  color: #999;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.detail-item.nested {
  margin-bottom: 0.35rem;
}

.detail-item.nested label {
  min-width: 100px;
  font-size: 12px;
}

.chevron-up {
  fill: #fbbf24;
  opacity: 0.9;
  transition: opacity 0.2s;
}

.support-resistance-dots {
  pointer-events: none;
}

.sr-dot {
  fill: #808080;
  opacity: 0.3;
  transition: opacity 0.2s;
}

.sr-dot.visible {
  opacity: 0.8;
}

.support-dot {
  /* Gray dot for support */
}

.resistance-dot {
  /* Gray dot for resistance */
}
</style>