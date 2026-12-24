import { calculateSimpleGstBreakdown } from '../../../../packages/shared/src/currency.js';
import type {
  CabOffer,
  CabSearchParams,
  FlightOffer,
  FlightSearchParams,
  HotelOffer,
  HotelSearchParams,
  InventoryAdapter,
} from './types.js';

export class SandboxInventoryAdapter implements InventoryAdapter {
  readonly name = 'sandbox';

  async searchFlights(params: FlightSearchParams): Promise<FlightOffer[]> {
    const from = (params.from || 'DEL').toUpperCase();
    const to = (params.to || 'DED').toUpperCase();
    const tripType = params.tripType === 'round-trip' ? 'round-trip' : 'one-way';
    const cabin = params.cabin || 'Economy';
    const adults = Math.max(1, params.adults ?? params.pax ?? 1);
    const children = Math.max(0, params.children ?? 0);
    const infants = Math.max(0, params.infants ?? 0);

    const cabinMultiplier = cabin === 'Business' ? 2.8 : cabin === 'Premium Economy' ? 1.55 : 1;
    const tripMultiplier = tripType === 'round-trip' ? 1.85 : 1;

    const routes = [
      { airline: 'IndiGo', code: '6E', num: '6E-2134', dep: '06:40', arr: '07:40', dur: '1h 00m', stops: 0, base: 3450, seats: 7 },
      { airline: 'Air India', code: 'AI', num: 'AI-461', dep: '09:15', arr: '10:20', dur: '1h 05m', stops: 0, base: 4290, seats: 4 },
      { airline: 'Air India Express', code: 'IX', num: 'IX-1082', dep: '12:50', arr: '13:55', dur: '1h 05m', stops: 0, base: 3180, seats: 9 },
      { airline: 'IndiGo', code: '6E', num: '6E-6418', dep: '16:10', arr: '17:15', dur: '1h 05m', stops: 0, base: 3890, seats: 5 },
    ];

    return routes.map((r, i) => {
      const routeBase = Math.round(r.base * cabinMultiplier * tripMultiplier);
      const baseFareInr = Math.round(routeBase * (adults + children * 0.8) + infants * 1500 * tripMultiplier);
      const taxesInr = Math.round(baseFareInr * 0.12);
      return {
        id: `flt-${from}-${to}-${i + 1}`,
        provider: 'DoonPeak Sandbox (TBO-Compatible)',
        airline: r.airline,
        airlineCode: r.code,
        flightNumber: r.num,
        from,
        to,
        departureTime: r.dep,
        arrivalTime: r.arr,
        duration: r.dur,
        stops: r.stops,
        cabin,
        tripType,
        baseFareInr,
        taxesInr,
        totalInr: baseFareInr + taxesInr,
        seatsLeft: r.seats,
      };
    });
  }

  async searchHotels(params: HotelSearchParams): Promise<HotelOffer[]> {
    const city = params.city && params.city !== 'All' ? params.city : 'Auli';
    const nights = Math.max(1, params.nights || 2);
    const rooms = Math.max(1, params.rooms || 1);
    const tierFilter = params.tier || 'All';

    const catalogue: Array<{
      name: string;
      star: number;
      tier: '3-Star' | '4-Star' | 'Luxury';
      room: string;
      rate: number;
      image: string;
      rating: number;
      amenities: string[];
    }> = [
      {
        name: `${city} Grand Nanda Devi Sanctuary`,
        star: 5,
        tier: 'Luxury',
        room: 'Heated Panoramic Fireplace Villa',
        rate: 18500,
        image: '/images/hero-uttarakhand.jpg',
        rating: 4.9,
        amenities: ['Heated Pool', 'Butler Concierge', 'Snow Terrace', 'Breakfast & Dinner'],
      },
      {
        name: `The Cedar Ridge Manor, ${city}`,
        star: 4,
        tier: '4-Star',
        room: 'Balcony Alpine Suite',
        rate: 9200,
        image: '/images/mussoorie.jpg',
        rating: 4.8,
        amenities: ['Central Heating', 'Mountain Spa', 'EV Charging', 'Breakfast Included'],
      },
      {
        name: `${city} Deodar Boutique Lodge`,
        star: 3,
        tier: '3-Star',
        room: 'Warm Timber Deluxe Room',
        rate: 5400,
        image: '/images/auli.jpg',
        rating: 4.6,
        amenities: ['Room Heater', 'Bonfire Deck', 'Free Wi-Fi', 'Local Cafe'],
      },
    ];

    const filtered =
      tierFilter === 'All'
        ? catalogue
        : catalogue.filter((h) => h.tier.toLowerCase() === tierFilter.toLowerCase());

    return filtered.map((h, i) => {
      const gst = calculateSimpleGstBreakdown(h.rate * nights * rooms, h.rate >= 7500 ? 18 : 12);
      return {
        id: `htl-${city.toLowerCase().replace(/\W+/g, '')}-${i + 1}`,
        provider: 'DoonPeak Sandbox (Trawex-Compatible)',
        name: h.name,
        city,
        starRating: h.star,
        tierLabel: h.tier,
        roomType: h.room,
        nights,
        rooms,
        nightlyRateInr: h.rate,
        gstRatePct: gst.gstRatePct,
        totalNightlyInr: Math.round(gst.totalAmountInr / (nights * rooms)),
        stayTotalInr: gst.totalAmountInr,
        amenities: h.amenities,
        image: h.image,
        rating: h.rating,
      };
    });
  }

  async searchCabs(params: CabSearchParams): Promise<CabOffer[]> {
    const from = params.from || 'Dehradun Airport (DED)';
    const to = params.to && params.to !== 'All' ? params.to : 'Auli / Joshimath';
    const tripType = params.tripType === 'round-trip' ? 'round-trip' : 'one-way';
    const pickupTime = params.pickupTime || '09:00';
    const multiplier = tripType === 'round-trip' ? 1.8 : 1;

    const vehicles = [
      { vehicle: 'Maruti Dzire / Toyota Etios', category: 'Hill Sedan', seats: 4, luggage: 3, base: 4200, chains: false },
      { vehicle: 'Toyota Innova Crysta', category: 'Premium SUV', seats: 6, luggage: 5, base: 8900, chains: true },
      { vehicle: 'Toyota Fortuner 4x4', category: 'Snow Expedition SUV', seats: 6, luggage: 5, base: 14800, chains: true },
      { vehicle: 'Force Urbania Luxury (12-Seater)', category: 'Group Coach', seats: 12, luggage: 10, base: 19500, chains: true },
    ];

    return vehicles.map((v, i) => {
      const baseFareInr = Math.round(v.base * multiplier);
      const gstInr = Math.round(baseFareInr * 0.05);
      return {
        id: `cab-${i + 1}`,
        provider: 'DoonPeak Fleet (Dehradun Dispatch)',
        vehicle: v.vehicle,
        category: v.category,
        route: tripType === 'round-trip' ? `${from} ⇄ ${to}` : `${from} → ${to}`,
        tripType,
        pickupTime,
        seats: v.seats,
        luggage: v.luggage,
        baseFareInr,
        gstInr,
        totalInr: baseFareInr + gstInr,
        snowChainsIncluded: v.chains,
        driverIncluded: true,
      };
    });
  }
}
