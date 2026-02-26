# Forex Mean Reversion Scanner 📊

Een webapplicatie die de 8 belangrijkste forex paren monitort en instap signalen geeft op basis van **Mean Reversion** in combinatie met de **Fabio Valentini** methodologie.

## Functies

- 🔍 Real-time monitoring van 8 forex paren (EURUSD, GBPUSD, USDJPY, USDCHF, AUDUSD, USDCAD, NZDUSD, EURGBP)
- 📈 TradingView widget embeds voor elk forex paar
- 🟢 Groen flikkerende markering bij LONG instap kans
- 🔴 Rood flikkerende markering bij SHORT instap kans
- 📊 Mean Reversion signalen: RSI, Bollinger Bands, Z-Score, EMA afwijking
- 🎯 Fabio Valentini confluence check: trend richting, supply/demand zones, higher timeframe alignment

## Fabio Valentini Methodologie

De tool gebruikt de volgende Valentini principes:
1. **Higher Timeframe Trend** – Alleen handelen in de richting van de H4/Daily trend
2. **Supply & Demand Zones** – Instap bij key S/D levels
3. **Confluence** – Meerdere signalen moeten samenkomen
4. **Mean Reversion** – Prijs keert terug naar gemiddelde na extreme afwijking
5. **RSI Divergentie** – Momentum verzwakking als bevestiging

## Installatie

```bash
# Geen installatie nodig - pure HTML/CSS/JS
# Open index.html in je browser of host op een webserver
```

## API Configuratie

De app gebruikt:
- **TradingView Widgets** (gratis, geen API key nodig)
- **Twelve Data API** voor live OHLCV data (gratis tier: 800 calls/dag)
  - Registreer op https://twelvedata.com
  - Vul je API key in de settings in

## Live Demo

Hostbaar via GitHub Pages - activeer in repository Settings > Pages.
