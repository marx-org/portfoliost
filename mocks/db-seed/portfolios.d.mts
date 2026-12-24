interface SeedPositionQuoteInput {
  quantity: number
  averageCostBasis: number
}

interface SeededPositionQuote {
  currentPrice: number
  marketValue: number
  unrealizedGainLoss: number
  dayChange: number
  dayChangePercent: number
  priceSource: string
  priceAsOf: string
}

export declare function seededPositionQuote(
  pos: SeedPositionQuoteInput,
  now?: Date,
): SeededPositionQuote

export declare function seedPortfolios(sql: unknown): Promise<void>
