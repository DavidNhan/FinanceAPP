// SIX ISO 4217 List One, 2026-09-17. Includes currencies with numeric minor units and excludes funds.
// https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
const codesByPrecision = {
  0: 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF',
  2: `AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF
      CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL
      HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT
      MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB
      SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH
      USD UYU UZS VED VES WST XCD XCG YER ZAR ZMW ZWG`,
  3: 'BHD IQD JOD KWD LYD OMR TND',
}

const precisionByCode = new Map<string, number>()
for (const [precision, codes] of Object.entries(codesByPrecision)) {
  for (const code of codes.split(/\s+/)) precisionByCode.set(code, Number(precision))
}

export const currencies: readonly string[] = [...precisionByCode.keys()].sort()

export function currencyPrecision(currency: string): number {
  const precision = precisionByCode.get(currency)
  if (precision === undefined) throw new Error('Choose a supported currency.')
  return precision
}
