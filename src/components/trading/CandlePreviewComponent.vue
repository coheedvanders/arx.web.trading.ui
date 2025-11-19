<template>
  <canvas ref="canvas" width="240" height="100"></canvas>
</template>

<script lang="ts" setup>
import type { Candle, PriceZone } from '@/core/interfaces'
import { onMounted, watch, ref, type PropType } from 'vue'

const props = defineProps({
  candles: {
    type: Array as PropType<Candle[]>,
    required: true
  },
  support: { type: Object as PropType<PriceZone>, default: () => ({ lower: 0, upper: 0 }) },
  resistance: { type: Object as PropType<PriceZone>, default: () => ({ lower: 0, upper: 0 }) },
  poc: { type: Number, default: 0 },
  ma: { type: Array as PropType<number[]>, default: () => [] }
})

const canvas = ref<HTMLCanvasElement | null>(null)

function percentile(arr: number[], p: number) {
  if (!arr.length) return 0
  const sorted = [...arr].sort((a, b) => a - b)
  const index = Math.floor((sorted.length - 1) * p)
  return sorted[index]
}

function drawCandles(candles: Candle[]) {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx || !candles.length) return

  const width = canvas.value!.width
  const height = canvas.value!.height
  const padding = 4

  ctx.clearRect(0, 0, width, height)

  const candleHighs = candles.map(c => c.high)
  const candleLows = candles.map(c => c.low)

  const maxHigh = percentile(candleHighs, 0.95)
  const minLow = percentile(candleLows, 0.05)

  const max = maxHigh
  const min = minLow

  const range = max - min
  const adjustedRange = range === 0 ? 1 : range * 1.1
  const midPoint = (max + min) / 2
  const stepX = (width - 2 * padding) / candles.length
  const candleWidth = Math.max(2, stepX * 0.6)

  const priceToY = (price: number) => {
    const yRaw = height - padding - ((price - (midPoint - adjustedRange / 2)) / adjustedRange) * (height - 2 * padding)
    return Math.max(padding, Math.min(height - padding, yRaw))
  }

  // Draw support zone
  if (props.support.lower > 0 && props.support.upper > 0) {
    const ySupportUpper = priceToY(props.support.upper)
    const ySupportLower = priceToY(props.support.lower)
    const zoneHeight = Math.abs(ySupportLower - ySupportUpper)

    ctx.fillStyle = 'rgba(34, 197, 94, 0.2)'
    ctx.fillRect(padding, Math.min(ySupportUpper, ySupportLower), width - 2 * padding, zoneHeight)
  }

  // Draw resistance zone
  if (props.resistance.lower > 0 && props.resistance.upper > 0) {
    const yResistanceUpper = priceToY(props.resistance.upper)
    const yResistanceLower = priceToY(props.resistance.lower)
    const zoneHeight = Math.abs(yResistanceLower - yResistanceUpper)

    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)'
    ctx.fillRect(padding, Math.min(yResistanceUpper, yResistanceLower), width - 2 * padding, zoneHeight)
  }

  // Draw MA line if provided
  if (props.ma && props.ma.length > 0) {
    ctx.strokeStyle = 'rgba(100, 150, 200, 0.5)'
    ctx.lineWidth = 1
    ctx.beginPath()

    props.ma.forEach((maValue, i) => {
      if (maValue > 0) {
        const x = padding + i * stepX + stepX / 2
        const y = priceToY(maValue)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    })
    ctx.stroke()
  }

  // Draw candles
  candles.forEach((c, i) => {
    const x = padding + i * stepX + stepX / 2

    const yHigh = priceToY(c.high)
    const yLow = priceToY(c.low)
    const yOpen = priceToY(c.open)
    const yClose = priceToY(c.close)

    const color = c.close >= c.open ? '#22c55e' : '#ef4444'

    ctx.strokeStyle = color
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, yHigh)
    ctx.lineTo(x, yLow)
    ctx.stroke()

    const bodyTop = Math.min(yOpen, yClose)
    const bodyHeight = Math.max(1, Math.abs(yClose - yOpen))

    ctx.fillStyle = color
    ctx.fillRect(x - candleWidth / 2, bodyTop, candleWidth, bodyHeight)
    ctx.strokeRect(x - candleWidth / 2, bodyTop, candleWidth, bodyHeight)
  })

  // Draw POC line
  if (props.poc > 0) {
    const yPoc = priceToY(props.poc)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(padding, yPoc)
    ctx.lineTo(width - padding, yPoc)
    ctx.stroke()
  }

  // --- Near Support/Resistance Checker ---
  const latest = candles[candles.length - 1]
  const price = latest.close
  const supportNear = props.support.lower > 0 && props.support.upper > 0 &&
    price >= props.support.lower && price <= props.support.upper
  const resistanceNear = props.resistance.lower > 0 && props.resistance.upper > 0 &&
    price >= props.resistance.lower && price <= props.resistance.upper

  ctx.font = '10px Arial'
  ctx.fillStyle = '#000000'
  ctx.textAlign = 'left'

  if (supportNear) {
    const yText = priceToY(price)
    ctx.fillText('Near Support', padding + 5, yText - 5)
  } else if (resistanceNear) {
    const yText = priceToY(price)
    ctx.fillText('Near Resistance', padding + 5, yText - 5)
  }
}


onMounted(() => drawCandles(props.candles))

watch(() => props.candles, (v) => {
  if (v?.length) drawCandles(v)
}, { deep: true })

watch(() => [props.support, props.resistance, props.poc, props.ma], () => {
  drawCandles(props.candles)
}, { deep: true })
</script>
