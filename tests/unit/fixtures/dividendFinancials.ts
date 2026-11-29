import type { components } from "@/api/types"

type Fundamentals = components["schemas"]["FundamentalsData"]

/** Six fully-covered fiscal years (2020–2025). */
export const fullFundamentals: Fundamentals = {
  currency: "USD",
  currencySource: "provider",
  financialHighlights: {
    incomeStatement: [2020, 2021, 2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      revenue: 1000 + i * 100,
      netIncome: 100 + i * 10,
      earningsPerShare: 10 + i,
      dilutedSharesOutstanding: 1000 - i * 5,
    })),
    balanceSheet: [2020, 2021, 2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      shareholdersEquity: 5000 + i * 200,
      cashAndShortTermInvestments: 300 + i * 20,
      totalDebt: 2000 - i * 50,
    })),
    cashFlow: [2020, 2021, 2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      freeCashFlow: 400 + i * 30,
      freeCashFlowPerShare: 4 + i * 0.2,
      dividendPayment: 100 + i * 5,
    })),
  },
}

/** Only four covered years — the range control must not fabricate a fifth. */
export const fourYearFundamentals: Fundamentals = {
  currency: "PLN",
  currencySource: "estimated",
  financialHighlights: {
    incomeStatement: [2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      revenue: 500 + i * 50,
      earningsPerShare: 5 + i,
      dilutedSharesOutstanding: 800,
    })),
    balanceSheet: [2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      shareholdersEquity: 3000 + i * 100,
      cashAndShortTermInvestments: 200,
      totalDebt: 1500,
    })),
    cashFlow: [2022, 2023, 2024, 2025].map((year, i) => ({
      year,
      freeCashFlow: 200 + i * 20,
      freeCashFlowPerShare: 2,
      dividendPayment: 50,
    })),
  },
}

/** A gap: cash flow is missing 2022, so that year's FCF series must be null. */
export const gappedFundamentals: Fundamentals = {
  currency: "USD",
  currencySource: "provider",
  financialHighlights: {
    incomeStatement: [2021, 2022, 2023].map((year, i) => ({
      year,
      revenue: 100 + i,
      earningsPerShare: 1,
      dilutedSharesOutstanding: 100,
    })),
    balanceSheet: [2021, 2022, 2023].map((year) => ({
      year,
      shareholdersEquity: 100,
      cashAndShortTermInvestments: 10,
      totalDebt: 5,
    })),
    cashFlow: [
      { year: 2021, freeCashFlow: 10, freeCashFlowPerShare: 1, dividendPayment: 2 },
      { year: 2023, freeCashFlow: 12, freeCashFlowPerShare: 1.2, dividendPayment: 3 },
    ],
  },
}