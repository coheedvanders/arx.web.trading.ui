<template>
  <div :class="`p-4 border-2 rounded-lg ${trendColors[analysis.type]}`">
    <div class="flex items-center justify-between mb-3">
      <h3 class="text-lg font-bold">
        <i :class="['fa-solid', trendIcons[analysis.type]]"></i>
        {{ analysis.type }} {{ analysis.strength }}%
      </h3>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Candle, TrendAnalysis } from '@/core/interfaces'
import { computed } from 'vue'

interface Props {
  candles: Candle[]
  length: number
}

const emit = defineEmits<{
  'analysis-completed': [analysis: TrendAnalysis]
}>()

const props = withDefaults(defineProps<Props>(), {
  length: 20
})

const trendColors = {
  uptrend: 'bg-green-100 border-green-500 text-green-900',
  downtrend: 'bg-red-100 border-red-500 text-red-900',
  reversing: 'bg-yellow-100 border-yellow-500 text-yellow-900',
  neutral: 'bg-gray-100 border-gray-500 text-gray-900'
}

const trendIcons = {
  uptrend: 'fa-arrow-trend-up',          // rising trend
  downtrend: 'fa-arrow-trend-down',      // falling trend
  reversing: 'fa-rotate',                // reversal signal
  neutral: 'fa-arrows-left-right'        // sideways/neutral
}

const analysisLength = computed(() => {
  return Math.min(props.length, props.candles.length)
})

const analysis = computed<TrendAnalysis>(() => {
  if (!props.candles || props.candles.length < 5) {
    return {
      type: 'neutral',
      strength: 0,
      swingHighs: [],
      swingLows: [],
      currentDirection: 'Insufficient data'
    }
  }

  // Find swing highs and lows
  const findSwingPoints = (data: Candle[]) => {
    const highs: number[] = []
    const lows: number[] = []

    for (let i = 1; i < data.length - 1; i++) {
      // Swing high: higher than neighbors
      if (data[i].high > data[i - 1].high && data[i].high > data[i + 1].high) {
        highs.push(data[i].high)
      }
      // Swing low: lower than neighbors
      if (data[i].low < data[i - 1].low && data[i].low < data[i + 1].low) {
        lows.push(data[i].low)
      }
    }

    return { highs, lows }
  }

  const { highs, lows } = findSwingPoints(props.candles)
  const recentCandles = props.candles.slice(-analysisLength.value)

  // Calculate average closes direction
  let upCount = 0
  let downCount = 0
  for (let i = 1; i < recentCandles.length; i++) {
    if (recentCandles[i].close > recentCandles[i - 1].close) upCount++
    else if (recentCandles[i].close < recentCandles[i - 1].close) downCount++
  }
  const momentumPercent = ((upCount - downCount) / recentCandles.length) * 100

  // Detect trend type
  let trendType: 'uptrend' | 'downtrend' | 'reversing' | 'neutral' = 'neutral'
  let strength = 0

  if (highs.length >= 2 && lows.length >= 2) {
    const recentHighs = highs.slice(-3)
    const recentLows = lows.slice(-3)

    // Check if highs are generally increasing (uptrend) - at least 2 out of 3
    const highsIncreasing = recentHighs.filter(
      (h, i) => i === 0 || h >= recentHighs[i - 1]
    ).length >= 2

    // Check if lows are generally increasing (uptrend) - at least 2 out of 3
    const lowsIncreasing = recentLows.filter(
      (l, i) => i === 0 || l >= recentLows[i - 1]
    ).length >= 2

    // Check if highs are generally decreasing (downtrend) - at least 2 out of 3
    const highsDecreasing = recentHighs.filter(
      (h, i) => i === 0 || h <= recentHighs[i - 1]
    ).length >= 2

    // Check if lows are generally decreasing (downtrend) - at least 2 out of 3
    const lowsDecreasing = recentLows.filter(
      (l, i) => i === 0 || l <= recentLows[i - 1]
    ).length >= 2

    if ((highsIncreasing || lowsIncreasing) && momentumPercent > 5) {
      trendType = 'uptrend'
      strength = Math.min(Math.abs(momentumPercent) + 30, 100)
    } else if ((highsDecreasing || lowsDecreasing) && momentumPercent < -5) {
      trendType = 'downtrend'
      strength = Math.min(Math.abs(momentumPercent) + 30, 100)
    } else if (
      (highsIncreasing && lowsDecreasing) ||
      (highsDecreasing && lowsIncreasing)
    ) {
      trendType = 'reversing'
      strength = Math.abs(momentumPercent)
    } else {
      trendType = 'neutral'
      strength = Math.abs(momentumPercent)
    }
  }

  const result = {
    type: trendType,
    strength: Math.round(strength),
    swingHighs: highs,
    swingLows: lows,
    currentDirection: momentumPercent > 0 ? 'Bullish' : 'Bearish'
  }

  emit('analysis-completed', result)
  
  return result
})

const strengthBarColor = computed(() => {
  switch (analysis.value.type) {
    case 'uptrend':
      return 'bg-green-500'
    case 'downtrend':
      return 'bg-red-500'
    case 'reversing':
      return 'bg-yellow-500'
    default:
      return 'bg-gray-500'
  }
})
</script>

<style scoped>
.space-y-2 > * + * {
  margin-top: 0.5rem;
}

.mt-3 {
  margin-top: 0.75rem;
}

.mt-4 {
  margin-top: 1rem;
}

.pt-3 {
  padding-top: 0.75rem;
}

.border-t {
  border-top-width: 1px;
}

.opacity-75 {
  opacity: 0.75;
}

.transition-all {
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
</style>