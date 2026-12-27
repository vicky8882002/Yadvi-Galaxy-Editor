import type { CurrencyEntry } from '../types.ts';

/**
 * Comprehensive ISO 4217 world currency catalog with baseline approximate USD rates.
 * Admins can enable/disable any currency, change the default currency anytime,
 * and customize exchange rates in Admin -> Store, Plans & Quotas -> Currencies.
 */
const RAW_CURRENCIES: Array<[string, string, string, number, number?]> = [
  // [code, symbol, name, rateFromUsd, decimals]
  ['USD', '$', 'US Dollar', 1, 2],
  ['INR', '₹', 'Indian Rupee', 84.5, 2],
  ['EUR', '€', 'Euro', 0.92, 2],
  ['GBP', '£', 'British Pound', 0.79, 2],
  ['AED', 'د.إ', 'UAE Dirham', 3.67, 2],
  ['SAR', '﷼', 'Saudi Riyal', 3.75, 2],
  ['CAD', 'C$', 'Canadian Dollar', 1.38, 2],
  ['AUD', 'A$', 'Australian Dollar', 1.52, 2],
  ['SGD', 'S$', 'Singapore Dollar', 1.34, 2],
  ['JPY', '¥', 'Japanese Yen', 152, 0],
  ['CNY', '¥', 'Chinese Yuan', 7.22, 2],
  ['HKD', 'HK$', 'Hong Kong Dollar', 7.78, 2],
  ['NZD', 'NZ$', 'New Zealand Dollar', 1.66, 2],
  ['CHF', 'CHF', 'Swiss Franc', 0.88, 2],
  ['KRW', '₩', 'South Korean Won', 1380, 0],
  ['TWD', 'NT$', 'New Taiwan Dollar', 32.1, 0],
  ['MYR', 'RM', 'Malaysian Ringgit', 4.42, 2],
  ['THB', '฿', 'Thai Baht', 34.2, 2],
  ['IDR', 'Rp', 'Indonesian Rupiah', 15800, 0],
  ['PHP', '₱', 'Philippine Peso', 58.2, 2],
  ['VND', '₫', 'Vietnamese Dong', 25300, 0],
  ['PKR', '₨', 'Pakistani Rupee', 278, 2],
  ['BDT', '৳', 'Bangladeshi Taka', 119.5, 2],
  ['LKR', 'Rs', 'Sri Lankan Rupee', 293, 2],
  ['NPR', 'Rs', 'Nepalese Rupee', 135, 2],
  ['BTN', 'Nu.', 'Bhutanese Ngultrum', 84.5, 2],
  ['MVR', 'Rf', 'Maldivian Rufiyaa', 15.4, 2],
  ['AFN', '؋', 'Afghan Afghani', 68, 2],
  ['QAR', '﷼', 'Qatari Riyal', 3.64, 2],
  ['KWD', 'KD', 'Kuwaiti Dinar', 0.31, 3],
  ['BHD', 'BD', 'Bahraini Dinar', 0.38, 3],
  ['OMR', 'OMR', 'Omani Rial', 0.38, 3],
  ['JOD', 'JD', 'Jordanian Dinar', 0.71, 3],
  ['ILS', '₪', 'Israeli New Shekel', 3.72, 2],
  ['TRY', '₺', 'Turkish Lira', 34.4, 2],
  ['EGP', 'E£', 'Egyptian Pound', 49.2, 2],
  ['ZAR', 'R', 'South African Rand', 17.8, 2],
  ['NGN', '₦', 'Nigerian Naira', 1650, 2],
  ['KES', 'KSh', 'Kenyan Shilling', 129, 2],
  ['GHS', '₵', 'Ghanaian Cedi', 16.1, 2],
  ['MAD', 'DH', 'Moroccan Dirham', 9.9, 2],
  ['TND', 'DT', 'Tunisian Dinar', 3.12, 3],
  ['DZD', 'DA', 'Algerian Dinar', 134, 2],
  ['ETB', 'Br', 'Ethiopian Birr', 121, 2],
  ['UGX', 'USh', 'Ugandan Shilling', 3680, 0],
  ['TZS', 'TSh', 'Tanzanian Shilling', 2710, 0],
  ['RWF', 'RF', 'Rwandan Franc', 1360, 0],
  ['ZMW', 'ZK', 'Zambian Kwacha', 26.8, 2],
  ['BWP', 'P', 'Botswana Pula', 13.4, 2],
  ['MUR', 'Rs', 'Mauritian Rupee', 46.2, 2],
  ['NAD', 'N$', 'Namibian Dollar', 17.8, 2],
  ['XOF', 'CFA', 'West African CFA Franc', 604, 0],
  ['XAF', 'FCFA', 'Central African CFA Franc', 604, 0],
  ['BRL', 'R$', 'Brazilian Real', 5.75, 2],
  ['MXN', 'MX$', 'Mexican Peso', 20.1, 2],
  ['ARS', '$', 'Argentine Peso', 990, 2],
  ['CLP', 'CLP$', 'Chilean Peso', 960, 0],
  ['COP', 'COL$', 'Colombian Peso', 4350, 0],
  ['PEN', 'S/', 'Peruvian Sol', 3.77, 2],
  ['UYU', '$U', 'Uruguayan Peso', 41.8, 2],
  ['PYG', '₲', 'Paraguayan Guarani', 7780, 0],
  ['BOB', 'Bs', 'Bolivian Boliviano', 6.91, 2],
  ['VES', 'Bs.S', 'Venezuelan Bolívar', 43.2, 2],
  ['CRC', '₡', 'Costa Rican Colón', 512, 2],
  ['GTQ', 'Q', 'Guatemalan Quetzal', 7.72, 2],
  ['HNL', 'L', 'Honduran Lempira', 25.1, 2],
  ['NIO', 'C$', 'Nicaraguan Córdoba', 36.8, 2],
  ['PAB', 'B/.', 'Panamanian Balboa', 1, 2],
  ['DOP', 'RD$', 'Dominican Peso', 60.2, 2],
  ['JMD', 'J$', 'Jamaican Dollar', 158, 2],
  ['TTD', 'TT$', 'Trinidad & Tobago Dollar', 6.78, 2],
  ['BBD', 'Bds$', 'Barbadian Dollar', 2, 2],
  ['BSD', 'B$', 'Bahamian Dollar', 1, 2],
  ['BZD', 'BZ$', 'Belize Dollar', 2, 2],
  ['GYD', 'G$', 'Guyanese Dollar', 209, 2],
  ['SRD', 'SRD', 'Surinamese Dollar', 35.1, 2],
  ['HTG', 'G', 'Haitian Gourde', 132, 2],
  ['CUP', 'CUP', 'Cuban Peso', 24, 2],
  ['XCD', 'EC$', 'East Caribbean Dollar', 2.7, 2],
  ['SEK', 'kr', 'Swedish Krona', 10.6, 2],
  ['NOK', 'kr', 'Norwegian Krone', 10.9, 2],
  ['DKK', 'kr', 'Danish Krone', 6.86, 2],
  ['ISK', 'kr', 'Icelandic Króna', 137, 0],
  ['PLN', 'zł', 'Polish Złoty', 4.02, 2],
  ['CZK', 'Kč', 'Czech Koruna', 23.3, 2],
  ['HUF', 'Ft', 'Hungarian Forint', 376, 0],
  ['RON', 'lei', 'Romanian Leu', 4.58, 2],
  ['BGN', 'лв', 'Bulgarian Lev', 1.8, 2],
  ['RSD', 'din', 'Serbian Dinar', 108, 2],
  ['BAM', 'KM', 'Bosnia-Herzegovina Mark', 1.8, 2],
  ['ALL', 'L', 'Albanian Lek', 91.5, 2],
  ['MKD', 'den', 'Macedonian Denar', 56.6, 2],
  ['MDL', 'L', 'Moldovan Leu', 17.9, 2],
  ['UAH', '₴', 'Ukrainian Hryvnia', 41.3, 2],
  ['RUB', '₽', 'Russian Ruble', 97.5, 2],
  ['BYN', 'Br', 'Belarusian Ruble', 3.29, 2],
  ['GEL', '₾', 'Georgian Lari', 2.72, 2],
  ['AMD', '֏', 'Armenian Dram', 387, 2],
  ['AZN', '₼', 'Azerbaijani Manat', 1.7, 2],
  ['KZT', '₸', 'Kazakhstani Tenge', 488, 2],
  ['UZS', 'soʻm', 'Uzbekistani Som', 12800, 0],
  ['KGS', 'с', 'Kyrgyzstani Som', 86.2, 2],
  ['TJS', 'SM', 'Tajikistani Somoni', 10.65, 2],
  ['TMT', 'm', 'Turkmenistani Manat', 3.5, 2],
  ['MNT', '₮', 'Mongolian Tögrög', 3400, 0],
  ['MMK', 'K', 'Myanmar Kyat', 2100, 0],
  ['KHR', '៛', 'Cambodian Riel', 4060, 0],
  ['LAK', '₭', 'Lao Kip', 21900, 0],
  ['BND', 'B$', 'Brunei Dollar', 1.34, 2],
  ['MOP', 'MOP$', 'Macanese Pataca', 8.01, 2],
  ['KPW', '₩', 'North Korean Won', 900, 0],
  ['IRR', '﷼', 'Iranian Rial', 42000, 0],
  ['IQD', 'IQD', 'Iraqi Dinar', 1310, 0],
  ['LBP', 'L£', 'Lebanese Pound', 89500, 0],
  ['SYP', '£S', 'Syrian Pound', 13000, 0],
  ['YER', '﷼', 'Yemeni Rial', 250, 0],
  ['AOA', 'Kz', 'Angolan Kwanza', 912, 2],
  ['BIF', 'FBu', 'Burundian Franc', 2920, 0],
  ['CDF', 'FC', 'Congolese Franc', 2840, 0],
  ['CVE', 'Esc', 'Cape Verdean Escudo', 101, 2],
  ['DJF', 'Fdj', 'Djiboutian Franc', 178, 0],
  ['ERN', 'Nfk', 'Eritrean Nakfa', 15, 2],
  ['GMD', 'D', 'Gambian Dalasi', 71, 2],
  ['GNF', 'FG', 'Guinean Franc', 8620, 0],
  ['KMF', 'CF', 'Comorian Franc', 452, 0],
  ['LRD', 'L$', 'Liberian Dollar', 193, 2],
  ['LSL', 'L', 'Lesotho Loti', 17.8, 2],
  ['LYD', 'LD', 'Libyan Dinar', 4.82, 3],
  ['MGA', 'Ar', 'Malagasy Ariary', 4620, 0],
  ['MRU', 'UM', 'Mauritanian Ouguiya', 39.8, 2],
  ['MWK', 'MK', 'Malawian Kwacha', 1730, 2],
  ['MZN', 'MT', 'Mozambican Metical', 63.9, 2],
  ['SCR', 'SR', 'Seychellois Rupee', 13.8, 2],
  ['SDG', 'SDG', 'Sudanese Pound', 601, 2],
  ['SLE', 'Le', 'Sierra Leonean Leone', 22.8, 2],
  ['SOS', 'Sh', 'Somali Shilling', 571, 0],
  ['SSP', 'SSP', 'South Sudanese Pound', 3250, 2],
  ['STN', 'Db', 'São Tomé Dobra', 22.6, 2],
  ['SZL', 'E', 'Swazi Lilangeni', 17.8, 2],
  ['XPF', '₣', 'CFP Franc', 110, 0],
  ['FJD', 'FJ$', 'Fijian Dollar', 2.25, 2],
  ['PGK', 'K', 'Papua New Guinean Kina', 3.96, 2],
  ['SBD', 'SI$', 'Solomon Islands Dollar', 8.42, 2],
  ['TOP', 'T$', 'Tongan Paʻanga', 2.34, 2],
  ['VUV', 'VT', 'Vanuatu Vatu', 119, 0],
  ['WST', 'WS$', 'Samoan Tālā', 2.75, 2],
  ['BMD', '$', 'Bermudian Dollar', 1, 2],
  ['KYD', '$', 'Cayman Islands Dollar', 0.83, 2],
  ['AWG', 'ƒ', 'Aruban Florin', 1.79, 2],
  ['ANG', 'ƒ', 'Netherlands Antillean Guilder', 1.79, 2],
  ['FKP', '£', 'Falkland Islands Pound', 0.79, 2],
  ['GIP', '£', 'Gibraltar Pound', 0.79, 2],
  ['SHP', '£', 'Saint Helena Pound', 0.79, 2],
  ['AFN', '؋', 'Afghan Afghani', 68, 2],
];

