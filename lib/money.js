// Money: field officers and businesses work in Solomon Islands dollars (SBD).
// Donors think in US dollars, so staff pages show "≈ US$" next to SBD amounts.
//
// SBD_TO_USD in .env (or the Elastic Beanstalk settings) = how many US dollars 1 SBD buys.
// Update it now and then from the Central Bank of Solomon Islands daily rates:
// https://www.cbsi.com.sb/  (Exchange rates). Default: 0.1235 (CBSI rate, 11 November 2026).
const DEFAULT_RATE = 0.1235;

function sbdToUsdRate() {
  const r = Number(process.env.SBD_TO_USD);
  return r > 0 && r < 10 ? r : DEFAULT_RATE;
}

const fmtSBD = (v) => `SBD ${Number(v || 0).toLocaleString('en-AU', { maximumFractionDigits: 2 })}`;
const fmtUSD = (v) => `US$${Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const toUSD = (sbd) => Number(sbd || 0) * sbdToUsdRate();

// "SBD 12,400 (≈ US$1,531)"
const sbdWithUsd = (sbd) => (sbd == null ? '' : `${fmtSBD(sbd)} (≈ ${fmtUSD(toUSD(sbd))})`);

module.exports = { sbdToUsdRate, fmtSBD, fmtUSD, toUSD, sbdWithUsd };
