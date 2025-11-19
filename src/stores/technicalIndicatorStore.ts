import type { Candle, PriceLevel, PriceZone } from "@/core/interfaces";
import { OverClockClient, TriggerOverClockDTO } from "@/services/AdaptiveEntityServiceCortex";
import httpClient from "@/services/AxiosClient";
import { CommonHelperUtility } from "@/utility/CommonHelperUtility";
import { defineStore } from "pinia";

export const useTechnicalIndicatorStore = defineStore('technical-indicator', () => {

    // --- State ---

    // --- Actions ----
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

    function computeSupportResistance(
        candlesList: Candle[],
        windowLength: number = 50
    ): { support: { lower: number; upper: number }; resistance: { lower: number; upper: number } } {
        if (!candlesList.length) return {
            support: { lower: 0, upper: 0 },
            resistance: { lower: 0, upper: 0 }
        }

        const WINDOW = Math.min(windowLength, candlesList.length)
        const recentCandles = candlesList.slice(-WINDOW - 1, -1)
        if (recentCandles.length === 0) return {
            support: { lower: 0, upper: 0 },
            resistance: { lower: 0, upper: 0 }
        }

        const swingLow = Math.min(...recentCandles.map(c => c.low))
        const swingHigh = Math.max(...recentCandles.map(c => c.high))

        let atr = calculateATR(recentCandles)
        if (!Number.isFinite(atr) || atr <= 0) atr = (swingHigh - swingLow) * 0.05

        const zoneBuffer = Math.abs(atr * 0.5)

        let supportLower = swingLow - zoneBuffer
        let supportUpper = swingLow + zoneBuffer
        let resistanceLower = swingHigh - zoneBuffer
        let resistanceUpper = swingHigh + zoneBuffer

        // Clamp negatives
        supportLower = Math.max(0, supportLower)
        supportUpper = Math.max(0, supportUpper)
        resistanceLower = Math.max(0, resistanceLower)
        resistanceUpper = Math.max(0, resistanceUpper)

        // Enforce proper ordering
        if (supportUpper > resistanceLower) {
            const mid = (supportUpper + resistanceLower) / 2
            supportUpper = mid * 0.99
            resistanceLower = mid * 1.01
        }

        return {
            support: { lower: supportLower, upper: supportUpper },
            resistance: { lower: resistanceLower, upper: resistanceUpper }
        }
    }

    function detectSidewaysTrap(
        candles: Candle[],
        support: { lower: number; upper: number },
        resistance: { lower: number; upper: number },
        lookback: number = 50,
        tolerance: number = 0.002
    ): boolean {
        if (candles.length < lookback) return false

        const recent = candles.slice(-lookback)
        const supportMid = (support.lower + support.upper) / 2
        const resistanceMid = (resistance.lower + resistance.upper) / 2
        
        let insideCount = 0
        let breakoutCount = 0

        for (const c of recent) {
            const within = c.close >= supportMid * (1 - tolerance) && c.close <= resistanceMid * (1 + tolerance)
            if (within) insideCount++
            else breakoutCount++
        }

        const insideRatio = insideCount / recent.length
        const rangeTightness = ((resistanceMid - supportMid) / supportMid) * 100
        const isTightRange = rangeTightness < 1

        return insideRatio > 0.7 && breakoutCount < recent.length * 0.2 && isTightRange
    }

    function calculateVolumeProfilePointOfControl(candles: Candle[], length: number): number {
        if (!candles || candles.length === 0) return 0
        
        const recentCandles = candles.slice(-length)
        if (recentCandles.length === 0) return 0

        const prices = recentCandles.flatMap(c => [c.high, c.low, c.open, c.close])
        const minPrice = Math.min(...prices)
        const maxPrice = Math.max(...prices)
        const priceRange = maxPrice - minPrice

        const bucketCount = 50
        const bucketSize = priceRange / bucketCount

        const volumeProfile: { [key: number]: number } = {}

        recentCandles.forEach(candle => {
            const { high, low, volume } = candle
            const candleRange = high - low
            const numLevels = Math.ceil(candleRange / bucketSize) || 1
            const volumePerLevel = volume / numLevels

            for (let i = 0; i < numLevels; i++) {
                const levelPrice = low + (i * bucketSize) + bucketSize / 2
                const key = Math.round(levelPrice * 100000) / 100000
                volumeProfile[key] = (volumeProfile[key] || 0) + volumePerLevel
            }
        })

        let pocPrice = minPrice
        let maxVolume = 0

        Object.entries(volumeProfile).forEach(([price, vol]) => {
            if (vol > maxVolume) {
                maxVolume = vol
                pocPrice = parseFloat(price)
            }
        })

        return pocPrice
    }

    function checkPriceProximityToSRZones(
        latestCandle: Candle,
        support: PriceZone,
        resistance: PriceZone,
        proximityPercent: number = 0.5
        ): { isPriceCloseToSupport: boolean; isPriceCloseToResistance: boolean } {
        // Check if candle HIGH is near support (support zone high)
        const supportThreshold = support.upper * (proximityPercent / 100)
        const isPriceCloseToSupport =
            latestCandle.high >= support.upper - supportThreshold &&
            latestCandle.high <= support.upper + supportThreshold

        // Check if candle LOW is near resistance (resistance zone low)
        const resistanceThreshold = resistance.lower * (proximityPercent / 100)
        const isPriceCloseToResistance =
            latestCandle.low >= resistance.lower - resistanceThreshold &&
            latestCandle.low <= resistance.lower + resistanceThreshold

        return {
            isPriceCloseToSupport,
            isPriceCloseToResistance
        }
    }

    function getPriceLeanDirection(
        currentPrice: number,
        support: PriceZone,
        resistance: PriceZone
        ): 'SUPPORT' | 'RESISTANCE' {
        const supportMid = (support.lower + support.upper) / 2
        const resistanceMid = (resistance.lower + resistance.upper) / 2
        const marketMid = (supportMid + resistanceMid) / 2

        return currentPrice < marketMid ? 'SUPPORT' : 'RESISTANCE'
    }

    return ({
        calculateMA,
        calculateEMA,
        computeSupportResistance,
        calculateVolumeProfilePointOfControl,
        detectSidewaysTrap,
        checkPriceProximityToSRZones,
        getPriceLeanDirection
    })
});