// Deduplicate strictly by ISO code while preserving order
const seenCodes = new Set<string>();
const DEFAULT_ENABLED = new Set(['USD', 'INR', 'EUR', 'GBP', 'AED', 'SAR', 'CAD', 'AUD', 'SGD', 'JPY']);

export const DEFAULT_CURRENCIES: CurrencyEntry[] = RAW_CURRENCIES.filter(([code]) => {
  if (seenCodes.has(code)) return false;
  seenCodes.add(code);
  return true;
}).map(([code, symbol, name, rateFromUsd, decimals = 2]) => ({
  code,
  symbol,
  name,
  rateFromUsd,
  decimals,
  enabled: DEFAULT_ENABLED.has(code),
}));

export function mergeCurrenciesWithDefaults(saved?: CurrencyEntry[]): CurrencyEntry[] {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_CURRENCIES.map((c) => ({ ...c }));
  const map = new Map<string, CurrencyEntry>();
  for (const c of saved) {
    if (c?.code) map.set(c.code.toUpperCase(), c);
  }
  return DEFAULT_CURRENCIES.map((def) => {
    const ov = map.get(def.code);
    if (!ov) return { ...def };
    return {
      code: def.code,
      symbol: typeof ov.symbol === 'string' && ov.symbol.trim() ? ov.symbol.trim().slice(0, 8) : def.symbol,
      name: typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim().slice(0, 80) : def.name,
      rateFromUsd: Number.isFinite(Number(ov.rateFromUsd)) && Number(ov.rateFromUsd) > 0 ? Number(ov.rateFromUsd) : def.rateFromUsd,
      decimals: Number.isInteger(ov.decimals) && ov.decimals >= 0 && ov.decimals <= 3 ? ov.decimals : def.decimals,
      enabled: Boolean(ov.enabled),
    };
  });
}

export function convertAmount(
  amountInBase: number,
  baseCode: string,
  targetCode: string,
  currencies: CurrencyEntry[]
): number {
  const bCode = (baseCode || 'USD').toUpperCase();
  const tCode = (targetCode || bCode).toUpperCase();
  if (bCode === tCode) return amountInBase;
  const baseCur = currencies.find((c) => c.code === bCode);
  const targetCur = currencies.find((c) => c.code === tCode);
  if (!baseCur || !targetCur || baseCur.rateFromUsd <= 0 || targetCur.rateFromUsd <= 0) {
    return amountInBase;
  }
  const usdVal = amountInBase / baseCur.rateFromUsd;
  return usdVal * targetCur.rateFromUsd;
}

export function formatMoney(
  amountInBase: number,
  baseCode: string,
  targetCode: string,
  currencies: CurrencyEntry[]
): string {
  const tCode = (targetCode || baseCode || 'USD').toUpperCase();
  const cur = currencies.find((c) => c.code === tCode) || currencies.find((c) => c.code === 'USD');
  const val = convertAmount(amountInBase, baseCode, tCode, currencies);
  const decimals = cur?.decimals ?? 2;
  const sym = cur?.symbol || '$';
  return `${sym}${val.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
