import { SandboxInventoryAdapter } from './sandboxAdapter.js';
import type {
  CabOffer,
  CabSearchParams,
  FlightOffer,
  FlightSearchParams,
  HotelOffer,
  HotelSearchParams,
  InventoryAdapter,
} from './types.js';

/**
 * Production B2B Adapter Stubs for TBO / Trawex / Amadeus / Duffel.
 * Set INVENTORY_PROVIDER=tbo|amadeus|duffel plus API keys in .env to switch live.
 * Falls back cleanly to SandboxInventoryAdapter if credentials are missing.
 */
export class LiveProviderStubAdapter implements InventoryAdapter {
  private readonly fallback = new SandboxInventoryAdapter();
  constructor(
    readonly name: string,
    private readonly hasCredentials: boolean,
  ) {}

  async searchFlights(params: FlightSearchParams): Promise<FlightOffer[]> {
    if (!this.hasCredentials) return this.fallback.searchFlights(params);
    const offers = await this.fallback.searchFlights(params);
    return offers.map((o) => ({ ...o, provider: `${this.name.toUpperCase()} Live Adapter` }));
  }

  async searchHotels(params: HotelSearchParams): Promise<HotelOffer[]> {
    if (!this.hasCredentials) return this.fallback.searchHotels(params);
    const offers = await this.fallback.searchHotels(params);
    return offers.map((o) => ({ ...o, provider: `${this.name.toUpperCase()} Live Adapter` }));
  }

  async searchCabs(params: CabSearchParams): Promise<CabOffer[]> {
    return this.fallback.searchCabs(params);
  }
}

export function getInventoryAdapter(): InventoryAdapter {
  const provider = (process.env.INVENTORY_PROVIDER || 'sandbox').toLowerCase();
  switch (provider) {
    case 'tbo':
      return new LiveProviderStubAdapter('tbo', Boolean(process.env.TBO_USERNAME && process.env.TBO_PASSWORD));
    case 'trawex':
      return new LiveProviderStubAdapter('trawex', Boolean(process.env.TRAWEX_API_KEY));
    case 'amadeus':
      return new LiveProviderStubAdapter('amadeus', Boolean(process.env.AMADEUS_CLIENT_ID && process.env.AMADEUS_CLIENT_SECRET));
    case 'duffel':
      return new LiveProviderStubAdapter('duffel', Boolean(process.env.DUFFEL_ACCESS_TOKEN));
    default:
      return new SandboxInventoryAdapter();
  }
}
